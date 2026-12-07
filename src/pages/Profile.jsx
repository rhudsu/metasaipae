import { useEffect, useMemo, useState } from 'react'
import { quiet, usePersisted } from '../lib/usePersisted'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth'
import { deletePost, getCheckins, getFeed, getFollowCounts, getGoals, getProfile, getProjects, getRelations } from '../lib/api'
import FollowButton from '../components/FollowButton'
import ProjectCard from '../components/ProjectCard'
import { Link2, MapPin, Pencil, Settings, Target } from 'lucide-react'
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
import Img from '../components/Img'
import Medals, { MedalIcon } from '../components/Medals'
import { findMedal, medalsOf, profileStats, TIERS } from '../lib/medals'

export default function Profile() {
  const { id } = useParams()
  const { user, signOut, profile: myProfile } = useAuth()
  const [data, setData] = usePersisted(`profile:${id}`, null)
  const [error, setError] = useState('')
  const isMe = id === user.id
  const confirm = useConfirm()

  useEffect(() => {
    Promise.all([getProfile(id), getGoals(id), getCheckins({ userId: id }), getFeed({ userId: id }), getProjects(id).catch(() => []), getFollowCounts(id).catch(() => null), getRelations(user.id).catch(() => ({}))])
      .then(([profile, goals, checkins, posts, projects, counts, rels]) => {
        const rel = { id, name: profile.name, iFollow: false, followsMe: false, ...rels[id] }
        setData({ profile, goals, checkins, posts, projects, counts, rel })
      })
      .catch(quiet(setError, !!data))
  }, [id])

  useOutbox()
  const medals = useMemo(() => (data ? medalsOf(profileStats(data)) : []), [data])

  if (!data) return <Skeleton error={error} />

  const { goals, checkins, posts, projects, counts, rel } = data
  const profile = isMe && myProfile ? { ...data.profile, ...myProfile } : data.profile
  const featured = findMedal(medals, profile.featured_badge)
  const safeLink = /^https?:\/\//i.test(profile.link || '') ? profile.link : null
  const me = { id: user.id, name: data.profile.name, avatar_url: data.profile.avatar_url }
  const shownPosts = (overlayFeed(posts, isMe ? me : null) || []).filter((p) => p.user_id === id)
  const hidden = !isMe && !(rel.iFollow && rel.followsMe) && !goals.length && !posts.length && !projects.length

  function relChanged(r) {
    const d = r.iFollow ? 1 : -1
    setData({ ...data, rel: r, counts: counts && { ...counts, followers: Number(counts.followers) + d } })
    if (r.iFollow && r.followsMe) getGoals(id).then((g) => setData((x) => ({ ...x, goals: g }))).catch(() => {})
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
      {profile.cover_url && (
        <div className="profile-cover">
          <Img src={profile.cover_url} alt={`Capa de ${profile.name}`} />
        </div>
      )}
      <section className="profile-head">
        <Avatar profile={profile} size={72} />
        <div>
          <h1>{profile.name}</h1>
          {featured && (
            <span className="featured-medal">
              <MedalIcon medal={featured} size={14} /> {featured.title} · {TIERS[featured.tier - 1]}
            </span>
          )}
          {profile.focus && (
            <p className="profile-focus">
              <Target size={15} aria-hidden="true" /> {profile.focus}
            </p>
          )}
          {profile.bio && <p className="muted">{profile.bio}</p>}
          {(profile.location || safeLink) && (
            <div className="profile-meta">
              {profile.location && (
                <span>
                  <MapPin size={14} aria-hidden="true" /> {profile.location}
                </span>
              )}
              {safeLink && (
                <a href={safeLink} target="_blank" rel="noopener noreferrer nofollow">
                  <Link2 size={14} aria-hidden="true" /> {safeLink.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')}
                </a>
              )}
            </div>
          )}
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
              <Link className="btn" to="/perfil/editar">
                <Pencil size={16} aria-hidden="true" /> Editar perfil
              </Link>
              <button className="btn" onClick={async () => (await confirm({ title: 'Sair da conta?', message: 'Para voltar, é só entrar com seu e-mail e senha.', confirmLabel: 'Sair' })) && signOut()}>
                Sair
              </button>
            </div>
          )}
        </div>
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
      <Medals medals={medals} />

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
