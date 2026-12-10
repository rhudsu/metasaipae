import { addDays, daysBetween, fromKey, startOfWeek, toKey, today } from './dates'
import { dayRatio, typeOf } from './goalTypes'
import { weekdaysOf } from './schedule'

export const PERIODS = [
  { key: 'week', label: '7 dias' },
  { key: 'month', label: 'Mês' },
  { key: 'quarter', label: '3 meses' },
  { key: 'year', label: 'Ano' },
  { key: 'all', label: 'Tudo' },
]

export function rangeFor(key, since) {
  const end = today()
  let start
  if (key === 'week') start = addDays(end, -6)
  else if (key === 'month') start = new Date(end.getFullYear(), end.getMonth(), 1)
  else if (key === 'quarter') start = addDays(startOfWeek(end), -7 * 12)
  else if (key === 'year') start = addDays(startOfWeek(end), -7 * 52)
  else start = since ? startOfWeek(since) : addDays(startOfWeek(end), -7 * 52)
  return { start, end, days: daysBetween(start, end) + 1 }
}

export function previousRange(key, { start, days }) {
  if (key === 'month') {
    const s = new Date(start.getFullYear(), start.getMonth() - 1, 1)
    return { start: s, end: addDays(s, days - 1), days }
  }
  const shift = key === 'week' ? 7 : days
  return { start: addDays(start, -shift), end: addDays(start, -shift + days - 1), days }
}

export function ratioMapOf(goal, map) {
  const out = {}
  for (const k in map) out[k] = dayRatio(goal, map[k])
  return out
}

export function weeklyCredit(ratioMap, start, end, target, isOn = null) {
  let credit = 0, expected = 0
  for (let ws = startOfWeek(start); ws <= end; ws = addDays(ws, 7)) {
    let daysIn = 0, onWeek = 0, done = 0
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i)
      const k = toKey(d)
      const on = !isOn || isOn(k)
      if (on) onWeek++
      if (d < start || d > end) continue
      if (on) daysIn++
      if ((ratioMap[k] || 0) >= 1) done++
    }
    if (!onWeek) continue
    const exp = (Math.min(target, onWeek) * daysIn) / onWeek
    expected += exp
    credit += Math.min(done, exp)
  }
  return { credit, expected }
}

export function rangeStats(ratioMap, { start, end }, weeklyTarget, rawMap, isOn) {
  let days = 0, done = 0, active = 0, run = 0, best = 0, sum = 0, ratioSum = 0
  for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
    const k = toKey(d)
    if (isOn && !isOn(k)) continue
    const r = ratioMap[k] || 0
    days++
    ratioSum += r
    if (r > 0) active++
    if (rawMap) sum += Number(rawMap[k] || 0)
    if (r >= 1) {
      done++
      run++
      best = Math.max(best, run)
    } else run = 0
  }
  const avg = days ? ratioSum / days : 0
  if (weeklyTarget) {
    const w = weeklyCredit(ratioMap, start, end, weeklyTarget, isOn)
    const pct = w.expected ? Math.min(1, w.credit / w.expected) : 0
    const expected = Math.max(1, Math.round(w.expected))
    return { days, done: Math.min(done, Math.round(pct * expected)), count: done, active, best, sum, pct, avg, expected }
  }
  const pct = days ? Math.min(1, done / days) : 0
  return { days, done, count: done, active, best, sum, pct, avg, expected: days }
}

export function goalPeriod(goal, map, key) {
  const since = new Date(goal.created_at)
  const range = rangeFor(key, since)
  const weekly = typeOf(goal).period === 'week' ? Number(goal.target) : null
  const ratio = ratioMapOf(goal, map)
  const created = new Date(since.getFullYear(), since.getMonth(), since.getDate())
  const clamp = (r) => (r.start < created ? { ...r, start: created } : r)
  const days = weekdaysOf(goal)
  const isOn = days ? (k) => days.includes(fromKey(k).getDay()) : null
  const cur = rangeStats(ratio, clamp(range), weekly, map, isOn)
  const prevRange = previousRange(key, range)
  const prev = key === 'all' || prevRange.end < created ? null : rangeStats(ratio, clamp(prevRange), weekly, map, isOn)
  return { range, ratio, cur, prev }
}

export function motivation(cur, prev) {
  const pts = prev ? Math.round((cur.pct - prev.pct) * 100) : 0
  if (cur.days >= 2 && cur.pct >= 0.95) return 'Aproveitamento perfeito neste período. Não deixa cair!'
  if (prev && pts >= 10) return `Você está ${pts} pontos acima do período anterior. Evolução real!`
  if (prev && pts <= -10) {
    const need = Math.max(0, Math.ceil(prev.pct * cur.expected) - cur.done)
    return need > 0 ? `Caiu ${-pts} pontos. Mais ${need} ${need === 1 ? 'dia cumprido' : 'dias cumpridos'} e você empata com o período anterior.` : `Caiu ${-pts} pontos em relação ao período anterior. Bora recuperar.`
  }
  if (cur.best >= 3) return `Melhor sequência no período: ${cur.best} dias. Consegue passar disso?`
  if (cur.done === 0) return 'Nenhum dia completo ainda. O primeiro é o mais importante.'
  return 'Ritmo estável. Constância é o que transforma meta em hábito.'
}

export function overallPeriod(ratioMap, key, since) {
  const range = rangeFor(key, since)
  const wrap = (st) => st && { ...st, pct: st.avg, done: st.active, expected: st.days }
  return {
    range,
    ratio: ratioMap,
    cur: wrap(rangeStats(ratioMap, range)),
    prev: key === 'all' ? null : wrap(rangeStats(ratioMap, previousRange(key, range))),
  }
}
