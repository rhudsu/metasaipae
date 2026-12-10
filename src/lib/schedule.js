import { fromKey, WEEKDAYS } from './dates'
import { typeOf } from './goalTypes'

const NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
export const WEEKEND = [0, 6]
export const WORKDAYS = [1, 2, 3, 4, 5]

export const canSchedule = (goal) => ['day', 'week'].includes(typeOf(goal).period) && goal.type !== 'avoid'

export function weekdaysOf(goal) {
  const w = goal?.weekdays
  if (!canSchedule(goal || {}) || !Array.isArray(w) || w.length === 0 || w.length >= 7) return null
  return [...new Set(w.map(Number))].sort()
}

export function scheduledOn(goal, day) {
  const w = weekdaysOf(goal)
  if (!w) return true
  const d = typeof day === 'string' ? fromKey(day) : day
  return w.includes(d.getDay())
}

export function weekdaysLabel(goal) {
  const w = weekdaysOf(goal)
  if (!w) return ''
  const same = (a) => a.length === w.length && a.every((x) => w.includes(x))
  if (same(WEEKEND)) return 'Sáb e Dom'
  if (same(WORKDAYS)) return 'Seg a Sex'
  if (w.length === 1) return `Só ${NAMES[w[0]]}`
  const order = [1, 2, 3, 4, 5, 6, 0].filter((x) => w.includes(x)).map((x) => WEEKDAYS[x])
  return order.slice(0, -1).join(', ') + ' e ' + order[order.length - 1]
}

export function describeGoal(goal) {
  const label = weekdaysLabel(goal)
  const base = typeOf(goal).describe(goal)
  if (!label) return base
  return goal.type === 'daily' ? label : `${base.replace(/ por dia$/, '')} · ${label}`
}

export function sortGoals(goals) {
  const pos = (g) => (g.position ?? Number.MAX_SAFE_INTEGER)
  return [...goals].sort((a, b) => pos(a) - pos(b) || String(a.created_at).localeCompare(String(b.created_at)))
}
