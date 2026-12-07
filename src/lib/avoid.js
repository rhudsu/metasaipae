import { addDays, fromKey, toKey, today } from './dates'

export const isSlipMode = (g) => g?.type === 'avoid' && !!g.track_slips

function range(goal, from) {
  const c = new Date(goal.created_at)
  let start = new Date(c.getFullYear(), c.getMonth(), c.getDate())
  let end = today()
  const gg = goal.group_goals
  if (gg?.starts_on && fromKey(gg.starts_on) > start) start = fromKey(gg.starts_on)
  if (gg?.ends_on && fromKey(gg.ends_on) < end) end = fromKey(gg.ends_on)
  if (from && fromKey(from) > start) start = fromKey(from)
  return [start, end]
}

export function fillCleanDays(goals, checkins, from) {
  const slip = goals.filter(isSlipMode)
  if (!slip.length) return checkins
  const ids = new Set(slip.map((g) => g.id))
  const out = checkins.map((c) => (ids.has(c.goal_id) && Number(c.value) >= 0 ? { ...c, value: 1 } : c))
  const have = new Set(out.map((c) => `${c.goal_id}|${c.day}`))
  for (const g of slip) {
    const [start, end] = range(g, from)
    for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
      const k = toKey(d)
      if (!have.has(`${g.id}|${k}`)) out.push({ goal_id: g.id, user_id: g.user_id, day: k, value: 1, note: null, photo_url: null, auto: true })
    }
  }
  return out
}
