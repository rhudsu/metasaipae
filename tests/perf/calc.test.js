import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { analyze, checkinMap, overallMap } from '../../src/lib/analysis'
import { fillCleanDays } from '../../src/lib/avoid'
import { goalPeriod, PERIODS } from '../../src/lib/periods'
import { applyInvalidations } from '../../src/lib/invalid'
import { addDays, toKey } from '../../src/lib/dates'
import { freeze } from '../helpers'

const DAYS = 730
const TYPES = ['daily', 'weekly', 'liquid', 'count', 'avoid']
const results = []

function dataset(users, goalsPerUser, days) {
  const goals = [], checkins = []
  const start = addDays(new Date(2026, 11, 9), -days)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let u = 0; u < users; u++)
    for (let i = 0; i < goalsPerUser; i++) {
      const type = TYPES[i % TYPES.length]
      const g = { id: `u${u}g${i}`, user_id: `u${u}`, type, target: type === 'weekly' ? 4 : type === 'liquid' ? 2000 : type === 'count' ? 30 : 1, track_slips: type === 'avoid', created_at: start.toISOString() }
      goals.push(g)
      for (let d = 0; d <= days; d++) {
        if (rnd() < 0.3) continue
        const value = type === 'avoid' ? (rnd() < 0.05 ? -1 : 0) : type === 'liquid' ? 2000 : type === 'count' ? 30 : 1
        if (value) checkins.push({ goal_id: g.id, user_id: g.user_id, day: toKey(addDays(start, d)), value })
      }
    }
  return { goals, checkins }
}

function timed(name, budgetMs, fn, runs = 5) {
  fn()
  const t = []
  for (let i = 0; i < runs; i++) {
    const a = performance.now()
    fn()
    t.push(performance.now() - a)
  }
  const ms = t.sort((a, b) => a - b)[Math.floor(runs / 2)]
  results.push({ cálculo: name, 'tempo (ms)': +ms.toFixed(1), 'limite (ms)': budgetMs })
  return ms
}

beforeAll(() => freeze())
afterAll(() => {
  vi.useRealTimers()
  console.table(results)
})

describe('desempenho dos cálculos', () => {
  const me = dataset(1, 20, DAYS)
  const group = dataset(30, 5, 365)
  const byGoal = (data) => {
    const m = {}
    for (const c of data.checkins) (m[c.goal_id] ||= []).push(c)
    return m
  }
  const mine = byGoal(me)

  it('análise de 20 metas com 2 anos de registros', () => {
    expect(timed('análise (20 metas, 2 anos)', 100, () => me.goals.forEach((g) => analyze(g, checkinMap(mine[g.id] || []))))).toBeLessThan(100)
  })

  it('todos os períodos de 20 metas', () => {
    const maps = Object.fromEntries(me.goals.map((g) => [g.id, checkinMap(mine[g.id] || [])]))
    expect(timed('períodos (20 metas × 5)', 150, () => me.goals.forEach((g) => PERIODS.forEach((p) => goalPeriod(g, maps[g.id], p.key))))).toBeLessThan(150)
  })

  it('preencher dias limpos de 30 pessoas em 1 ano', () => {
    expect(timed('dias limpos (150 metas, 1 ano)', 100, () => fillCleanDays(group.goals, group.checkins))).toBeLessThan(100)
  })

  it('mapa geral e invalidações do grupo', () => {
    const inv = group.checkins.filter((_, i) => i % 50 === 0).map((c) => ({ goal_id: c.goal_id, day: c.day, reason: 'x' }))
    expect(timed('mapa geral do grupo', 50, () => overallMap(group.goals, group.checkins))).toBeLessThan(50)
    expect(timed('invalidações do grupo', 50, () => applyInvalidations(group.checkins, inv))).toBeLessThan(50)
  })
})
