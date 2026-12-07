import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { findMedal, medalsOf, profileStats } from '../../src/lib/medals'
import { normalizeLink } from '../../src/pages/ProfileEdit'
import { day, freeze, goal } from '../helpers'

beforeEach(() => freeze())
afterEach(() => vi.useRealTimers())

const run = (goalId, from, to, value = 1) => Array.from({ length: to - from + 1 }, (_, i) => ({ goal_id: goalId, day: day(from + i), value }))

describe('medalhas do perfil', () => {
  it('ofensiva de 30 dias dá prata', () => {
    const stats = profileStats({ goals: [goal()], checkins: run('g1', -29, 0) })
    expect(stats.streak).toBe(30)
    const m = findMedal(medalsOf(stats), 'streak')
    expect(m).toMatchObject({ tier: 2, next: 100 })
  })

  it('dia perfeito só quando todas as metas foram feitas', () => {
    const goals = [goal(), goal({ id: 'g2' })]
    const checkins = [...run('g1', -2, 0), ...run('g2', 0, 0)]
    expect(profileStats({ goals, checkins }).perfect).toBe(1)
  })

  it('dias limpos automáticos não contam como registro, mas contam para Livre', () => {
    const g = goal({ type: 'avoid', track_slips: true, created_at: new Date(2026, 10, 1).toISOString() })
    const checkins = run('g1', -9, 0).map((c) => ({ ...c, auto: true }))
    const stats = profileStats({ goals: [g], checkins })
    expect(stats.days).toBe(0)
    expect(stats.clean).toBe(10)
    expect(findMedal(medalsOf(stats), 'clean').tier).toBe(1)
  })

  it('conta projetos, posts e seguidores', () => {
    const stats = profileStats({ projects: [{ done_at: 'x' }, { done_at: null }], posts: new Array(5).fill({}), counts: { followers: '3' } })
    expect(stats).toMatchObject({ projects: 1, posts: 5, followers: 3 })
    const medals = medalsOf(stats)
    expect(medals.filter((m) => m.tier > 0).map((m) => m.key).sort()).toEqual(['followers', 'posts', 'projects'])
  })

  it('medalha não ganha não aparece em destaque', () => {
    expect(findMedal(medalsOf(profileStats({})), 'streak')).toBeNull()
  })
})

describe('link do perfil', () => {
  it('completa o https e aceita vazio', () => {
    expect(normalizeLink('instagram.com/eu')).toBe('https://instagram.com/eu')
    expect(normalizeLink('http://site.com')).toBe('http://site.com')
    expect(normalizeLink('  ')).toBeNull()
  })
})
