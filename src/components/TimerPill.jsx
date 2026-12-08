import { Link, useLocation } from 'react-router-dom'
import { Timer } from 'lucide-react'
import { formatClock } from '../lib/timers'
import { useNow, useTimers } from '../lib/useTimers'

export default function TimerPill() {
  const all = useTimers()
  const { pathname } = useLocation()
  const ids = Object.keys(all)
  const now = useNow(ids.length > 0)
  if (!ids.length || pathname === '/') return null
  const id = ids.sort((a, b) => all[a].start - all[b].start)[0]
  const t = all[id]
  if (pathname === `/meta/${id}`) return null
  return (
    <Link to={`/meta/${id}`} className="timer-pill" style={{ '--goal': t.color }} aria-label={`Cronômetro de ${t.title} correndo`}>
      <Timer size={16} aria-hidden="true" />
      <span className="timer-pill-title">{t.title}</span>
      <b>{formatClock(now - t.start)}</b>
      {ids.length > 1 && <span className="muted">+{ids.length - 1}</span>}
    </Link>
  )
}
