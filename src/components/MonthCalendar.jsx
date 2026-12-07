import { addDays, MONTHS, toKey, today } from '../lib/dates'

const HEAD = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']

export default function MonthCalendar({ ratioMap, month, color, selected, onSelect }) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const offset = (first.getDay() + 6) % 7
  const daysIn = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const end = today()
  const cells = []
  for (let i = 0; i < offset; i++) cells.push(<span key={`e${i}`} />)
  for (let i = 0; i < daysIn; i++) {
    const d = addDays(first, i)
    const k = toKey(d)
    const r = ratioMap[k] || 0
    const future = d > end
    cells.push(
      <button
        key={k}
        type="button"
        className={`cal-day${r >= 1 ? ' full' : ''}${d.getTime() === end.getTime() ? ' today' : ''}${selected === k ? ' selected' : ''}`}
        style={r > 0 ? { '--c': color, '--a': r >= 1 ? 1 : 0.25 + r * 0.5 } : undefined}
        disabled={future || !onSelect}
        onClick={() => onSelect?.(k)}
        aria-label={`${d.getDate()} de ${MONTHS[d.getMonth()]}: ${future ? 'ainda não chegou' : r >= 1 ? 'cumprido' : r > 0 ? `${Math.round(r * 100)}%` : 'não feito'}`}
      >
        {d.getDate()}
      </button>
    )
  }
  return (
    <div>
      <div className="cal-title">
        {MONTHS[month.getMonth()]} {month.getFullYear()}
      </div>
      <div className="cal-grid">
        {HEAD.map((h, i) => (
          <span key={i} className="cal-head" aria-hidden="true">
            {h}
          </span>
        ))}
        {cells}
      </div>
    </div>
  )
}
