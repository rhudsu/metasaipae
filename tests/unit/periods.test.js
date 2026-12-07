import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { goalPeriod, motivation, previousRange, rangeFor, rangeStats, weeklyCredit } from '../../src/lib/periods'
import { toKey } from '../../src/lib/dates'
import { day, freeze, goal, mapOf } from '../helpers'

beforeEach(() => freeze())
afterEach(() => vi.useRealTimers())

const range = (a, b) => ({ start: new Date(2026, 11, a), end: new Date(2026, 11, b) })

describe('períodos', () => {
  it('mês vai do dia 1 até hoje', () => {
    const r = rangeFor('month')
    expect(toKey(r.start)).toBe('2026-12-01')
    expect(r.days).toBe(9)
  })

  it('7 dias termina hoje', () => {
    const r = rangeFor('week')
    expect(toKey(r.start)).toBe('2026-12-03')
    expect(r.days).toBe(7)
  })

  it('mês anterior começa no dia 1 do mês passado', () => {
    const p = previousRange('month', rangeFor('month'))
    expect(toKey(p.start)).toBe('2026-11-01')
    expect(toKey(p.end)).toBe('2026-11-09')
  })
})

describe('meta semanal', () => {
  it('dias extras numa semana não cobrem semana fraca', () => {
    const ratio = mapOf([-9, -8, -7, -6, -5, -4, -3])
    const w = weeklyCredit(ratio, new Date(2026, 10, 30), new Date(2026, 11, 13), 3)
    expect(w.expected).toBe(6)
    expect(w.credit).toBe(3)
  })

  it('semana parcial é proporcional', () => {
    const w = weeklyCredit({}, new Date(2026, 11, 7), new Date(2026, 11, 9), 7)
    expect(w.expected).toBe(3)
  })

  it('mês 100% só quando cumpriu todas as semanas', () => {
    const ratio = mapOf([-8, -7, -6, -5, -4])
    const st = rangeStats(ratio, range(1, 9), 3)
    expect(st.pct).toBeLessThan(1)
    expect(st.count).toBe(5)
  })
})

describe('rangeStats', () => {
  it('conta feitos, ativos e melhor sequência', () => {
    const ratio = { [day(-4)]: 1, [day(-3)]: 1, [day(-2)]: 0.5, [day(-1)]: 1, [day(0)]: 1 }
    const st = rangeStats(ratio, range(3, 9))
    expect(st).toMatchObject({ days: 7, done: 4, active: 5, best: 2 })
    expect(st.pct).toBeCloseTo(4 / 7)
  })

  it('soma os valores brutos quando informados', () => {
    const raw = { [day(0)]: 300, [day(-1)]: 500 }
    expect(rangeStats({}, range(3, 9), null, raw).sum).toBe(800)
  })
})

describe('goalPeriod e motivação', () => {
  it('período não começa antes da criação da meta', () => {
    const g = goal({ created_at: new Date(2026, 11, 5).toISOString() })
    const { cur } = goalPeriod(g, mapOf([0, -1, -2, -3, -4]), 'month')
    expect(cur.days).toBe(5)
    expect(cur.pct).toBe(1)
  })

  it('mensagens de motivação', () => {
    expect(motivation({ days: 7, pct: 1, best: 7, done: 7 })).toMatch(/perfeito/)
    expect(motivation({ days: 7, pct: 0.8, best: 2, done: 5 }, { pct: 0.5 })).toMatch(/30 pontos acima/)
    expect(motivation({ days: 7, pct: 0, best: 0, done: 0, expected: 7 }, { pct: 0 })).toMatch(/primeiro/)
  })
})
