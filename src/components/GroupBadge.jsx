import { UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function GroupBadge({ goal, link = true }) {
  const gg = goal.group_goals
  if (!gg) return null
  if (!link)
    return (
      <span className="group-badge">
        <UsersRound size={13} aria-hidden="true" />
        {gg.groups?.name || 'Grupo'}
      </span>
    )
  return (
    <Link to={`/grupo/${gg.group_id}`} className="group-badge" title="Meta do grupo">
      <UsersRound size={13} aria-hidden="true" />
      {gg.groups?.name || 'Grupo'}
    </Link>
  )
}
