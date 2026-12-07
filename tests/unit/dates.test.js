import { afterEach, describe, expect, it, vi } from 'vitest'
import { addDays, daysBetween, fromKey, shortDate, startOfWeek, timeAgo, toKey, today } from '../../src/lib/dates'
import { freeze } from '../helpers'

afterEach(() => vi.useRealTimers())

describe('datas', () => {
  it('converte data em chave e de volta', () => {
    expect(toKey(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(fromKey('2026-01-05')).toEqual(new Date(2026, 0, 5))
  })

  it('soma dias atravessando mês e ano', () => {
    expect(toKey(addDays(new Date(2026, 11, 31), 1))).toBe('2027-01-01')
    expect(toKey(addDays(new Date(2026, 2, 1), -1))).toBe('2026-02-28')
  })

  it('semana começa na segunda', () => {
    expect(toKey(startOfWeek(new Date(2026, 11, 9)))).toBe('2026-12-07')
    expect(toKey(startOfWeek(new Date(2026, 11, 13)))).toBe('2026-12-07')
    expect(toKey(startOfWeek(new Date(2026, 11, 7)))).toBe('2026-12-07')
  })

  it('conta dias entre datas', () => {
    expect(daysBetween(new Date(2026, 11, 1), new Date(2026, 11, 9))).toBe(8)
    expect(daysBetween(new Date(2026, 1, 28), new Date(2026, 2, 1))).toBe(1)
  })

  it('hoje é meia-noite do dia atual', () => {
    freeze()
    expect(today()).toEqual(new Date(2026, 11, 9))
  })

  it('formata datas curtas e tempo relativo', () => {
    freeze()
    expect(shortDate('2026-12-09')).toBe('9 dez')
    expect(timeAgo(new Date(Date.now() - 30e3).toISOString())).toBe('agora')
    expect(timeAgo(new Date(Date.now() - 5 * 60e3).toISOString())).toBe('5 min')
    expect(timeAgo(new Date(Date.now() - 3 * 3600e3).toISOString())).toBe('3 h')
    expect(timeAgo(new Date(Date.now() - 2 * 86400e3).toISOString())).toBe('2 d')
  })
})
