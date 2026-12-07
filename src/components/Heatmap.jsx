import { useEffect, useRef } from 'react'
import { addDays, MONTHS, startOfWeek, toKey, today } from '../lib/dates'

const LEVELS = [0.25, 0.45, 0.7, 1]

function level(v) {
  if (!v) return null
  if (v >= 1) return 3
  if (v >= 0.66) return 2
  if (v >= 0.33) return 1
  return 0
}

export default function Heatmap({ map, color = '#39d353', weeks = 26, small, selected, onSelect }) {
  const ref = useRef(null)
  const end = today()
  const first = addDays(startOfWeek(end), -7 * (weeks - 1))

  useEffect(() => {
    if (ref.current) ref.current.scrollLeft = ref.current.scrollWidth
  }, [weeks])

  const cols = []
  for (let w = 0; w < weeks; w++) {
    const ws = addDays(first, w * 7)
    const cells = []
    for (let d = 0; d < 7; d++) {
      const day = addDays(ws, d)
      const key = toKey(day)
      const future = day > end
      const lv = level(map[key])
      const label = `${day.getDate()} ${MONTHS[day.getMonth()]}: ${map[key] ? `${Math.round(map[key] * 100)}%` : 'nada registrado'}`
      cells.push(
        <button
          key={key}
          type="button"
          className={`hm-cell${selected === key ? ' selected' : ''}`}
          style={{
            visibility: future ? 'hidden' : 'visible',
            background: lv == null ? undefined : color,
            opacity: lv == null ? 1 : LEVELS[lv],
            cursor: onSelect ? 'pointer' : 'default',
          }}
          title={label}
          aria-label={label}
          tabIndex={onSelect && !future ? 0 : -1}
          onClick={onSelect && !future ? () => onSelect(key) : undefined}
        />
      )
    }
    const month = ws.getDate() <= 7 && !small ? MONTHS[ws.getMonth()] : ''
    cols.push(
      <div className="hm-col" key={w}>
        <div className="hm-month">{month}</div>
        {cells}
      </div>
    )
  }

  return (
    <div className={`heatmap${small ? ' small' : ''}`} ref={ref} role="group" aria-label="Histórico de dias (quanto mais forte a cor, mais perto da meta)">
      {!small && (
        <div className="hm-col hm-labels">
          <div className="hm-month" />
          {['S', '', 'Q', '', 'S', '', 'D'].map((l, i) => (
            <div key={i} className="hm-label">
              {l}
            </div>
          ))}
        </div>
      )}
      {cols}
    </div>
  )
}
