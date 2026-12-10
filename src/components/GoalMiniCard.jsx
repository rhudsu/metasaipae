import { Link } from 'react-router-dom'
import { describeGoal } from '../lib/schedule'
import { Camera, Lock } from 'lucide-react'
import { analyze, checkinMap } from '../lib/analysis'
import { typeOf } from '../lib/goalTypes'
import { goalPeriod } from '../lib/periods'
import { MONTHS, today } from '../lib/dates'
import { challengeLabel, challengeOf } from '../lib/rules'
import GroupBadge from './GroupBadge'
import Streak from './Streak'
import WeekStrip from './WeekStrip'

function nudge(goal, week, prev, streak, ch) {
  if (ch?.status === 'ended') return 'Desafio encerrado'
  if (ch?.status === 'upcoming') return challengeLabel(ch)
  const weekly = typeOf(goal).period === 'week'
  if (weekly) {
    const left = Number(goal.target) - week.count
    if (left <= 0) return 'Meta da semana batida!'
    return `Faltam ${left} ${left === 1 ? 'dia' : 'dias'} para bater a semana`
  }
  if (week.count === 7) return 'Semana perfeita!'
  if (streak >= 3) return `${streak} dias seguidos. Não quebra agora!`
  if (prev && week.count > prev.count) return `+${week.count - prev.count} dias vs semana anterior`
  if (week.count === 0) return 'Bora começar a semana'
  return 'Constância vence intensidade'
}

export default function GoalMiniCard({ goal, checkins, as = 'card' }) {
  const map = checkinMap(checkins.filter((c) => c.goal_id === goal.id))
  const r = analyze(goal, map)
  const week = goalPeriod(goal, map, 'week')
  const month = goalPeriod(goal, map, 'month')
  const ch = challengeOf(goal.group_goals)
  const unit = typeOf(goal).period === 'week' ? 'semanas' : 'dias'
  const done = week.cur.count
  const of = typeOf(goal).period === 'week' ? Number(goal.target) : 7

  return (
    <Link to={`/meta/${goal.id}`} className={as === 'card' ? 'card goal-mini' : 'post-goal goal-mini'} style={{ borderColor: goal.color, '--c': goal.color }}>
      <div className="gm-head">
        <div className="gm-title">
          <b>{goal.title}</b>
          {goal.is_hidden && <Lock size={14} aria-label="Meta oculta" />}
          {goal.require_photo && <Camera size={14} aria-label="Exige foto" />}
        </div>
        <Streak value={r.streak.current} unit={unit} />
      </div>
      <div className="meta-badges">
        <span className="muted small">{describeGoal(goal)}</span>
        <GroupBadge goal={goal} link={false} />
        {ch && <span className={`badge challenge ${ch.status}`}>{challengeLabel(ch)}</span>}
      </div>
      <div className="gm-body">
        <div className="gm-score">
          <span className="gm-num" style={{ color: goal.color }}>
            {Math.min(done, of)}
            <small>/{of}</small>
          </span>
          <span className="muted small">últimos 7 dias</span>
        </div>
        <WeekStrip ratioMap={week.ratio} start={week.range.start} color={goal.color} compact />
      </div>
      <div className="gm-foot">
        <span className="gm-nudge">{nudge(goal, week.cur, week.prev, r.streak.current, ch)}</span>
        <span className="muted small">
          {MONTHS[today().getMonth()]} até hoje {Math.round(month.cur.pct * 100)}% · nota {r.score}/100
        </span>
      </div>
    </Link>
  )
}
