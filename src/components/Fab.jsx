import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'

export default function Fab({ label, to, onClick }) {
  const icon = <Plus size={28} aria-hidden="true" />
  return to ? (
    <Link className="fab" to={to} aria-label={label} title={label}>
      {icon}
    </Link>
  ) : (
    <button type="button" className="fab" aria-label={label} title={label} onClick={onClick}>
      {icon}
    </button>
  )
}
