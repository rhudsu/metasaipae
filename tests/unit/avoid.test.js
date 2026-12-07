import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fillCleanDays, isSlipMode } from '../../src/lib/avoid'
import { day, freeze, goal } from '../helpers'

beforeEach(() => freeze())
afterEach(() => vi.useRealTimers())

const slip = goal({ type: 'avoid', track_slips: true, created_at: new Date(2026, 11, 5).toISOString() })

describe('meta Evitar', () => {
  it('só o modo "marca se furar" preenche sozinho', () => {
    expect(isSlipMode(slip)).toBe(true)
    expect(isSlipMode(goal({ type: 'avoid', track_slips: false }))).toBe(false)
    expect(isSlipMode(goal({ track_slips: true }))).toBe(false)
  })

  it('preenche os dias limpos desde a criação até hoje', () => {
    const out = fillCleanDays([slip], [])
    expect(out.map((c) => c.day).sort()).toEqual([day(-4), day(-3), day(-2), day(-1), day(0)])
    expect(out.every((c) => c.value === 1 && c.auto)).toBe(true)
  })

  it('o dia do furo continua furado', () => {
    const out = fillCleanDays([slip], [{ goal_id: 'g1', day: day(-2), value: -1 }])
    expect(out.filter((c) => c.value === -1).map((c) => c.day)).toEqual([day(-2)])
    expect(out).toHaveLength(5)
  })

  it('respeita o início pedido e as datas do desafio', () => {
    expect(fillCleanDays([slip], [], day(-1))).toHaveLength(2)
    const ch = { ...slip, group_goals: { starts_on: day(-3), ends_on: day(-2) } }
    expect(fillCleanDays([ch], []).map((c) => c.day).sort()).toEqual([day(-3), day(-2)])
  })

  it('não mexe em outras metas', () => {
    const rows = [{ goal_id: 'x', day: day(0), value: 3 }]
    expect(fillCleanDays([goal({ id: 'x' })], rows)).toBe(rows)
  })
})
