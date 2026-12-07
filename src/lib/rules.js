import { addDays, daysBetween, fromKey, toKey, today } from './dates'

export function challengeOf(gg) {
  if (!gg?.ends_on) return null
  const now = today()
  const start = gg.starts_on ? fromKey(gg.starts_on) : now
  const end = fromKey(gg.ends_on)
  const total = daysBetween(start, end) + 1
  if (now < start) return { start, end, total, status: 'upcoming', startsIn: daysBetween(now, start), elapsed: 0 }
  if (now > end) return { start, end, total, status: 'ended', elapsed: total }
  const elapsed = daysBetween(start, now) + 1
  return { start, end, total, status: 'active', daysLeft: daysBetween(now, end), elapsed }
}

export function challengeLabel(c) {
  if (!c) return ''
  if (c.status === 'upcoming') return c.startsIn === 1 ? 'Começa amanhã' : `Começa em ${c.startsIn} dias`
  if (c.status === 'ended') return 'Encerrado'
  if (c.daysLeft === 0) return 'Último dia!'
  return c.daysLeft === 1 ? 'Termina amanhã' : `Faltam ${c.daysLeft} dias`
}

export function canLogDay(goal, key) {
  const now = today()
  const d = fromKey(key)
  if (d > now) return { ok: false, reason: 'Esse dia ainda não chegou.' }
  const gg = goal.group_goals
  if (gg?.starts_on && key < gg.starts_on) return { ok: false, reason: 'O desafio ainda não tinha começado nesse dia.' }
  if (gg?.ends_on && key > gg.ends_on) return { ok: false, reason: 'O desafio já tinha acabado nesse dia.' }
  if (gg?.groups && gg.groups.allow_backfill === false) {
    const yesterday = gg.groups.allow_yesterday !== false
    if (key < toKey(addDays(now, yesterday ? -1 : 0)))
      return { ok: false, reason: yesterday ? 'Neste grupo só valem hoje e ontem.' : 'Neste grupo só vale o dia de hoje.' }
  }
  return { ok: true }
}
