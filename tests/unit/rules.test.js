import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { canLogDay, challengeLabel, challengeOf } from '../../src/lib/rules'
import { applyInvalidations } from '../../src/lib/invalid'
import { dueLabel, nextStep, progress } from '../../src/lib/projects'
import { day, freeze, goal } from '../helpers'

beforeEach(() => freeze())
afterEach(() => vi.useRealTimers())

describe('desafio', () => {
  it('meta sem data de fim não é desafio', () => {
    expect(challengeOf({})).toBeNull()
    expect(challengeOf(null)).toBeNull()
  })

  it('desafio ativo, futuro e encerrado', () => {
    const active = challengeOf({ starts_on: day(-2), ends_on: day(4) })
    expect(active).toMatchObject({ status: 'active', total: 7, elapsed: 3, daysLeft: 4 })
    expect(challengeLabel(active)).toBe('Faltam 4 dias')
    expect(challengeLabel(challengeOf({ starts_on: day(1), ends_on: day(5) }))).toBe('Começa amanhã')
    expect(challengeLabel(challengeOf({ starts_on: day(3), ends_on: day(5) }))).toBe('Começa em 3 dias')
    expect(challengeLabel(challengeOf({ starts_on: day(-5), ends_on: day(-1) }))).toBe('Encerrado')
    expect(challengeLabel(challengeOf({ starts_on: day(-5), ends_on: day(0) }))).toBe('Último dia!')
  })
})

describe('em que dia pode registrar', () => {
  it('não aceita dia futuro', () => {
    expect(canLogDay(goal(), day(1)).ok).toBe(false)
  })

  it('respeita início e fim do desafio', () => {
    const g = goal({ group_goals: { starts_on: day(-3), ends_on: day(-1) } })
    expect(canLogDay(g, day(-4)).ok).toBe(false)
    expect(canLogDay(g, day(-2)).ok).toBe(true)
    expect(canLogDay(g, day(0)).ok).toBe(false)
  })

  it('grupo "hoje e ontem"', () => {
    const g = goal({ group_goals: { groups: { allow_backfill: false, allow_yesterday: true } } })
    expect(canLogDay(g, day(-1)).ok).toBe(true)
    expect(canLogDay(g, day(-2))).toEqual({ ok: false, reason: 'Neste grupo só valem hoje e ontem.' })
  })

  it('grupo "só hoje"', () => {
    const g = goal({ group_goals: { groups: { allow_backfill: false, allow_yesterday: false } } })
    expect(canLogDay(g, day(0)).ok).toBe(true)
    expect(canLogDay(g, day(-1)).ok).toBe(false)
  })

  it('grupo que aceita qualquer dia', () => {
    const g = goal({ group_goals: { groups: { allow_backfill: true } } })
    expect(canLogDay(g, day(-30)).ok).toBe(true)
  })
})

describe('dia invalidado pelo admin', () => {
  it('vale 0 e guarda o motivo', () => {
    const rows = [{ goal_id: 'g1', day: 'd1', value: 5 }, { goal_id: 'g1', day: 'd2', value: 1 }]
    const out = applyInvalidations(rows, [{ goal_id: 'g1', day: 'd1', reason: 'foto repetida', profiles: { name: 'Ana' } }])
    expect(out[0]).toMatchObject({ value: 0, original_value: 5, invalid: { reason: 'foto repetida', by: 'Ana' } })
    expect(out[1]).toBe(rows[1])
  })
})

describe('projetos', () => {
  const p = { project_steps: [{ status: 'done' }, { status: 'todo', title: 'b' }, { status: 'doing', title: 'c' }, { status: 'done' }] }

  it('progresso e próxima etapa', () => {
    expect(progress(p)).toEqual({ done: 2, total: 4, goals: 0, pct: 50 })
    expect(progress({})).toEqual({ done: 0, total: 0, goals: 0, pct: 0 })
    expect(nextStep(p).title).toBe('c')
  })

  it('prazo', () => {
    expect(dueLabel({ due_on: day(5) })).toEqual({ text: 'faltam 5 dias', late: false })
    expect(dueLabel({ due_on: day(1) }).text).toBe('vence amanhã')
    expect(dueLabel({ due_on: day(0) })).toEqual({ text: 'vence hoje', late: true })
    expect(dueLabel({ due_on: day(-1) }).text).toBe('atrasado 1 dia')
    expect(dueLabel({ due_on: day(-3), done_at: 'x' })).toBeNull()
  })
})
