import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MessageCircle, MoreHorizontal, Send, Trash2 } from 'lucide-react'
import BottomSheet from './BottomSheet'
import { useAuth } from '../auth'
import { useConfirm } from './Confirm'
import { addComment, deleteComment, setReaction } from '../lib/api'
import { timeAgo } from '../lib/dates'
import Avatar from './Avatar'
import GoalChip from './GoalChip'
import PhotoViewer from './PhotoViewer'

const EMOJIS = ['🔥', '💪', '👏', '😂', '❤️']

export default function PostCard({ post, checkins, canDelete, onDelete }) {
  const { user } = useAuth()
  const confirm = useConfirm()
  const [reactions, setReactions] = useState(post.post_reactions || [])
  const [comments, setComments] = useState(
    [...(post.post_comments || [])].sort((a, b) => a.created_at.localeCompare(b.created_at))
  )
  const [open, setOpen] = useState(false)
  const [viewing, setViewing] = useState(false)
  const [menu, setMenu] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const [deleting, setDeleting] = useState(false)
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
    if (!(await confirm({ title: 'Apagar comentário?', confirmLabel: 'Apagar', danger: true }))) return
    await deleteComment(id)
    setComments(comments.filter((c) => c.id !== id))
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
          <button className="icon-btn post-menu" aria-label="Opções do post" onClick={() => setMenu(true)}>
            <MoreHorizontal size={20} />
          </button>
        )}
      </header>
      {post.text && <p>{post.text}</p>}
      {post.image_url && (
        <button type="button" className="post-img-btn" onClick={() => setViewing(true)} aria-label="Abrir foto em tela cheia">
          <img className="post-img" src={post.image_url} alt={post.text ? `Foto: ${post.text}` : `Foto de ${post.profiles.name}`} loading="lazy" />
        </button>
      )}
      <PhotoViewer src={viewing ? post.image_url : null} alt={post.text || `Foto de ${post.profiles.name}`} onClose={() => setViewing(false)} />
      {post.goals && <GoalChip goal={post.goals} checkins={checkins} />}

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
          <span className="sr-only">{open ? 'Esconder comentários' : 'Abrir comentários'}</span>
        </button>
      </div>

      {comments.length > 0 && (
        <button type="button" className="link-btn small comments-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Esconder comentários' : comments.length === 1 ? 'Ver 1 comentário' : `Ver os ${comments.length} comentários`}
        </button>
      )}
      {open && comments.length > 0 && (
        <ul className="comments">
          {comments.map((c) => (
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
      {open && (
        <form className="comment-form" onSubmit={send}>
          <input autoFocus={comments.length === 0} aria-label="Escreva um comentário" placeholder="Comentar…" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
          <button className="icon-btn send" disabled={busy || !text.trim()} aria-label="Enviar comentário">
            <Send size={18} />
          </button>
        </form>
      )}
      {error && <div className="error">{error}</div>}
      <BottomSheet open={menu} onClose={() => { setMenu(false); setConfirmDel(false) }} title={confirmDel ? 'Apagar este post?' : 'Opções do post'}>
        {confirmDel ? (
          <div className="sheet-stack">
            <p className="muted">O post some do feed de todo mundo, junto com as reações e os comentários. Não dá para desfazer.</p>
            <button className="btn danger-solid big" disabled={deleting} onClick={async () => { setDeleting(true); await onDelete(post.id) }}>
              <Trash2 size={18} aria-hidden="true" /> {deleting ? 'Apagando…' : 'Sim, apagar'}
            </button>
            <button className="btn big" onClick={() => setConfirmDel(false)}>
              Cancelar
            </button>
          </div>
        ) : (
          <div className="sheet-actions">
            <button className="sheet-action danger" onClick={() => setConfirmDel(true)}>
              <Trash2 size={20} aria-hidden="true" /> Apagar post
            </button>
            <button className="sheet-action" onClick={() => setMenu(false)}>
              Cancelar
            </button>
          </div>
        )}
      </BottomSheet>
    </article>
  )
}
