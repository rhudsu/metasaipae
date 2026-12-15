import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const calls = []

function builder(base) {
  const call = { ...base, filters: [] }
  calls.push(call)
  const result = { data: base.op === 'rpc' ? null : [], error: null, count: 0 }
  const b = new Proxy(function () {}, {
    get(_, prop) {
      if (prop === 'then') return (ok, ko) => Promise.resolve(result).then(ok, ko)
      return (...args) => {
        if (prop === 'select') call.select = args[0] ?? '*'
        else if (['insert', 'upsert', 'update'].includes(prop)) {
          call.op = prop
          const rows = Array.isArray(args[0]) ? args[0] : [args[0]]
          call.columns = [...new Set(rows.flatMap((r) => Object.keys(r || {})))]
        } else if (prop === 'delete') call.op = 'delete'
        else if (['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'is', 'like', 'ilike', 'contains', 'order', 'not'].includes(prop) && typeof args[0] === 'string') call.filters.push(args[0])
        else if (prop === 'or' && typeof args[0] === 'string') call.filters.push(...args[0].split(',').map((p) => p.split('.')[0]))
        else if (prop === 'match') call.filters.push(...Object.keys(args[0] || {}))
        return b
      }
    },
  })
  return b
}

const storage = { from: () => ({ upload: async () => ({ data: {}, error: null }), getPublicUrl: () => ({ data: { publicUrl: 'https://x/y.jpg' } }), remove: async () => ({ data: {}, error: null }) }) }
const supabase = {
  from: (table) => builder({ op: 'select', table }),
  rpc: (fn, args) => builder({ op: 'rpc', fn, args: Object.keys(args || {}) }),
  storage,
  auth: { getSession: async () => ({ data: { session: null } }), getUser: async () => ({ data: { user: { id: 'u1' } } }) },
}

vi.mock('../../src/lib/supabase', () => ({ supabase, DEMO: false }))

const ID = '00000000-0000-0000-0000-000000000001'
const goal = { id: ID, user_id: ID, title: 'Correr', type: 'count', target: 5, unit: 'km', color: '#f00', levels: [5, 10], weekdays: [0, 6], position: 1, project_id: ID, created_at: '2026-12-01' }
const ARGS = {
  getCheckins: [{ userId: ID, goalId: ID }],
  setCheckin: [goal, '2026-12-09', 1, 'nota', null],
  getCheckinsForGoals: [[ID]],
  getGoalsOfUsers: [[ID]],
  evolveGoal: [goal, 10, 'subiu'],
  saveGoal: [goal],
  saveGoalOrder: [[ID, ID]],
  getFeed: [{ userId: ID }],
  createPost: [{ userId: ID, goalId: ID, text: 'oi', file: null, imageUrl: 'https://x/y.jpg' }],
  updatePost: [{ id: ID, userId: ID, text: 'oi', imageUrl: 'https://x/y.jpg' }],
  createGroupGoal: [{ groupId: ID, userId: ID, goal }],
  acceptGroupGoal: [{ id: ID, group_id: ID, title: 'x', type: 'daily', target: 1 }, ID],
  saveProject: [{ id: null, title: 'P', description: '', color: '#f00', due_on: null, is_hidden: false }, ['etapa']],
  saveReminder: [{ goal_id: ID, at: '08:00', until: null, every_min: 60, tz: 'America/Sao_Paulo' }],
  setReaction: [ID, ID, '🔥', true],
  updateStep: [ID, { status: 'done' }],
  updateGroup: [ID, { name: 'g' }],
  updateProfile: [ID, { name: 'n' }],
  invalidateDay: [ID, '2026-12-09', 'motivo', ID],
  relationsOf: null,
}

function parseSchema() {
  const sql = readFileSync(join(process.cwd(), 'supabase/schema.sql'), 'utf8')
  const tables = {}
  const fks = []
  const add = (t, col, rest) => {
    ;(tables[t] ||= new Set()).add(col)
    const m = /references\s+(?:public\.)?(\w+)/i.exec(rest)
    if (m) fks.push([t, m[1], col])
  }
  for (const m of sql.matchAll(/create table (?:if not exists )?(?:public\.)?(\w+)\s*\(([\s\S]*?)\n\);/gi)) {
    tables[m[1]] ||= new Set()
    for (const line of m[2].split('\n')) {
      const l = line.trim()
      const c = /^"?(\w+)"?\s+(.*)$/.exec(l)
      if (!c || /^(primary|unique|constraint|check|foreign)$/i.test(c[1])) {
        const f = /foreign key\s*\((\w+)\)\s*references\s+(?:public\.)?(\w+)/i.exec(l)
        if (f) fks.push([m[1], f[2], f[1]])
        continue
      }
      add(m[1], c[1], c[2])
    }
  }
  for (const m of sql.matchAll(/alter table (?:public\.)?(\w+) add column (?:if not exists )?(\w+)([^;]*);/gi)) add(m[1], m[2], m[3])
  const fns = new Set([...sql.matchAll(/create (?:or replace )?function (?:public\.)?(\w+)/gi)].map((m) => m[1]))
  return { tables, fks, fns }
}

function parseSelect(str) {
  const items = []
  let depth = 0, cur = ''
  for (const ch of str.replace(/\s+/g, '')) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (depth < 0) throw new Error(`parênteses a mais em "${str}"`)
    if (ch === ',' && depth === 0) {
      items.push(cur)
      cur = ''
    } else cur += ch
  }
  if (depth !== 0) throw new Error(`parênteses abertos em "${str}"`)
  if (cur) items.push(cur)
  return items.map((it) => {
    const m = /^(?:(\w+):)?([\w*]+)(?:!(\w+))?(?:\((.*)\))?$/.exec(it)
    if (!m) throw new Error(`trecho estranho "${it}"`)
    return { name: m[2], hint: m[3], children: m[4] != null ? parseSelect(m[4]) : null }
  })
}

const { tables, fks, fns } = parseSchema()
const related = (a, b) => fks.some(([x, y]) => (x === a && y === b) || (x === b && y === a))

function checkSelect(table, str, where) {
  const errs = []
  for (const it of parseSelect(str)) {
    if (it.children) {
      if (!tables[it.name]) errs.push(`${where}: tabela ${it.name} não existe`)
      else if (!related(table, it.name)) errs.push(`${where}: ${table} não tem ligação com ${it.name}`)
      else errs.push(...checkSelect(it.name, it.children.map(unparse).join(','), where))
    } else if (it.name !== '*' && it.name !== 'count' && !tables[table]?.has(it.name)) errs.push(`${where}: coluna ${table}.${it.name} não existe`)
  }
  return errs
}
const unparse = (it) => (it.children ? `${it.name}(${it.children.map(unparse).join(',')})` : it.name)

function embedsOf(table, str) {
  const out = { [table]: table }
  const walk = (t, items, path) => {
    for (const it of items) if (it.children) {
      out[[...path, it.name].join('.')] = it.name
      walk(it.name, it.children, [...path, it.name])
    }
  }
  walk(table, parseSelect(str), [])
  return out
}

let api
beforeAll(async () => {
  api = await import('../../src/lib/api.js')
  for (const [name, fn] of Object.entries(api)) {
    if (typeof fn !== 'function' || ARGS[name] === null) continue
    const args = ARGS[name] || [ID, ID, ID]
    calls.push({ marker: name })
    try {
      await fn(...args)
    } catch {}
  }
  if (process.env.RECORD_ENDPOINTS) writeFileSync(process.env.RECORD_ENDPOINTS, JSON.stringify(calls, null, 1))
})

describe('endpoints do app batem com o banco', () => {
  it('cada consulta usa tabelas, colunas e ligações que existem', () => {
    const errs = []
    let fn = '?'
    for (const c of calls) {
      if (c.marker) {
        fn = c.marker
        continue
      }
      if (c.op === 'rpc') {
        if (!fns.has(c.fn)) errs.push(`${fn}: função ${c.fn} não existe`)
        continue
      }
      if (!tables[c.table]) {
        errs.push(`${fn}: tabela ${c.table} não existe`)
        continue
      }
      try {
        if (c.select) errs.push(...checkSelect(c.table, c.select, fn))
        const paths = c.select ? embedsOf(c.table, c.select) : { [c.table]: c.table }
        for (const f of c.filters) {
          const parts = f.split('.')
          const col = parts.pop()
          const t = parts.length ? paths[parts.join('.')] : c.table
          if (!t) errs.push(`${fn}: filtro ${f} usa ligação que não está no select`)
          else if (!tables[t]?.has(col)) errs.push(`${fn}: filtro em coluna ${t}.${col} que não existe`)
        }
      } catch (e) {
        errs.push(`${fn}: ${e.message}`)
      }
      for (const col of c.columns || []) if (!tables[c.table].has(col)) errs.push(`${fn}: grava ${c.table}.${col}, que não existe`)
    }
    expect(errs).toEqual([])
  })

  it('chamou as funções do api.js', () => {
    expect(calls.filter((c) => !c.marker).length).toBeGreaterThan(50)
  })
})
