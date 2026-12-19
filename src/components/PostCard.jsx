import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CloudOff, MessageCircle, MoreHorizontal, Pencil, Send, Trash2 } from 'lucide-react'
import BottomSheet from './BottomSheet'
import { useAuth } from '../auth'
import { useConfirm } from './Confirm'
import { addComment, deleteComment, setReaction } from '../lib/api'
import { timeAgo } from '../lib/dates'
import Avatar from './Avatar'
import GoalChip from './GoalChip'
import PhotoViewer from './PhotoViewer'
import PostMedia from './PostMedia'
import { mediaOf, sameMedia } from '../lib/media'
import { optimistic, undone } from '../lib/notice'
import MentionField, { useMentions } from './MentionField'
import RichText from './RichText'
import { encodeMentions, plainText } from '../lib/mentions'
import PostComposer, { draftFromPost } from './PostComposer'

const EMOJIS = ['🔥', '💪', '👏', '😂', '❤️']
const HOLD_MS = 450

function useLongPress(onLong) {
  const timer = useRef()
  const start = useRef(null)
  const fired = useRef(false)
  const cancel = () => clearTimeout(timer.current)
  return {
    onPointerDown: (e) => {
      fired.current = false
      start.current = { x: e.clientX, y: e.clientY }
      cancel()
      timer.current = setTimeout(() => {
        fired.current = true
        navigator.vibrate?.(15)
        onLong()
      }, HOLD_MS)
    },
    onPointerMove: (e) => {
      if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu: (e) => e.preventDefault(),
    onClickCapture: (e) => {
      if (!fired.current) return
      fired.current = false
      e.preventDefault()
      e.stopPropagation()
    },
  }
}

function ReactionsSheet({ open, onClose, reactions, me }) {
  const [only, setOnly] = useState('')
  useEffect(() => {
    if (open) setOnly('')
  }, [open])
  const people = []
  for (const r of reactions) {
    if (only && r.emoji !== only) continue
    let p = people.find((x) => x.id === r.user_id)
    if (!p) {
      const pr = r.user_id === me?.id ? me : r.profiles
      p = { id: r.user_id, name: pr?.name || 'Alguém', profile: pr || { name: '?' }, emojis: [] }
      people.push(p)
    }
    p.emojis.push(r.emoji)
  }
  const counts = EMOJIS.map((e) => [e, reactions.filter((r) => r.emoji === e).length]).filter(([, n]) => n)
  return (
    <BottomSheet open={open} onClose={onClose} title="Reações">
      <div className="reacted-filter" role="group" aria-label="Filtrar por reação">
        <button type="button" className={`pick${!only ? ' on' : ''}`} aria-pressed={!only} onClick={() => setOnly('')}>
          Todas {reactions.length}
        </button>
        {counts.map(([e, n]) => (
          <button key={e} type="button" className={`pick${only === e ? ' on' : ''}`} aria-pressed={only === e} aria-label={`Só ${e}, ${n}`} onClick={() => setOnly(e)}>
            <span aria-hidden="true">{e}</span> {n}
          </button>
        ))}
      </div>
      <ul className="reacted-list">
        {people.map((p) => (
          <li key={p.id}>
            <Link to={`/perfil/${p.id}`} className="reacted-person" onClick={onClose}>
              <Avatar profile={p.profile} size={40} />
              <span className="reacted-name">{p.id === me?.id ? 'Você' : p.name}</span>
            </Link>
            <span className="reacted-emojis" aria-label={`Reagiu com ${p.emojis.join(' ')}`}>
              {EMOJIS.filter((e) => p.emojis.includes(e)).join(' ')}
            </span>
          </li>
        ))}
      </ul>
    </BottomSheet>
  )
}

export default function PostCard({ post, checkins, canDelete, onDelete, onEdit }) {
  const { user, profile } = useAuth()
  const confirm = useConfirm()
  const [reactions, setReactions] = useState(post.post_reactions || [])
  const sortComments = (list) => [...(list || [])].sort((a, b) => a.created_at.localeCompare(b.created_at))
  const [comments, setComments] = useState(sortComments(post.post_comments))
  useEffect(() => setReactions(post.post_reactions || []), [post.post_reactions])
  useEffect(() => setComments(sortComments(post.post_comments)), [post.post_comments])
  const [open, setOpen] = useState(false)
  const [who, setWho] = useState(false)
  const hold = useLongPress(() => reactions.length && setWho(true))
  const [viewing, setViewing] = useState(null)
  const media = mediaOf(post)
  const [menu, setMenu] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const mentions = useMentions()
  const canComment = post.user_id === user.id || post.profiles?.prefs?.allow_comments !== false

  async function react(emoji) {
    const mine = reactions.some((r) => r.user_id === user.id && r.emoji === emoji)
    const prev = reactions
    const next = mine ? reactions.filter((r) => !(r.user_id === user.id && r.emoji === emoji)) : [...reactions, { user_id: user.id, emoji }]
    await optimistic(setReactions, prev, next, () => setReaction(post.id, user.id, emoji, !mine))
  }

  async function send(e) {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    const body = encodeMentions(t, mentions.picked)
    const temp = { id: `tmp-${Date.now()}`, text: body, user_id: user.id, created_at: new Date().toISOString(), profiles: profile }
    setComments((list) => [...list, temp])
    setText('')
    mentions.reset()
    try {
      const c = await addComment(post.id, user.id, body)
      setComments((list) => {
        const rest = list.filter((x) => x.id !== temp.id)
        return rest.some((x) => x.id === c.id) ? rest : [...rest, { ...c, profiles: profile }]
      })
    } catch (err) {
      setComments((list) => list.filter((x) => x.id !== temp.id))
      setText(t)
      undone(err)
    }
  }

  async function removeComment(id) {
    if (!(await confirm({ title: 'Apagar comentário?', confirmLabel: 'Apagar', danger: true }))) return
    await optimistic(setComments, comments, comments.filter((c) => c.id !== id), () => deleteComment(id))
  }


  return (
    <article className="card post">
      <header>
        <Link to={`/perfil/${post.profiles.id}`} className="owner">
          <Avatar profile={post.profiles} size={32} />
          <b>{post.profiles.name}</b>
        </Link>
        {post.pending ? (
          <span className="muted small pending-tag"><CloudOff size={13} aria-hidden="true" /> Aguardando internet</span>
        ) : post.sending ? (
          <span className="muted small">Enviando…</span>
        ) : (
          <span className="muted small">
            {timeAgo(post.created_at)}
            {post.edited_at && ' · editado'}
          </span>
        )}
        {canDelete && !post.sending && (
          <button className="icon-btn post-menu" aria-label="Opções do post" onClick={() => setMenu(true)}>
            <MoreHorizontal size={20} />
          </button>
        )}
      </header>
      {post.text && (
        <p>
          <RichText text={post.text} />
        </p>
      )}
      <PostMedia media={media} alt={post.text ? `Foto: ${plainText(post.text)}` : `Foto de ${post.profiles.name}`} onOpen={setViewing} />
      <PhotoViewer src={viewing !== null ? media[viewing]?.url : null} kind={viewing !== null ? media[viewing]?.kind : 'image'} alt={plainText(post.text) || `Foto de ${post.profiles.name}`} onClose={() => setViewing(null)} />
      {post.goals && <GoalChip goal={post.goals} checkins={checkins} />}

      {!post.pending && !post.sending && <div className="reactions" role="group" aria-label="Reações. Segure para ver quem reagiu" {...hold}>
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
        {reactions.length > 0 && (
          <button type="button" className="sr-only" onClick={() => setWho(true)}>
            Ver quem reagiu
          </button>
        )}
      </div>}
      <ReactionsSheet open={who} onClose={() => setWho(false)} reactions={reactions} me={profile ? { ...profile, id: user.id } : { id: user.id }} />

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
                <b>{c.profiles?.name}</b>{' '}
                <span>
                  <RichText text={c.text} />
                </span>
                <div className="muted small">{c.pending ? 'Aguardando internet' : timeAgo(c.created_at)}</div>
              </div>
              {(c.user_id === user.id || post.user_id === user.id) && !String(c.id).startsWith('tmp-') && (
                <button type="button" className="icon-btn" aria-label="Apagar comentário" onClick={() => removeComment(c.id)}>
                  <Trash2 size={15} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {open && !canComment && <p className="muted small">Comentários desligados neste post.</p>}
      {open && canComment && (
        <form className="comment-form" onSubmit={send}>
          <MentionField autoFocus={comments.length === 0} aria-label="Escreva um comentário" placeholder="Comentar… use @ para marcar" maxLength={500} value={text} onChange={setText} mentions={mentions} />
          <button className="icon-btn send" disabled={!text.trim()} aria-label="Enviar comentário">
            <Send size={18} />
          </button>
        </form>
      )}
      <BottomSheet open={menu} onClose={() => { setMenu(false); setConfirmDel(false) }} title={confirmDel ? 'Apagar este post?' : 'Opções do post'}>
        {confirmDel ? (
          <div className="sheet-stack">
            <p className="muted">O post some do feed de todo mundo, junto com as reações e os comentários. Não dá para desfazer.</p>
            <button className="btn danger-solid big" disabled={deleting} onClick={async () => { setDeleting(true); setMenu(false); setConfirmDel(false); await onDelete(post.id); setDeleting(false) }}>
              <Trash2 size={18} aria-hidden="true" /> {deleting ? 'Apagando…' : 'Sim, apagar'}
            </button>
            <button className="btn big" onClick={() => setConfirmDel(false)}>
              Cancelar
            </button>
          </div>
        ) : (
          <div className="sheet-actions">
            {onEdit && (
              <button className="sheet-action" onClick={() => { setMenu(false); setEditing(true) }}>
                <Pencil size={20} aria-hidden="true" /> Editar post
              </button>
            )}
            <button className="sheet-action danger" onClick={() => setConfirmDel(true)}>
              <Trash2 size={20} aria-hidden="true" /> Apagar post
            </button>
            <button className="sheet-action" onClick={() => setMenu(false)}>
              Cancelar
            </button>
          </div>
        )}
      </BottomSheet>
      {onEdit && (
        <BottomSheet open={editing} onClose={() => setEditing(false)} title="Editar post">
          <PostComposer
            profile={profile}
            initial={draftFromPost(post)}
            submitLabel="Salvar"
            onSubmit={(changes) => {
              setEditing(false)
              if (changes.body !== (post.text || '') || !sameMedia(changes.media, media)) onEdit(post, changes)
            }}
          />
        </BottomSheet>
      )}
    </article>
  )
}
