import { Link } from 'react-router-dom'
import { Flame } from 'lucide-react'
import { analyze, checkinMap } from '../lib/analysis'
import { typeOf } from '../lib/goalTypes'
import { goalPeriod } from '../lib/periods'

export default function GoalChip({ goal, checkins }) {
  const map = checkinMap(checkins.filter((c) => c.goal_id === goal.id))
  const streak = analyze(goal, map).streak.current
  const week = goalPeriod(goal, map, 'week').cur.count
  const of = typeOf(goal).period === 'week' ? Number(goal.target) : 7
  return (
    <Link to={`/meta/${goal.id}`} className="goal-chip" style={{ '--c': goal.color }}>
      <span className="gc-dot" aria-hidden="true" />
      <b>{goal.title}</b>
      <span className="gc-stat">
        {Math.min(week, of)}/{of} na semana
      </span>
      {streak > 0 && (
        <span className="gc-stat streak-on">
          <Flame size={13} aria-hidden="true" />
          {streak}
          <span className="sr-only"> seguidos</span>
        </span>
      )}
    </Link>
  )
}
