import { Link } from 'react-router-dom'
import { splitMentions } from '../lib/mentions'

export default function RichText({ text }) {
  return splitMentions(text).map((p, i) =>
    p.id ? (
      <Link key={i} className="mention" to={`/perfil/${p.id}`}>
        @{p.name}
      </Link>
    ) : (
      <span key={i}>{p.text}</span>
    )
  )
}
