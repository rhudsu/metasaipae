import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { addDays, MONTHS, startOfWeek, toKey, today } from '../lib/dates'

const LEVELS = [0.25, 0.45, 0.7, 1]
const DAYS = ['Seg', '', 'Qua', '', 'Sex', '', 'Dom']
const CELL = 13
const GAP = 3

function level(v) {
  if (!v) return null
  if (v >= 1) return 3
  if (v >= 0.66) return 2
  if (v >= 0.33) return 1
  return 0
}

function monthMarks(first, weeks) {
  const marks = []
  for (let w = 0; w < weeks; w++) {
    const ws = addDays(first, w * 7)
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i)
      if (d.getDate() === 1) marks.push({ col: w, month: d.getMonth(), year: d.getFullYear() })
    }
  }
  if (!marks.length || marks[0].col >= 3) marks.unshift({ col: 0, month: first.getMonth(), year: first.getFullYear() })
  return marks.filter((m, i) => !marks[i + 1] || marks[i + 1].col - m.col >= 3)
}

export default function Heatmap({ map, color = '#39d353', weeks = 26, small, selected, onSelect }) {
  const ref = useRef(null)
  const end = today()
  const first = addDays(startOfWeek(end), -7 * (weeks - 1))
  const fit = small || weeks <= 18
  const [width, setWidth] = useState(0)

  useLayoutEffect(() => {
    if (fit || !ref.current) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [fit])

  const label = 30 + GAP
  const visible = Math.max(1, Math.floor((width - label) / (CELL + GAP)))
  const colW = width ? (width - label) / visible : CELL + GAP

  useEffect(() => {
    if (ref.current) ref.current.scrollLeft = ref.current.scrollWidth
  }, [weeks, width])

  const cells = []
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const day = addDays(first, w * 7 + d)
      const key = toKey(day)
      const future = day > end
      const lv = level(map[key])
      const label = `${day.getDate()} ${MONTHS[day.getMonth()]}: ${map[key] ? `${Math.round(map[key] * 100)}%` : 'nada registrado'}`
      cells.push(
        <button
          key={key}
          type="button"
          className={`hm-cell${selected === key ? ' selected' : ''}${key === toKey(end) ? ' today' : ''}${d === 0 ? ' snap' : ''}`}
          style={{
            gridColumn: w + (small ? 1 : 2),
            gridRow: d + (small ? 1 : 2),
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
  }

  const multiYear = first.getFullYear() !== end.getFullYear()
  const marks = small ? [] : monthMarks(first, weeks)

  return (
    <>
    <div className={`heatmap${fit ? ' fit' : ''}${small ? ' small' : ''}`} ref={ref} role="group" aria-label="Histórico de dias (quanto mais forte a cor, mais perto da meta)">
      <div
        className="hm-grid"
        style={{
          gridTemplateColumns: `${small ? '' : '30px '}repeat(${weeks}, ${fit ? 'minmax(0, 1fr)' : `${colW - GAP}px`})`,
          width: fit ? '100%' : label + weeks * colW,
        }}
      >
        {!small && <div className="hm-corner" />}
        {marks.map((m, i) => (
          <div key={`${m.year}-${m.month}`} className="hm-month" style={{ gridColumn: `${m.col + 2} / ${marks[i + 1] ? marks[i + 1].col + 2 : weeks + 2}`, gridRow: 1 }}>
            {MONTHS[m.month]}
            {multiYear && m.month === 0 ? ` ${String(m.year).slice(2)}` : ''}
          </div>
        ))}
        {!small && (
          <div className="hm-days" aria-hidden="true">
            {DAYS.map((l, i) => (
              <span key={i}>{l}</span>
            ))}
          </div>
        )}
        {cells}
      </div>
    </div>
    {!fit && <p className="hm-hint">Arraste para o lado para ver os meses anteriores</p>}
    </>
  )
}
