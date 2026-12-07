import { useEffect, useState } from 'react'
import { quiet, usePersisted } from '../lib/usePersisted'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth'
import { deletePost, getCheckins, getFeed, getFollowCounts, getGoals, getProfile, getProjects, getRelations, updateProfile, uploadCanvas } from '../lib/api'
import ImageCropper from '../components/ImageCropper'
import FollowButton from '../components/FollowButton'
import ProjectCard from '../components/ProjectCard'
import { Camera, Settings } from 'lucide-react'
import Avatar from '../components/Avatar'
import OverallCard from '../components/OverallCard'
import GoalMiniCard from '../components/GoalMiniCard'
import InstallApp from '../components/InstallApp'
import BackButton from '../components/BackButton'
import { useConfirm } from '../components/Confirm'
import PostCard from '../components/PostCard'
import Skeleton from '../components/Skeleton'
import { fail } from '../lib/notice'
import { overlayFeed } from '../lib/pending'
import { useOutbox } from '../lib/useOutbox'

export default function Profile() {
  const { id } = useParams()
  const { user, signOut, reloadProfile } = useAuth()
  const [data, setData] = usePersisted(`profile:${id}`, null)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({ name: '', bio: '' })
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [avatarFile, setAvatarFile] = useState(null)
  const isMe = id === user.id
  const confirm = useConfirm()

  useEffect(() => {
    Promise.all([getProfile(id), getGoals(id), getCheckins({ userId: id }), getFeed({ userId: id }), getProjects(id).catch(() => []), getFollowCounts(id).catch(() => null), getRelations(user.id).catch(() => ({}))])
      .then(([profile, goals, checkins, posts, projects, counts, rels]) => {
        const rel = { id, name: profile.name, iFollow: false, followsMe: false, ...rels[id] }
        setData({ profile, goals, checkins, posts, projects, counts, rel })
        setForm({ name: profile.name, bio: profile.bio || '' })
      })
      .catch(quiet(setError, !!data))
  }, [id])

  useOutbox()

  if (!data) return <Skeleton error={error} />

  const { profile, goals, checkins, posts, projects, counts, rel } = data
  const me = { id: user.id, name: data.profile.name, avatar_url: data.profile.avatar_url }
  const shownPosts = (overlayFeed(posts, isMe ? me : null) || []).filter((p) => p.user_id === id)
  const hidden = !isMe && !(rel.iFollow && rel.followsMe) && !goals.length && !posts.length && !projects.length

  function relChanged(r) {
    const d = r.iFollow ? 1 : -1
    setData({ ...data, rel: r, counts: counts && { ...counts, followers: Number(counts.followers) + d } })
    if (r.iFollow && r.followsMe) getGoals(id).then((g) => setData((x) => ({ ...x, goals: g }))).catch(() => {})
  }

  async function save(e) {
    e.preventDefault()
    try {
      await updateProfile(user.id, form)
      setData({ ...data, profile: { ...profile, ...form } })
      setEditing(false)
      reloadProfile()
    } catch (err) {
      fail(err, setError)
    }
  }

  function changeAvatar(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) setAvatarFile(f)
  }

  async function saveAvatar(canvas) {
    setAvatarFile(null)
    setUploading(true)
    setError('')
    try {
      const avatar_url = await uploadCanvas(user.id, canvas, 'avatar')
      await updateProfile(user.id, { avatar_url })
      setData((d) => ({ ...d, profile: { ...d.profile, avatar_url } }))
      reloadProfile()
    } catch (err) {
      fail(err, setError)
    }
    setUploading(false)
  }

  async function removeAvatar() {
    await updateProfile(user.id, { avatar_url: null })
    setData({ ...data, profile: { ...profile, avatar_url: null } })
    reloadProfile()
  }

  async function remove(postId) {
    try {
      await deletePost(postId)
      setData({ ...data, posts: posts.filter((p) => p.id !== postId) })
    } catch (e) {
      fail(e, setError)
    }
  }

  return (
    <>
      {isMe ? (
        <header className="page-head compact profile-top">
          <Link className="icon-btn" to="/configuracoes" aria-label="Configurações" title="Configurações">
            <Settings size={22} aria-hidden="true" />
          </Link>
        </header>
      ) : (
        <header className="page-head compact">
          <BackButton />
        </header>
      )}
      <ImageCropper file={avatarFile} aspect={1} round outWidth={400} title="Foto de perfil" onCancel={() => setAvatarFile(null)} onDone={saveAvatar} />
      <section className="profile-head">
        {isMe ? (
          <label className={`avatar-edit${uploading ? ' busy' : ''}`} title="Trocar foto de perfil">
            <Avatar profile={profile} size={72} />
            <span className="avatar-cam" aria-hidden="true">
              <Camera size={16} />
            </span>
            <input type="file" accept="image/*" className="sr-only" aria-label="Trocar foto de perfil" disabled={uploading} onChange={changeAvatar} />
          </label>
        ) : (
          <Avatar profile={profile} size={72} />
        )}
        {editing ? (
          <form className="form" onSubmit={save}>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            <input placeholder="Bio curta" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
            <button className="btn primary">Salvar</button>
            {profile.avatar_url && (
              <button type="button" className="btn ghost" onClick={removeAvatar}>
                Remover foto de perfil
              </button>
            )}
          </form>
        ) : (
          <div>
            <h1>{profile.name}</h1>
            {profile.bio && <p className="muted">{profile.bio}</p>}
            {counts && (
              <Link to="/pessoas" className="follow-stats">
                <span>
                  <b>{counts.followers}</b> {Number(counts.followers) === 1 ? 'seguidor' : 'seguidores'}
                </span>
                <span>
                  <b>{counts.following}</b> seguindo
                </span>
              </Link>
            )}
            {!isMe && (
              <div className="row">
                <FollowButton me={user.id} person={rel} onChange={relChanged} />
              </div>
            )}
            {isMe && (
              <div className="row">
                <button className="btn" onClick={() => setEditing(true)}>
                  Editar perfil
                </button>
                <button className="btn" onClick={async () => (await confirm({ title: 'Sair da conta?', message: 'Para voltar, é só entrar com seu e-mail e senha.', confirmLabel: 'Sair' })) && signOut()}>
                  Sair
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {error && <div className="error">{error}</div>}
      {isMe && <InstallApp variant="inline" />}

      {hidden ? (
        <div className="card empty muted limited-note">
          {rel.iFollow
            ? `Quando ${profile.name.split(' ')[0]} seguir você de volta, vocês veem as metas, os projetos e os posts um do outro.`
            : `Siga ${profile.name.split(' ')[0]}. Quando um seguir o outro, vocês veem as metas, os projetos e os posts um do outro.`}
        </div>
      ) : (
      <>
      <OverallCard title="Frequência geral" goals={goals} checkins={checkins} />

      <h3 className="section-title">Metas {isMe ? '' : 'visíveis'}</h3>
      {goals.length === 0 && <div className="card empty muted">Nenhuma meta {isMe ? 'ainda' : 'visível'}.</div>}
      {goals.map((g) => (
        <GoalMiniCard key={g.id} goal={g} checkins={checkins} />
      ))}

      {projects.length > 0 && (
        <>
          <h3 className="section-title">Projetos</h3>
          {projects.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </>
      )}

      <h3 className="section-title">Posts</h3>
      {shownPosts.length === 0 && <div className="card empty muted">Nenhum post.</div>}
      {shownPosts.map((p) => (
        <PostCard key={p.id} post={p} checkins={checkins} canDelete={isMe} onDelete={remove} />
      ))}
      </>
      )}
    </>
  )
}
