import { useEffect, useState } from 'react'
import { useAuth } from '../auth'
import { createPost, deletePost, getCheckinsForGoals, getFeed, getGoals } from '../lib/api'
import PostCard from '../components/PostCard'
import Skeleton from '../components/Skeleton'
import { Camera, ImagePlus } from 'lucide-react'

export default function Feed() {
  const { user } = useAuth()
  const [posts, setPosts] = useState(null)
  const [checkins, setCheckins] = useState([])
  const [goals, setGoals] = useState([])
  const [text, setText] = useState('')
  const [goalId, setGoalId] = useState('')
  const [file, setFile] = useState(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    const p = await getFeed()
    const ids = [...new Set(p.filter((x) => x.goals).map((x) => x.goals.id))]
    setCheckins(await getCheckinsForGoals(ids, 90))
    setPosts(p)
  }

  useEffect(() => {
    load().catch((e) => setError(e.message))
    getGoals(user.id).then(setGoals)
  }, [user.id])

  async function submit(e) {
    e.preventDefault()
    if (!text.trim() && !file) return
    setSending(true)
    setError('')
    try {
      await createPost({ userId: user.id, goalId, text: text.trim(), file })
      setText('')
      setFile(null)
      setGoalId('')
      e.target.reset()
      await load()
    } catch (err) {
      setError(err.message)
    }
    setSending(false)
  }

  async function remove(id) {
    await deletePost(id)
    setPosts(posts.filter((p) => p.id !== id))
  }

  return (
    <>
      <header className="page-head">
        <h1>Feed</h1>
      </header>

      <form className="card composer" onSubmit={submit}>
        <textarea aria-label="Texto do post" rows={2} placeholder="Como foi hoje? Mostre seu progresso…" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="composer-row">
          <label className="btn file-btn">
            <Camera size={18} aria-hidden="true" /> {file ? file.name.slice(0, 12) : 'Câmera'}
            <input className="sr-only" type="file" accept="image/*" capture="environment" onChange={(e) => setFile(e.target.files[0] || null)} />
          </label>
          {!file && (
            <label className="btn file-btn">
              <ImagePlus size={18} aria-hidden="true" /> Galeria
              <input className="sr-only" type="file" accept="image/*" onChange={(e) => setFile(e.target.files[0] || null)} />
            </label>
          )}
          <select aria-label="Ligar o post a uma meta" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
            <option value="">Sem meta</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
          <button className="btn primary" disabled={sending}>
            {sending ? '…' : 'Postar'}
          </button>
        </div>
      </form>

      {error && <div className="error">{error}</div>}
      {!posts && !error && <Skeleton cards={2} />}
      {posts?.length === 0 && <div className="card empty muted">Nenhum post ainda. Seja o primeiro!</div>}
      {posts?.map((p) => (
        <PostCard key={p.id} post={p} checkins={checkins} canDelete={p.user_id === user.id} onDelete={remove} />
      ))}
    </>
  )
}
