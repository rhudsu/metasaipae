import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth'
import { deletePost, getCheckins, getFeed, getGoals, getProfile, updateProfile } from '../lib/api'
import { analyze, checkinMap } from '../lib/analysis'
import { dayRatio, typeOf } from '../lib/goalTypes'
import Avatar from '../components/Avatar'
import Heatmap from '../components/Heatmap'
import OverallCard from '../components/OverallCard'
import GroupBadge from '../components/GroupBadge'
import PostCard from '../components/PostCard'
import Skeleton from '../components/Skeleton'
import Streak from '../components/Streak'
import { Lock } from 'lucide-react'

export default function Profile() {
  const { id } = useParams()
  const { user, signOut, reloadProfile } = useAuth()
  const [data, setData] = useState(null)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({ name: '', bio: '' })
  const [error, setError] = useState('')
  const isMe = id === user.id

  useEffect(() => {
    setData(null)
    Promise.all([getProfile(id), getGoals(id), getCheckins({ userId: id }), getFeed({ userId: id })])
      .then(([profile, goals, checkins, posts]) => {
        setData({ profile, goals, checkins, posts })
        setForm({ name: profile.name, bio: profile.bio || '' })
      })
      .catch((e) => setError(e.message))
  }, [id])

  if (!data) return <Skeleton error={error} />

  const { profile, goals, checkins, posts } = data

  async function save(e) {
    e.preventDefault()
    await updateProfile(user.id, form)
    setData({ ...data, profile: { ...profile, ...form } })
    setEditing(false)
    reloadProfile()
  }

  async function remove(postId) {
    await deletePost(postId)
    setData({ ...data, posts: posts.filter((p) => p.id !== postId) })
  }

  return (
    <>
      <section className="profile-head">
        <Avatar profile={profile} size={72} />
        {editing ? (
          <form className="form" onSubmit={save}>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            <input placeholder="Bio curta" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
            <button className="btn primary">Salvar</button>
          </form>
        ) : (
          <div>
            <h1>{profile.name}</h1>
            {profile.bio && <p className="muted">{profile.bio}</p>}
            {isMe && (
              <div className="row">
                <button className="btn" onClick={() => setEditing(true)}>
                  Editar perfil
                </button>
                <button className="btn" onClick={signOut}>
                  Sair
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <OverallCard title="Frequência geral" goals={goals} checkins={checkins} />

      <h3 className="section-title">Metas {isMe ? '' : 'visíveis'}</h3>
      {goals.length === 0 && <div className="card empty muted">Nenhuma meta {isMe ? 'ainda' : 'visível'}.</div>}
      {goals.map((g) => {
        const map = checkinMap(checkins.filter((c) => c.goal_id === g.id))
        const ratio = Object.fromEntries(Object.entries(map).map(([k, v]) => [k, dayRatio(g, v)]))
        const r = analyze(g, map)
        return (
          <Link key={g.id} to={`/meta/${g.id}`} className="card goal-mini" style={{ borderLeftColor: g.color }}>
            <div className="post-goal-head">
              <b>
                {g.title} {g.is_hidden && <Lock size={14} aria-label="Meta oculta" />}
              </b>
              <span className="meta-badges">
                <span className="muted small">{typeOf(g).describe(g)}</span>
                <span className="badge">nota {r.score}</span>
                <GroupBadge goal={g} link={false} />
                <Streak value={r.streak.current} unit={typeOf(g).period === 'week' ? 'semanas' : 'dias'} />
              </span>
            </div>
            <Heatmap map={ratio} color={g.color} weeks={16} small />
          </Link>
        )
      })}

      <h3 className="section-title">Posts</h3>
      {posts.length === 0 && <div className="card empty muted">Nenhum post.</div>}
      {posts.map((p) => (
        <PostCard key={p.id} post={p} checkins={checkins} canDelete={isMe} onDelete={remove} />
      ))}
    </>
  )
}
