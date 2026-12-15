import { useEffect, useMemo, useState } from 'react'
import { quiet, usePersisted } from '../lib/usePersisted'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth'
import { createPost, deletePost, getCheckinsForGoals, getFeed, getGoals } from '../lib/api'
import { editPostIn } from '../components/PostComposer'
import PostCard from '../components/PostCard'
import Skeleton from '../components/Skeleton'
import { Camera, UserPlus } from 'lucide-react'
import BottomSheet from '../components/BottomSheet'
import Avatar from '../components/Avatar'
import { optimistic, undone } from '../lib/notice'
import { overlayFeed } from '../lib/pending'
import { useOutbox } from '../lib/useOutbox'
import Fab from '../components/Fab'
import { firstImage } from '../lib/media'
import PostComposer from '../components/PostComposer'

export default function Feed() {
  const { user, profile } = useAuth()
  const [posts, setPosts] = usePersisted(`feed-posts:${user.id}`, null)
  const [checkins, setCheckins] = usePersisted(`feed-checkins:${user.id}`, [])
  const [goals, setGoals] = usePersisted(`feed-goals:${user.id}`, [])
  const [draft, setDraft] = useState({})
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

  async function submit({ body, goalId, media, draft: kept }) {
    const goal = goals.find((g) => g.id === goalId)
    const temp = {
      id: `tmp-${Date.now()}`,
      user_id: user.id,
      text: body,
      image_url: firstImage(media),
      media: media.length ? media.map(({ kind, url }) => ({ kind, url })) : null,
      goal_id: goalId || null,
      goals: goal ? { id: goal.id, title: goal.title, color: goal.color, type: goal.type, target: goal.target, unit: goal.unit } : null,
      profiles: { id: profile.id, name: profile.name, avatar_url: profile.avatar_url },
      created_at: new Date().toISOString(),
      post_reactions: [],
      post_comments: [],
      sending: true,
    }
    setPosts((list) => [temp, ...(list || [])])
    setDraft({})
    setComposing(false)
    try {
      const sent = await createPost({ userId: user.id, goalId, text: body, media })
      if (!sent) return setPosts((list) => (list || []).filter((p) => p.id !== temp.id))
      await load().catch(() => {})
      setPosts((list) => (list || []).filter((p) => p.id !== temp.id))
    } catch (err) {
      setPosts((list) => (list || []).filter((p) => p.id !== temp.id))
      setDraft(kept)
      setComposing(true)
      undone(err)
    }
  }

  function remove(id) {
    return optimistic(setPosts, posts, posts.filter((p) => p.id !== id), () => deletePost(id))
  }

  function edit(post, changes) {
    return editPostIn(setPosts, posts, user.id, post, changes)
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
        <PostComposer profile={profile} goals={goals} initial={draft} onChange={setDraft} onSubmit={submit} />
      </BottomSheet>

      {error && <div className="error">{error}</div>}
      {!posts && !error && <Skeleton cards={2} />}
      {shown?.length === 0 && <div className="card empty muted">Nenhum post ainda. Seja o primeiro!</div>}
      {shown?.map((p) => (
        <PostCard key={p.id} post={p} checkins={checkins} canDelete={p.user_id === user.id} onDelete={remove} onEdit={edit} />
      ))}
    </>
  )
}
