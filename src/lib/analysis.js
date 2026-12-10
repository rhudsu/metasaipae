import { addDays, daysBetween, shortDate, startOfWeek, toKey, today, WEEKDAYS } from './dates'
import { dayRatio, typeOf } from './goalTypes'
import { weeklyCredit } from './periods'
import { scheduledOn } from './schedule'

export function checkinMap(checkins) {
  const map = {}
  for (const c of checkins) map[c.day] = (map[c.day] || 0) + Number(c.value)
  return map
}

function startDate(goal) {
  const d = new Date(goal.created_at)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function weekDone(goal, map, weekStart) {
  let n = 0
  for (let i = 0; i < 7; i++) if (dayRatio(goal, map[toKey(addDays(weekStart, i))]) >= 1) n++
  return n
}

function dayStreaks(goal, map, start, end) {
  let best = 0, run = 0
  const on = (d) => scheduledOn(goal, d)
  const hit = (d) => dayRatio(goal, map[toKey(d)]) >= 1
  for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
    if (!on(d) && !hit(d)) continue
    run = hit(d) ? run + 1 : 0
    best = Math.max(best, run)
  }
  let current = 0
  if (map[toKey(end)] < 0) return { current, best }
  let d = hit(end) || !on(end) ? end : addDays(end, -1)
  while (d >= start && (hit(d) || !on(d))) {
    if (hit(d)) current++
    d = addDays(d, -1)
  }
  return { current, best }
}

function weekStreaks(goal, map, start, end) {
  const first = startOfWeek(start)
  const thisWeek = startOfWeek(end)
  let best = 0, run = 0
  for (let w = new Date(first); w <= thisWeek; w = addDays(w, 7)) {
    const ok = weekDone(goal, map, w) >= goal.target
    if (w.getTime() === thisWeek.getTime() && !ok) break
    run = ok ? run + 1 : 0
    best = Math.max(best, run)
  }
  let current = 0
  let w = weekDone(goal, map, thisWeek) >= goal.target ? thisWeek : addDays(thisWeek, -7)
  while (w >= first && weekDone(goal, map, w) >= goal.target) {
    current++
    w = addDays(w, -7)
  }
  return { current, best }
}

function rateBetween(goal, map, from, to) {
  if (to < from) return null
  if (typeOf(goal).period === 'week') {
    const ratio = {}
    for (const k in map) ratio[k] = dayRatio(goal, map[k])
    const w = weeklyCredit(ratio, from, to, Number(goal.target), (k) => scheduledOn(goal, k))
    return w.expected ? Math.min(1, w.credit / w.expected) : null
  }
  let sum = 0, n = 0
  for (let d = new Date(from); d <= to; d = addDays(d, 1)) {
    if (!scheduledOn(goal, d)) continue
    sum += dayRatio(goal, map[toKey(d)]) >= 1 ? 1 : 0
    n++
  }
  return n ? sum / n : null
}

export function analyze(goal, map) {
  const end = today()
  const start = startDate(goal)
  const age = daysBetween(start, end) + 1
  const winStart = age > 28 ? addDays(end, -27) : start
  const rate = rateBetween(goal, map, winStart, end) ?? 0
  const type = typeOf(goal)
  const streak = type.period === 'week' ? weekStreaks(goal, map, start, end) : dayStreaks(goal, map, start, end)

  const recent = rateBetween(goal, map, addDays(end, -13) < start ? start : addDays(end, -13), end)
  const prevEnd = addDays(end, -14)
  const prevStart = addDays(end, -27) < start ? start : addDays(end, -27)
  const previous = prevEnd >= start ? rateBetween(goal, map, prevStart, prevEnd) : null
  const trend = previous == null || recent == null ? 0 : recent - previous

  const byWeekday = Array.from({ length: 7 }, () => ({ sum: 0, n: 0 }))
  for (let d = new Date(winStart); d <= end; d = addDays(d, 1)) {
    const w = byWeekday[d.getDay()]
    w.sum += dayRatio(goal, map[toKey(d)])
    w.n++
  }
  const weekdayAvg = byWeekday.map((w, i) => ({ day: WEEKDAYS[i], avg: w.n ? w.sum / w.n : 0, n: w.n }))
  const valid = weekdayAvg.filter((w) => w.n >= 2)
  const weakest = valid.length ? valid.reduce((a, b) => (b.avg < a.avg ? b : a)) : null
  const strongest = valid.length ? valid.reduce((a, b) => (b.avg > a.avg ? b : a)) : null

  const streakTarget = type.period === 'week' ? 4 : 14
  const score = Math.round(
    rate * 70 + Math.min(streak.current / streakTarget, 1) * 20 + (trend > 0.05 ? 10 : trend < -0.05 ? 0 : 5)
  )
  const level =
    score >= 85 ? 'Excelente' : score >= 65 ? 'Bom' : score >= 40 ? 'Regular' : 'Precisa de atenção'

  const tips = []
  if (age < 7) tips.push('Meta nova: registre todos os dias para a análise ficar mais precisa.')
  if (trend > 0.1) tips.push('Você está melhorando em relação às duas semanas anteriores. Continue assim!')
  if (trend < -0.1) tips.push('Seu ritmo caiu nas últimas duas semanas. Tente voltar com uma versão menor da meta.')
  if (weakest && strongest && strongest.avg - weakest.avg > 0.3)
    tips.push(`${weakest.day} é o seu dia mais fraco e ${strongest.day} o mais forte. Planeje o ${weakest.day} com antecedência.`)
  if (streak.current === 0 && streak.best > 2)
    tips.push(`Seu recorde é ${streak.best} ${type.period === 'week' ? 'semanas' : 'dias'} seguidos. Comece uma nova sequência hoje.`)
  if (streak.current >= 7 && type.period === 'day') tips.push(`${streak.current} dias seguidos! Não quebre a corrente.`)
  if (type.input === 'amount') {
    let partial = 0
    for (let d = new Date(winStart); d <= end; d = addDays(d, 1)) {
      const r = dayRatio(goal, map[toKey(d)])
      if (r > 0 && r < 1) partial++
    }
    if (partial >= 5) tips.push(`Em ${partial} dias você chegou perto mas não completou. Divida a meta ao longo do dia.`)
  }
  if (rate < 0.4 && age >= 7) tips.push('Taxa baixa: talvez a meta esteja alta demais por enquanto.')
  if (!tips.length) tips.push('Tudo estável. Mantenha a constância.')

  let suggestion = null
  if (age >= 14) {
    if (rate >= 0.85 && type.evolve) {
      const t = type.evolve(Number(goal.target))
      if (t !== Number(goal.target))
        suggestion = { direction: 'up', newTarget: t, reason: `Você cumpriu ${Math.round(rate * 100)}% nas últimas semanas. Hora de subir o nível.` }
    } else if (rate < 0.4 && type.reduce) {
      const t = type.reduce(Number(goal.target))
      if (t !== Number(goal.target))
        suggestion = { direction: 'down', newTarget: t, reason: `Você cumpriu só ${Math.round(rate * 100)}%. Uma meta menor e constante rende mais.` }
    }
  }

  return { rate, score, level, streak, trend, weekdayAvg, tips, suggestion, age }
}

export function weeklySeries(goal, map, weeks = 12) {
  const end = today()
  const start = startDate(goal)
  const out = []
  for (let i = weeks - 1; i >= 0; i--) {
    const ws = addDays(startOfWeek(end), -7 * i)
    if (addDays(ws, 6) < start) continue
    const done = weekDone(goal, map, ws)
    const expected = typeOf(goal).period === 'week' ? Number(goal.target) : 7
    out.push({ label: shortDate(toKey(ws)), pct: Math.min(100, Math.round((done / expected) * 100)) })
  }
  return out
}

export function dailySeries(goal, map, days = 30) {
  const end = today()
  const out = []
  for (let i = days - 1; i >= 0; i--) {
    const k = toKey(addDays(end, -i))
    out.push({ label: shortDate(k), value: map[k] || 0, target: Number(goal.target) })
  }
  return out
}

export function overallMap(goals, checkins) {
  const byGoal = Object.fromEntries(goals.map((g) => [g.id, g]))
  const sums = {}
  for (const c of checkins) {
    const g = byGoal[c.goal_id]
    if (!g) continue
    sums[c.day] = (sums[c.day] || 0) + dayRatio(g, Number(c.value))
  }
  const out = {}
  for (const k in sums) out[k] = Math.min(1, sums[k] / (goals.filter((g) => scheduledOn(g, k)).length || 1))
  return out
}

