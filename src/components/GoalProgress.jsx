import { addDays, fromKey, startOfWeek, toKey, today } from '../lib/dates'
import { dayRatio, formatMinutes, typeOf } from '../lib/goalTypes'

export default function GoalProgress({ goal, map, day }) {
  const type = typeOf(goal)
  const todayKey = day || toKey(today())

  if (type.period === 'week') {
    const ws = startOfWeek(fromKey(todayKey))
    let done = 0
    for (let i = 0; i < 7; i++) if (dayRatio(goal, map[toKey(addDays(ws, i))]) >= 1) done++
    const pct = Math.min(1, done / goal.target)
    return (
      <div className="progress-row">
        <div className="bar">
          <div style={{ width: `${pct * 100}%`, background: goal.color }} />
        </div>
        <span>
          {done >= goal.target ? `Semana batida · ${done}x` : `${done}/${goal.target} na semana`}
        </span>
      </div>
    )
  }

  if (type.input === 'amount') {
    const v = map[todayKey] || 0
    return (
      <div className="progress-row">
        <div className="bar">
          <div style={{ width: `${dayRatio(goal, v) * 100}%`, background: goal.color }} />
        </div>
        <span>
          {type.timer ? `${formatMinutes(v)} de ${formatMinutes(goal.target)}` : `${v}/${goal.target} ${goal.unit || type.defaultUnit}`}
        </span>
      </div>
    )
  }

  return null
}
