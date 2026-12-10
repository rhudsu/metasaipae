import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildLevels, canLevel, levelInfo, levelReady, levelsAfter, levelsBefore, levelsText, parseLevels } from '../../src/lib/levels'
import { progress } from '../../src/lib/projects'
import { addDays, toKey, today } from '../../src/lib/dates'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-09T12:00:00'))
})
afterEach(() => vi.useRealTimers())

const run = { id: 'r', type: 'count', target: 10, unit: 'km', levels: [5, 10, 15, 21] }
const last = (n, v) => Object.fromEntries(Array.from({ length: n }, (_, i) => [toKey(addDays(today(), -i)), v]))

describe('níveis da meta', () => {
  it('lê os próximos níveis digitados e junta com o atual', () => {
    expect(parseLevels('10, 15 e 21', 5)).toEqual([5, 10, 15, 21])
    expect(parseLevels('2,5; 3', 1)).toEqual([1, 2.5, 3])
    expect(parseLevels('', 5)).toBeNull()
    expect(levelsText(run)).toBe('15, 21')
    expect(parseLevels('15, 21', 10, [5, 10, 15, 21])).toEqual([5, 10, 15, 21])
  })

  it('sabe em que nível está e qual é o próximo', () => {
    expect(levelInfo(run)).toMatchObject({ index: 1, total: 4, next: 15, done: false })
    expect(levelInfo({ ...run, target: 21 })).toMatchObject({ index: 3, next: null, done: true, fraction: 1 })
    expect(levelInfo({ ...run, levels: null })).toBeNull()
  })

  it('segue a ordem da lista que a pessoa montou', () => {
    expect(buildLevels(5, [15, 10])).toEqual([5, 15, 10])
    expect(buildLevels(5, [5, 10], [3])).toEqual([3, 5, 10])
    expect(buildLevels(5, [])).toBeNull()
    const mixed = { ...run, target: 15, levels: [5, 15, 10, 21] }
    expect(levelInfo(mixed)).toMatchObject({ index: 1, next: 10 })
    expect(levelsAfter(mixed)).toEqual([10, 21])
    expect(levelsBefore(mixed)).toEqual([5])
  })

  it('avisa quando bateu o nível em 5 dos últimos 7 dias', () => {
    expect(levelReady(run, last(5, 10))).toMatchObject({ hits: 5 })
    expect(levelReady(run, last(4, 10))).toBeNull()
    expect(levelReady(run, last(7, 8))).toBeNull()
  })

  it('só metas com alvo numérico têm níveis', () => {
    expect(canLevel({ type: 'count' })).toBe(true)
    expect(canLevel({ type: 'weekly' })).toBe(true)
    expect(canLevel({ type: 'daily' })).toBe(false)
    expect(canLevel({ type: 'avoid' })).toBe(false)
  })
})

describe('progresso do projeto', () => {
  it('é a média do avanço de nível das metas e do checklist', () => {
    const p = {
      goals: [run, { id: 'b', type: 'weekly', target: 5, levels: [3, 4, 5] }, { id: 'c', type: 'daily', target: 1 }],
      project_steps: [{ status: 'done' }, { status: 'todo' }],
    }
    expect(progress(p)).toEqual({ done: 1, total: 2, goals: 3, pct: Math.round(((1 / 3 + 1 + 0.5) / 3) * 100) })
  })
})
