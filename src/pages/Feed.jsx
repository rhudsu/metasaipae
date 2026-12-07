import { useEffect, useMemo, useState } from 'react'
import { quiet, usePersisted } from '../lib/usePersisted'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth'
import { createPost, deletePost, getCheckinsForGoals, getFeed, getGoals } from '../lib/api'
import PostCard from '../components/PostCard'
import Skeleton from '../components/Skeleton'
import { Camera, ImagePlus, Send, UserPlus, X } from 'lucide-react'
import BottomSheet from '../components/BottomSheet'
import Avatar from '../components/Avatar'
import { fail } from '../lib/notice'
import { overlayFeed } from '../lib/pending'
import { useOutbox } from '../lib/useOutbox'
import Fab from '../components/Fab'
import MentionField, { useMentions } from '../components/MentionField'
import { encodeMentions } from '../lib/mentions'

export default function Feed() {
  const { user, profile } = useAuth()
  const [posts, setPosts] = usePersisted(`feed-posts:${user.id}`, null)
  const [checkins, setCheckins] = usePersisted(`feed-checkins:${user.id}`, [])
  const [goals, setGoals] = usePersisted(`feed-goals:${user.id}`, [])
  const [text, setText] = useState('')
  const mentions = useMentions()
  const [goalId, setGoalId] = useState('')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)

  function pickFile(f) {
    if (preview) URL.revokeObjectURL(preview)
    setFile(f || null)
    setPreview(f ? URL.createObjectURL(f) : null)
  }
  const [sending, setSending] = useState(false)
  const [composing, setComposing] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    const p = await getFeed()
    const ids = [...new Set(p.filter((x) => x.goals).map((x) => x.goals.id))]
    setCheckins(await getCheckinsForGoals(ids, 90))
    setPosts(p)
  }

  const sync = useOutbox(() => load().catch(() => {}))
  const shown = useMemo(() => overlayFeed(posts, profile && { id: profile.id, name: profile.name, avatar_url: profile.avatar_url }), [posts, sync.pending, profile])

  useEffect(() => {
    load().catch(quiet(setError, !!posts))
    getGoals(user.id).then(setGoals).catch(() => {})
  }, [user.id])

  async function submit(e) {
    e.preventDefault()
    if (!text.trim() && !file) return
    setSending(true)
    setError('')
    try {
      await createPost({ userId: user.id, goalId, text: encodeMentions(text.trim(), mentions.picked), file })
      setText('')
      mentions.reset()
      pickFile(null)
      setGoalId('')
      e.target.reset()
      setComposing(false)
      await load().catch(() => {})
    } catch (err) {
      fail(err, setError)
    }
    setSending(false)
  }

  async function remove(id) {
    try {
      await deletePost(id)
      setPosts(posts.filter((p) => p.id !== id))
    } catch (e) {
      fail(e, setError)
    }
  }

  return (
    <>
      <header className="page-head">
        <h1>Feed</h1>
        <Link className="btn icon-only" to="/pessoas" aria-label="Buscar e seguir pessoas">
          <UserPlus size={22} aria-hidden="true" />
        </Link>
      </header>

      <button type="button" className="card compose-prompt" onClick={() => setComposing(true)}>
        <Avatar profile={profile} size={36} />
        <span>Como foi hoje?</span>
        <Camera size={20} aria-hidden="true" />
      </button>

      <Fab label="Novo post" onClick={() => setComposing(true)} />

      <BottomSheet open={composing} onClose={() => setComposing(false)} title="Novo post">
      <form className="composer" onSubmit={submit}>
        <div className="composer-top">
          <Avatar profile={profile} size={36} />
          <MentionField
            as="textarea"
            aria-label="Texto do post"
            rows={3}
            maxLength={1000}
            placeholder="Como foi hoje? Use @ para marcar alguém"
            value={text}
            onChange={setText}
            mentions={mentions}
          />
        </div>

        {preview && (
          <div className="photo-preview composer-photo">
            <img src={preview} alt="Foto do post" />
            <button type="button" className="icon-btn" aria-label="Remover foto" onClick={() => pickFile(null)}>
              <X size={18} />
            </button>
          </div>
        )}

        {goals.length > 0 && (
          <div className="goal-pick" role="group" aria-label="Ligar o post a uma meta">
            <span className="muted small">Meta:</span>
            <button type="button" className={`pick${!goalId ? ' on' : ''}`} aria-pressed={!goalId} onClick={() => setGoalId('')}>
              Nenhuma
            </button>
            {goals.map((g) => (
              <button
                type="button"
                key={g.id}
                className={`pick${goalId === g.id ? ' on' : ''}`}
                style={{ '--c': g.color }}
                aria-pressed={goalId === g.id}
                onClick={() => setGoalId(goalId === g.id ? '' : g.id)}
              >
                <span className="gc-dot" aria-hidden="true" />
                {g.title}
              </button>
            ))}
          </div>
        )}

        <div className="composer-bar">
          <label className="icon-btn file-icon" title="Tirar foto">
            <Camera size={22} aria-hidden="true" />
            <span className="sr-only">Tirar foto com a câmera</span>
            <input className="sr-only" type="file" accept="image/*" capture="environment" onChange={(e) => pickFile(e.target.files[0])} />
          </label>
          <label className="icon-btn file-icon" title="Escolher da galeria">
            <ImagePlus size={22} aria-hidden="true" />
            <span className="sr-only">Escolher foto da galeria</span>
            <input className="sr-only" type="file" accept="image/*" onChange={(e) => pickFile(e.target.files[0])} />
          </label>
          <button className="btn primary post-btn" disabled={sending || (!text.trim() && !file)}>
            <Send size={16} aria-hidden="true" /> {sending ? 'Postando…' : 'Postar'}
          </button>
        </div>
      </form>
      </BottomSheet>

      {error && <div className="error">{error}</div>}
      {!posts && !error && <Skeleton cards={2} />}
      {shown?.length === 0 && <div className="card empty muted">Nenhum post ainda. Seja o primeiro!</div>}
      {shown?.map((p) => (
        <PostCard key={p.id} post={p} checkins={checkins} canDelete={p.user_id === user.id} onDelete={remove} />
      ))}
    </>
  )
}
