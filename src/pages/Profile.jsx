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
import PostCard from '../components/PostCard'
import Skeleton from '../components/Skeleton'
import { optimistic } from '../lib/notice'
import { overlayFeed } from '../lib/pending'
import { editPostIn } from '../components/PostComposer'
import { useOutbox } from '../lib/useOutbox'
import Img from '../components/Img'
import Medals from '../components/Medals'
import { findMedal, medalsOf, profileStats } from '../lib/medals'

export default function Profile() {
  const { id } = useParams()
  const { user, profile: myProfile } = useAuth()
  const [data, setData] = usePersisted(`profile:${id}`, null)
  const [error, setError] = useState('')
  const isMe = id === user.id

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

  function edit(post, changes) {
    return editPostIn((list) => setData((d) => ({ ...d, posts: list })), posts, user.id, post, changes)
  }

  function remove(postId) {
    return optimistic(setData, data, { ...data, posts: posts.filter((p) => p.id !== postId) }, () => deletePost(postId))
  }

  return (
    <>
      {!isMe && (
        <header className="page-head compact">
          <BackButton />
        </header>
      )}
      <section className="profile-head">
        <div className={`profile-id${profile.cover_url ? ' on-cover' : ''}`}>
          {profile.cover_url && <Img className="profile-cover-img" src={profile.cover_url} alt={`Capa de ${profile.name}`} />}
          {isMe && (
            <Link className="profile-gear" to="/configuracoes" aria-label="Configurações" title="Configurações">
              <Settings size={18} aria-hidden="true" />
            </Link>
          )}
          <Avatar profile={profile} size={60} />
          <div className="grow">
            <div className="profile-name-row">
              <h1>{profile.name}</h1>
              {!isMe && <FollowButton me={user.id} person={rel} onChange={relChanged} small />}
            </div>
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
          </div>
        </div>
      </section>

      {(isMe || profile.bio || profile.focus || profile.location || safeLink) && (
      <section className="card profile-about">
        {isMe && (
          <Link className="about-edit" to="/perfil/editar" aria-label="Editar perfil" title="Editar perfil">
            <Pencil size={16} aria-hidden="true" />
          </Link>
        )}
        {profile.bio && <p className="profile-bio">{profile.bio}</p>}
        {!profile.bio && !profile.focus && !profile.location && !safeLink && (
          <p className="muted small">Conte um pouco sobre você, sua meta principal e onde mora.</p>
        )}
        {(profile.focus || profile.location || safeLink) && (
          <ul className="about-list">
            {profile.focus && (
              <li className="focus">
                <Target size={16} aria-hidden="true" />
                <span>{profile.focus}</span>
              </li>
            )}
            {profile.location && (
              <li>
                <MapPin size={16} aria-hidden="true" />
                <span>{profile.location}</span>
              </li>
            )}
            {safeLink && (
              <li>
                <Link2 size={16} aria-hidden="true" />
                <a href={safeLink} target="_blank" rel="noopener noreferrer nofollow">
                  {safeLink.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')}
                </a>
              </li>
            )}
          </ul>
        )}
      </section>
      )}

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
      <Medals medals={medals} featured={featured?.key} />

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
        <PostCard key={p.id} post={p} checkins={checkins} canDelete={isMe} onDelete={remove} onEdit={edit} />
      ))}
      </>
      )}
    </>
  )
}
