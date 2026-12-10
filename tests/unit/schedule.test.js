import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { canSchedule, describeGoal, scheduledOn, sortGoals, weekdaysLabel } from '../../src/lib/schedule'
import { analyze, overallMap } from '../../src/lib/analysis'
import { goalPeriod, weeklyCredit } from '../../src/lib/periods'
import { levelReady } from '../../src/lib/levels'
import { addDays, toKey, today } from '../../src/lib/dates'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-09T12:00:00'))
})
afterEach(() => vi.useRealTimers())

const movie = { id: 'm', type: 'daily', target: 1, weekdays: [0, 6], created_at: '2026-11-01T10:00:00' }
const key = (n) => toKey(addDays(today(), -n))

describe('metas em dias da semana', () => {
  it('só vale nos dias escolhidos', () => {
    expect(scheduledOn(movie, '2026-12-12')).toBe(true)
    expect(scheduledOn(movie, '2026-12-13')).toBe(true)
    expect(scheduledOn(movie, '2026-12-09')).toBe(false)
    expect(scheduledOn({ ...movie, weekdays: null }, '2026-12-09')).toBe(true)
  })

  it('meta semanal também pode ter dias; a de evitar não', () => {
    expect(canSchedule({ type: 'weekly' })).toBe(true)
    expect(canSchedule({ type: 'avoid' })).toBe(false)
    expect(scheduledOn({ type: 'weekly', weekdays: [1] }, '2026-12-09')).toBe(false)
    expect(scheduledOn({ type: 'avoid', weekdays: [1] }, '2026-12-09')).toBe(true)
    expect(describeGoal({ type: 'weekly', target: 1, weekdays: [0, 6] })).toMatch(/· Sáb e Dom$/)
  })

  it('semana da meta semanal conta só pelos dias marcados', () => {
    const on = (k) => [0, 6].includes(new Date(k + 'T12:00').getDay())
    const sat = { '2026-12-05': 1 }
    const full = weeklyCredit(sat, new Date('2026-11-30T00:00'), new Date('2026-12-06T00:00'), 1, on)
    expect(full).toEqual({ credit: 1, expected: 1 })
    const midweek = weeklyCredit({}, new Date('2026-12-07T00:00'), new Date('2026-12-09T00:00'), 1, on)
    expect(midweek.expected).toBe(0)
    const tooMany = weeklyCredit(sat, new Date('2026-11-30T00:00'), new Date('2026-12-06T00:00'), 3, on)
    expect(tooMany.expected).toBe(2)
  })

  it('descreve os dias em português', () => {
    expect(weekdaysLabel(movie)).toBe('Sáb e Dom')
    expect(weekdaysLabel({ ...movie, weekdays: [1, 2, 3, 4, 5] })).toBe('Seg a Sex')
    expect(weekdaysLabel({ ...movie, weekdays: [6] })).toBe('Só sábado')
    expect(weekdaysLabel({ ...movie, weekdays: [1, 3, 5] })).toBe('Seg, Qua e Sex')
    expect(describeGoal(movie)).toBe('Sáb e Dom')
    expect(describeGoal({ type: 'count', target: 5, unit: 'km', weekdays: [0, 6] })).toBe('5 km · Sáb e Dom')
    expect(describeGoal({ type: 'count', target: 5, unit: 'km' })).toBe('5 km por dia')
  })

  it('dias fora não contam na porcentagem', () => {
    const map = { '2026-12-06': 1, '2026-12-07': 0 }
    const { cur } = goalPeriod(movie, map, 'week')
    expect(cur.days).toBe(2)
    expect(cur.done).toBe(1)
    expect(cur.pct).toBe(0.5)
  })

  it('a sequência pula os dias fora sem quebrar', () => {
    const map = { '2026-12-06': 1, '2026-12-05': 1, '2026-11-29': 1, '2026-11-28': 1 }
    expect(analyze(movie, map).streak.current).toBe(4)
  })

  it('a frequência geral do dia só divide pelas metas daquele dia', () => {
    const water = { id: 'w', type: 'daily', target: 1 }
    const out = overallMap([movie, water], [{ goal_id: 'w', day: '2026-12-09', value: 1 }])
    expect(out['2026-12-09']).toBe(1)
  })

  it('subir de nível considera só os dias da meta', () => {
    const run = { id: 'r', type: 'count', target: 5, unit: 'km', levels: [5, 10], weekdays: [0, 6] }
    expect(levelReady(run, { [key(3)]: 5, [key(4)]: 5 })).toEqual({ hits: 2, of: 2 })
    expect(levelReady(run, { [key(3)]: 5 })).toBeNull()
  })
})

describe('ordem das metas', () => {
  it('segue a posição escolhida e deixa as novas no fim', () => {
    const list = [
      { id: 'a', position: 2, created_at: '1' },
      { id: 'b', position: null, created_at: '0' },
      { id: 'c', position: 0, created_at: '3' },
      { id: 'd', created_at: '2' },
    ]
    expect(sortGoals(list).map((g) => g.id)).toEqual(['c', 'a', 'b', 'd'])
  })
})
