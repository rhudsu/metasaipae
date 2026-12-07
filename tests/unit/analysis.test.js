import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { analyze, checkinMap, overallMap, weeklySeries } from '../../src/lib/analysis'
import { day, freeze, goal, mapOf } from '../helpers'

beforeEach(() => freeze())
afterEach(() => vi.useRealTimers())

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

describe('ofensiva diária', () => {
  it('conta a sequência até hoje', () => {
    expect(analyze(goal(), mapOf(range(-4, 0))).streak.current).toBe(5)
  })

  it('hoje ainda não marcado não quebra a ofensiva', () => {
    expect(analyze(goal(), mapOf(range(-4, -1))).streak.current).toBe(4)
  })

  it('furo hoje zera a ofensiva na hora', () => {
    const map = { ...mapOf(range(-4, -1)), [day(0)]: -1 }
    const s = analyze(goal({ type: 'avoid' }), map).streak
    expect(s.current).toBe(0)
    expect(s.best).toBe(4)
  })

  it('melhor sequência', () => {
    const map = mapOf([...range(-20, -11), ...range(-3, 0)])
    expect(analyze(goal(), map).streak).toEqual({ current: 4, best: 10 })
  })
})

describe('ofensiva semanal', () => {
  it('conta semanas que bateram a meta', () => {
    const g = goal({ type: 'weekly', target: 2 })
    const map = mapOf([-16, -15, -9, -8, -2, -1])
    expect(analyze(g, map).streak.current).toBe(3)
  })
})

describe('nota e sugestões', () => {
  it('meta cumprida sempre sugere subir o nível', () => {
    const g = goal({ type: 'count', target: 10 })
    const a = analyze(g, mapOf(range(-60, 0), 10))
    expect(a.rate).toBe(1)
    expect(a.score).toBeGreaterThanOrEqual(85)
    expect(a.level).toBe('Excelente')
    expect(a.suggestion).toMatchObject({ direction: 'up', newTarget: 11 })
  })

  it('meta abandonada sugere reduzir', () => {
    const a = analyze(goal({ type: 'count', target: 10 }), {})
    expect(a.rate).toBe(0)
    expect(a.suggestion).toMatchObject({ direction: 'down', newTarget: 8 })
  })

  it('série semanal tem no máximo 100%', () => {
    const s = weeklySeries(goal({ type: 'weekly', target: 2 }), mapOf(range(-6, 0)), 4)
    expect(s.every((w) => w.pct <= 100)).toBe(true)
  })
})

describe('mapas', () => {
  it('soma check-ins do mesmo dia', () => {
    expect(checkinMap([{ day: 'a', value: 200 }, { day: 'a', value: '300' }])).toEqual({ a: 500 })
  })

  it('média geral divide pelo número de metas', () => {
    const goals = [goal(), goal({ id: 'g2' })]
    expect(overallMap(goals, [{ goal_id: 'g1', day: 'd', value: 1 }, { goal_id: 'x', day: 'd', value: 1 }])).toEqual({ d: 0.5 })
  })
})
