import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MessageCircle, Send, Trash2 } from 'lucide-react'
import { useAuth } from '../auth'
import { ask } from '../lib/ask'
import { addComment, deleteComment, setReaction } from '../lib/api'
import { timeAgo } from '../lib/dates'
import Avatar from './Avatar'
import GoalMiniCard from './GoalMiniCard'

const EMOJIS = ['🔥', '💪', '👏', '😂', '❤️']

export default function PostCard({ post, checkins, canDelete, onDelete }) {
  const { user } = useAuth()
  const [reactions, setReactions] = useState(post.post_reactions || [])
  const [comments, setComments] = useState(
    [...(post.post_comments || [])].sort((a, b) => a.created_at.localeCompare(b.created_at))
  )
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function react(emoji) {
    const mine = reactions.some((r) => r.user_id === user.id && r.emoji === emoji)
    const prev = reactions
    setReactions(mine ? reactions.filter((r) => !(r.user_id === user.id && r.emoji === emoji)) : [...reactions, { user_id: user.id, emoji }])
    try {
      await setReaction(post.id, user.id, emoji, !mine)
    } catch (e) {
      setReactions(prev)
      setError(e.message)
    }
  }

  async function send(e) {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    setBusy(true)
    try {
      const c = await addComment(post.id, user.id, t)
      setComments([...comments, c])
      setText('')
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  async function removeComment(id) {
    if (!ask('Apagar este comentário?')) return
    await deleteComment(id)
    setComments(comments.filter((c) => c.id !== id))
  }

  const shown = open ? comments : comments.slice(-2)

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
      {post.goals && <GoalMiniCard goal={post.goals} checkins={checkins} as="inline" />}

      <div className="reactions" role="group" aria-label="Reações">
        {EMOJIS.map((e) => {
          const n = reactions.filter((r) => r.emoji === e).length
          const mine = reactions.some((r) => r.user_id === user.id && r.emoji === e)
          return (
            <button key={e} type="button" className={`react${mine ? ' on' : ''}${n ? ' has' : ''}`} aria-pressed={mine} aria-label={`Reagir com ${e}${n ? `, ${n}` : ''}`} onClick={() => react(e)}>
              <span aria-hidden="true">{e}</span>
              {n > 0 && <span className="react-n">{n}</span>}
            </button>
          )
        })}
        <button type="button" className="react comment-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          <MessageCircle size={16} aria-hidden="true" />
          <span className="react-n">{comments.length || ''}</span>
          <span className="sr-only">comentários</span>
        </button>
      </div>

      {comments.length > 2 && !open && (
        <button type="button" className="link-btn small" onClick={() => setOpen(true)}>
          Ver os {comments.length} comentários
        </button>
      )}
      {shown.length > 0 && (
        <ul className="comments">
          {shown.map((c) => (
            <li key={c.id}>
              <Avatar profile={c.profiles} size={26} />
              <div className="comment-body">
                <b>{c.profiles?.name}</b> <span>{c.text}</span>
                <div className="muted small">{timeAgo(c.created_at)}</div>
              </div>
              {(c.user_id === user.id || post.user_id === user.id) && (
                <button type="button" className="icon-btn" aria-label="Apagar comentário" onClick={() => removeComment(c.id)}>
                  <Trash2 size={15} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form className="comment-form" onSubmit={send}>
        <input aria-label="Escreva um comentário" placeholder="Comentar…" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="icon-btn send" disabled={busy || !text.trim()} aria-label="Enviar comentário">
          <Send size={18} />
        </button>
      </form>
      {error && <div className="error">{error}</div>}
    </article>
  )
}
