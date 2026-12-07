import { TrendingDown, TrendingUp } from 'lucide-react'
import { daysBetween } from '../lib/dates'
import { motivation } from '../lib/periods'
import Heatmap from './Heatmap'
import MonthCalendar from './MonthCalendar'
import WeekStrip from './WeekStrip'

export default function PeriodView({ period, data, color = '#39d353', selected, onSelect, unit, showSum, overall }) {
  const { range, ratio, cur, prev } = data
  const pts = prev ? Math.round((cur.pct - prev.pct) * 100) : null
  let view
  if (period === 'week') view = <WeekStrip ratioMap={ratio} start={range.start} color={color} selected={selected} onSelect={onSelect} />
  else if (period === 'month') view = <MonthCalendar ratioMap={ratio} month={range.start} color={color} selected={selected} onSelect={onSelect} />
  else {
    const weeks = Math.max(4, Math.ceil((daysBetween(range.start, range.end) + 1) / 7))
    view = <Heatmap map={ratio} color={color} weeks={weeks} selected={selected} onSelect={onSelect} />
  }

  return (
    <div className="period-view">
      <div className="period-summary">
        <div className="big-pct" style={{ color }}>
          {Math.round(cur.pct * 100)}%
        </div>
        <div className="period-facts">
          <div>
            {overall ? (
              <>
                <b>{cur.done}</b> de {cur.expected} dias com registro
              </>
            ) : (
              <>
                <b>{cur.done}</b> de {cur.expected} {cur.expected === 1 ? 'dia' : 'dias'} cumpridos{period === 'month' ? ' até hoje' : ''}
              </>
            )}
          </div>
          <div className="meta-badges">
            {pts !== null && (
              <span className={`delta ${pts > 0 ? 'up' : pts < 0 ? 'down' : ''}`}>
                {pts > 0 ? <TrendingUp size={14} aria-hidden="true" /> : pts < 0 ? <TrendingDown size={14} aria-hidden="true" /> : null}
                {pts > 0 ? '+' : ''}
                {pts} pts vs anterior
              </span>
            )}
            {!overall && <span className="badge">melhor sequência {cur.best}</span>}
            {showSum && cur.sum > 0 && (
              <span className="badge">
                total {Math.round(cur.sum).toLocaleString('pt-BR')} {unit}
              </span>
            )}
          </div>
        </div>
      </div>
      {view}
      <p className="motivation">{motivation(cur, prev)}</p>
    </div>
  )
}
