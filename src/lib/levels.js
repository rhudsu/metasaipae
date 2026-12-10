import { addDays, toKey, today } from './dates'
import { scheduledOn } from './schedule'
import { dayRatio, typeOf } from './goalTypes'

export const canLevel = (goal) => !!typeOf(goal).evolve && goal.type !== 'avoid'

export function parseLevels(text, target, past = []) {
  const nums = String(text || '')
    .split(/[^\d.,]+/)
    .map((s) => Number(s.replace(',', '.')))
    .filter((n) => n > 0)
  const t = Number(target) || 1
  const all = [...new Set([...past.map(Number).filter((n) => n < t), t, ...nums])].sort((a, b) => a - b)
  return all.length > 1 ? all.slice(0, 12) : null
}

export const levelsText = (goal) => levelsAfter(goal).join(', ')

const currentIndex = (levels, target) => {
  const i = levels.indexOf(target)
  return i >= 0 ? i : Math.max(0, levels.filter((n) => n <= target).length - 1)
}

export function levelsAfter(goal) {
  const levels = (goal.levels || []).map(Number)
  if (levels.length < 2) return []
  return levels.slice(currentIndex(levels, Number(goal.target)) + 1)
}

export function levelsBefore(goal) {
  const levels = (goal.levels || []).map(Number)
  if (levels.length < 2) return []
  return levels.slice(0, currentIndex(levels, Number(goal.target))).filter((n) => n !== Number(goal.target))
}

export function buildLevels(target, next = [], past = []) {
  const t = Number(target) || 1
  const all = [...new Set([...past.map(Number), t, ...next.map(Number)].filter((n) => n > 0))]
  return all.length > 1 ? all.slice(0, 12) : null
}

export function levelInfo(goal) {
  const levels = (goal.levels || []).map(Number)
  if (levels.length < 2) return null
  const target = Number(goal.target)
  const index = currentIndex(levels, target)
  const next = levels[index + 1] ?? null
  return { levels, index, total: levels.length, current: target, next, fraction: index / (levels.length - 1), done: next == null }
}

export function levelReady(goal, map) {
  const info = levelInfo(goal)
  if (!info || info.done) return null
  if (typeOf(goal).period === 'week') {
    let n = 0
    const start = addDays(today(), -7)
    for (let i = 0; i < 7; i++) if (dayRatio(goal, map[toKey(addDays(start, i))]) >= 1) n++
    return n >= goal.target ? { hits: n, of: 7 } : null
  }
  let hits = 0, of = 0
  for (let i = 0; i < 7; i++) {
    const d = addDays(today(), -i)
    if (!scheduledOn(goal, d)) continue
    of++
    if (dayRatio(goal, map[toKey(d)]) >= 1) hits++
  }
  return hits >= Math.min(5, of) && hits > 0 ? { hits, of } : null
}
