import { describe, expect, it } from 'vitest'
import { GOAL_TYPES, dayRatio, typeOf } from '../../src/lib/goalTypes'
import { goal } from '../helpers'

describe('tipos de meta', () => {
  it('tipo desconhecido vira diária', () => {
    expect(typeOf({ type: 'xyz' })).toBe(GOAL_TYPES.daily)
  })

  it('proporção do dia em meta de quantidade', () => {
    const g = goal({ type: 'liquid', target: 2000 })
    expect(dayRatio(g, 1000)).toBe(0.5)
    expect(dayRatio(g, 3000)).toBe(1)
    expect(dayRatio(g, 0)).toBe(0)
  })

  it('furo (valor negativo) nunca conta como feito', () => {
    expect(dayRatio(goal({ type: 'avoid' }), -1)).toBe(0)
  })

  it('descrições', () => {
    expect(GOAL_TYPES.weekly.describe({ target: 4 })).toBe('4x por semana')
    expect(GOAL_TYPES.count.describe({ target: 50, unit: 'flexões' })).toBe('50 flexões por dia')
    expect(GOAL_TYPES.avoid.describe({ track_slips: true })).toMatch(/só marca se furar/)
    expect(GOAL_TYPES.avoid.describe({ track_slips: false })).toMatch(/dias limpos/)
  })

  it('evoluir e reduzir respeitam os limites', () => {
    expect(GOAL_TYPES.weekly.evolve(7)).toBe(7)
    expect(GOAL_TYPES.weekly.reduce(1)).toBe(1)
    expect(GOAL_TYPES.liquid.evolve(2000)).toBe(2250)
    expect(GOAL_TYPES.liquid.reduce(250)).toBe(250)
    expect(GOAL_TYPES.count.evolve(5)).toBe(6)
    expect(GOAL_TYPES.count.evolve(50)).toBe(55)
  })
})

describe('unidades da Contagem', () => {
  it('Líquido some da criação mas metas antigas continuam funcionando', async () => {
    const { GOAL_TYPES: T, quickAddsOf } = await import('../../src/lib/goalTypes')
    expect(T.liquid.hidden).toBe(true)
    expect(quickAddsOf(goal({ type: 'liquid', target: 2000 }))).toEqual([200, 300, 500])
  })

  it('botões rápidos seguem a unidade escolhida', async () => {
    const { quickAddsOf, UNITS } = await import('../../src/lib/goalTypes')
    expect(quickAddsOf(goal({ type: 'count', unit: 'ml' }))).toEqual([200, 300, 500])
    expect(quickAddsOf(goal({ type: 'count', unit: 'páginas' }))).toEqual([5, 10, 20])
    expect(quickAddsOf(goal({ type: 'count', unit: 'capítulos' }))).toEqual([1, 5, 10])
    expect(quickAddsOf(goal({ type: 'daily' }))).toEqual([])
    expect(new Set(UNITS.map((u) => u.unit)).size).toBe(UNITS.length)
    expect(quickAddsOf(goal({ type: 'count', unit: 'passos' }))).toEqual([1000, 2000, 5000])
  })

  it('formulário mostra só 4 unidades, mais Outra', async () => {
    const { UNIT_CHOICES } = await import('../../src/lib/goalTypes')
    expect(UNIT_CHOICES.map((u) => u.unit)).toEqual(['vezes', 'ml', 'páginas', 'km'])
  })
})
