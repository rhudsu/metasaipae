import { Check } from 'lucide-react'
import { addDays, toKey, today, WEEKDAYS } from '../lib/dates'

export default function WeekStrip({ ratioMap, start, color, selected, onSelect, compact }) {
  const end = today()
  return (
    <div className={`week-strip${compact ? ' compact' : ''}`}>
      {Array.from({ length: 7 }, (_, i) => {
        const d = addDays(start, i)
        const n = d.getTime() === end.getTime() ? 'Hoje' : WEEKDAYS[d.getDay()]
        const k = toKey(d)
        const r = ratioMap[k] || 0
        const future = d > end
        const isToday = d.getTime() === end.getTime()
        return (
          <button
            key={k}
            type="button"
            className={`ws-day${isToday ? ' today' : ''}${selected === k ? ' selected' : ''}`}
            disabled={future || !onSelect}
            onClick={() => onSelect?.(k)}
            aria-label={`${n} ${d.getDate()}: ${future ? 'ainda não chegou' : r >= 1 ? 'cumprido' : r > 0 ? `${Math.round(r * 100)}%` : 'não feito'}`}
          >
            <span className="ws-name">{n}</span>
            <span
              className={`ws-dot${r >= 1 ? ' full' : ''}`}
              style={{ '--c': color, '--p': Math.round(r * 100), opacity: future ? 0.35 : 1 }}
            >
              {r >= 1 ? <Check size={compact ? 13 : 18} strokeWidth={3} aria-hidden="true" /> : d.getDate()}
            </span>
          </button>
        )
      })}
    </div>
  )
}
