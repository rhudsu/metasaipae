import { beforeEach, describe, expect, it } from 'vitest'
import { enforceLimit, formatBytes, freeSpace, getLimit, isGoalKey, minLimit, setLimit, DEFAULT_LIMIT } from '../../src/lib/storage'
import { DEFAULT_PREFS, prefsOf } from '../../src/lib/prefs'
import { applyTheme, resolvedTheme, setAccent, setTheme } from '../../src/lib/theme'

beforeEach(() => localStorage.clear())

describe('espaço no aparelho', () => {
  it('metas, fila e fotos enviadas são protegidas', () => {
    for (const k of ['mc1:today-goals:u', 'mc1:goal:1', 'mc1:goal-checkins:1', 'mc1:project:1', 'mc1:outbox', 'mc1:up:x', 'mc1:me:u']) expect(isGoalKey(k)).toBe(true)
    for (const k of ['mc1:feed-posts:u', 'mc1:group:1', 'mc1:profile:1', 'mc1:people']) expect(isGoalKey(k)).toBe(false)
  })

  it('limite mínimo é o espaço das metas, nunca menos de 1 MB', () => {
    expect(minLimit({ goals: 10, pending: 0 })).toBe(1024 * 1024)
    expect(minLimit({ goals: 2.5 * 1024 * 1024, pending: 0 })).toBe(3 * 1024 * 1024)
  })

  it('guarda o limite escolhido', () => {
    expect(getLimit()).toBe(DEFAULT_LIMIT)
    setLimit(50 * 1024 * 1024)
    expect(getLimit()).toBe(50 * 1024 * 1024)
  })

  it('acima do limite apaga primeiro o que não é meta', async () => {
    localStorage.setItem('mc1:goal:1', 'x'.repeat(2000))
    localStorage.setItem('mc1:feed-posts:u', 'x'.repeat(2000))
    localStorage.setItem('mc1:group:1', 'x'.repeat(2000))
    const freed = await enforceLimit(5000)
    expect(freed).toBeGreaterThan(0)
    expect(localStorage.getItem('mc1:goal:1')).not.toBeNull()
    expect(localStorage.getItem('mc1:feed-posts:u')).toBeNull()
  })

  it('liberar espaço mantém as metas e a fila', async () => {
    localStorage.setItem('mc1:goal:1', '1')
    localStorage.setItem('mc1:outbox', '[]')
    localStorage.setItem('mc1:feed-posts:u', '1')
    localStorage.setItem('metas-theme', 'alice')
    await freeSpace()
    expect(Object.keys(localStorage).sort()).toEqual(['mc1:goal:1', 'mc1:outbox', 'metas-theme'])
  })

  it('formata tamanhos', () => {
    expect(formatBytes(500)).toBe('500 B')
    expect(formatBytes(2048)).toBe('2 KB')
    expect(formatBytes(1.5 * 1024 * 1024)).toBe('1,5 MB')
    expect(formatBytes(120 * 1024 * 1024)).toBe('120 MB')
  })
})

describe('preferências', () => {
  it('sem nada salvo, tudo vem no padrão', () => {
    expect(prefsOf(null)).toEqual(DEFAULT_PREFS)
    expect(prefsOf({ prefs: { allow_comments: false } })).toMatchObject({ allow_comments: false, discoverable: true })
  })
})

describe('tema', () => {
  it('aplica tema e cor na página', () => {
    setTheme('light')
    setAccent('pink')
    expect(document.documentElement.dataset).toMatchObject({ theme: 'light', accent: 'pink' })
  })

  it('Alice Blue usa a própria cor e ignora a escolhida', () => {
    setAccent('teal')
    setTheme('alice')
    expect(document.documentElement.dataset).toMatchObject({ theme: 'alice', accent: 'orange' })
  })

  it('"Sistema" vira claro ou escuro', () => {
    expect(['light', 'dark']).toContain(resolvedTheme('system'))
    applyTheme()
  })
})

describe('aparência na conta', () => {
  it('a mudança mais nova vence, venha do aparelho ou da conta', async () => {
    const { adoptAppearance, appearanceNewer, currentAppearance, getTheme, getTodayRight, setTodayRight } = await import('../../src/lib/theme')
    expect(appearanceNewer(undefined)).toBe(false)
    setTheme('light')
    setTodayRight(true)
    const mine = currentAppearance()
    expect(mine).toMatchObject({ theme: 'light', today_right: true })
    expect(appearanceNewer({ ...mine, at: mine.at - 1 })).toBe(true)
    expect(adoptAppearance({ theme: 'dark', accent: 'blue', today_right: false, at: mine.at - 1 })).toBe(false)
    expect(getTheme()).toBe('light')
    expect(adoptAppearance({ theme: 'alice', accent: 'pink', today_right: false, at: mine.at + 1000 })).toBe(true)
    expect([getTheme(), getTodayRight(), document.documentElement.dataset.theme]).toEqual(['alice', false, 'alice'])
    expect(appearanceNewer({ at: mine.at + 1000 })).toBe(false)
    expect(adoptAppearance({ theme: 'custom', at: mine.at + 2000 })).toBe(true)
    expect(getTheme()).toBe('alice')
  })
})
