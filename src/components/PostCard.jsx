import { ask } from '../lib/ask'
import { Link } from 'react-router-dom'
import { analyze, checkinMap } from '../lib/analysis'
import { timeAgo } from '../lib/dates'
import { dayRatio, typeOf } from '../lib/goalTypes'
import Avatar from './Avatar'
import Streak from './Streak'
import Heatmap from './Heatmap'

export default function PostCard({ post, checkins, canDelete, onDelete }) {
  const goal = post.goals
  let goalBlock = null
  if (goal) {
    const map = checkinMap(checkins.filter((c) => c.goal_id === goal.id))
    const ratio = Object.fromEntries(Object.entries(map).map(([k, v]) => [k, dayRatio(goal, v)]))
    const r = analyze(goal, map)
    goalBlock = (
      <Link to={`/meta/${goal.id}`} className="post-goal" style={{ borderColor: goal.color }}>
        <div className="post-goal-head">
          <b style={{ color: goal.color }}>{goal.title}</b>
          <span className="meta-badges">
            <Streak value={r.streak.current} unit={typeOf(goal).period === 'week' ? 'semanas' : 'dias'} />
            <span className="badge">nota {r.score}</span>
          </span>
        </div>
        <Heatmap map={ratio} color={goal.color} weeks={12} small />
      </Link>
    )
  }

  return (
    <article className="card post">
      <header>
        <Link to={`/perfil/${post.profiles.id}`} className="owner">
          <Avatar profile={post.profiles} size={32} />
          <b>{post.profiles.name}</b>
        </Link>
        <span className="muted small">{timeAgo(post.created_at)}</span>
        {canDelete && (
          <button className="link-btn" aria-label="Apagar post" onClick={() => ask('Apagar este post?') && onDelete(post.id)}>
            apagar
          </button>
        )}
      </header>
      {post.text && <p>{post.text}</p>}
      {post.image_url && <img className="post-img" src={post.image_url} alt={post.text ? `Foto: ${post.text}` : `Foto de ${post.profiles.name}`} loading="lazy" />}
      {goalBlock}
    </article>
  )
}
