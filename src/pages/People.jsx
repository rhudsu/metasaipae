import { useEffect, useState } from 'react'
import { quiet, usePersisted } from '../lib/usePersisted'
import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import { useAuth } from '../auth'
import { getRelations, searchPeople } from '../lib/api'
import Avatar from '../components/Avatar'
import BackButton from '../components/BackButton'
import FollowButton from '../components/FollowButton'
import Skeleton from '../components/Skeleton'
import { fail } from '../lib/notice'

function status(p) {
  if (p.iFollow && p.followsMe) return 'Vocês se seguem'
  if (p.followsMe) return 'Segue você'
  if (p.iFollow) return 'Esperando seguir de volta'
  return null
}

export default function People() {
  const { user } = useAuth()
  const [rel, setRel] = usePersisted(`people:${user.id}`, null)
  const [q, setQ] = useState('')
  const [results, setResults] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getRelations(user.id).then(setRel).catch(quiet(setError, !!rel))
  }, [user.id])

  useEffect(() => {
    const t = q.trim()
    if (t.length < 2) return setResults(null)
    const id = setTimeout(() => searchPeople(t).then(setResults).catch((e) => fail(e, setError)), 300)
    return () => clearTimeout(id)
  }, [q])

  if (!rel) return <Skeleton error={error} />

  const update = (p) => setRel({ ...rel, [p.id]: { ...rel[p.id], ...p } })
  const withRel = (p) => ({ ...p, iFollow: false, followsMe: false, ...rel[p.id] })
  const all = Object.values(rel)
  const sections = [
    ['Seguem você', all.filter((p) => p.followsMe && !p.iFollow)],
    ['Amigos', all.filter((p) => p.followsMe && p.iFollow)],
    ['Você segue', all.filter((p) => p.iFollow && !p.followsMe)],
  ]

  const row = (p) => (
    <li key={p.id} className="person">
      <Link to={`/perfil/${p.id}`} className="person-link">
        <Avatar profile={p} size={40} />
        <span>
          <b>{p.name}</b>
          {status(p) && <small className="muted">{status(p)}</small>}
        </span>
      </Link>
      <FollowButton me={user.id} person={p} onChange={update} small />
    </li>
  )

  return (
    <>
      <header className="page-head">
        <BackButton />
        <div className="grow">
          <h1>Pessoas</h1>
        </div>
      </header>
      {error && <div className="error">{error}</div>}

      <label className="search-box">
        <Search size={18} aria-hidden="true" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar pelo nome" aria-label="Buscar pessoas pelo nome" />
      </label>
      <p className="muted small">Quando vocês se seguem, um vê as metas, os projetos e os posts do outro, mesmo sem grupo em comum.</p>

      {results ? (
        <section className="card">
          {results.length === 0 ? <p className="muted">Ninguém com esse nome.</p> : <ul className="people">{results.map((p) => row(withRel(p)))}</ul>}
        </section>
      ) : (
        <>
          {sections.map(([title, list]) =>
            list.length ? (
              <section className="card" key={title}>
                <h3>{title}</h3>
                <ul className="people">{list.map(row)}</ul>
              </section>
            ) : null
          )}
          {all.length === 0 && <div className="card empty muted">Busque amigos pelo nome para seguir.</div>}
        </>
      )}
    </>
  )
}
