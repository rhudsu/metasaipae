import { vi } from 'vitest'
import { addDays, toKey } from '../src/lib/dates'

export const TODAY = new Date(2026, 11, 9, 15, 0)

export function freeze(d = TODAY) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(d)
}

export const day = (n) => toKey(addDays(new Date(2026, 11, 9), n))

export function goal(extra = {}) {
  return { id: 'g1', user_id: 'u1', type: 'daily', target: 1, created_at: new Date(2026, 9, 1).toISOString(), ...extra }
}

export function mapOf(days, value = 1) {
  return Object.fromEntries(days.map((d) => [day(d), value]))
}
