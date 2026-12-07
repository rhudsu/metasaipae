import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { createGroup, getMyGroups } from '../lib/api'

export default function Groups() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [groups, setGroups] = useState(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    getMyGroups(user.id).then(setGroups).catch((e) => setError(e.message))
  }, [user.id])

  async function create(e) {
    e.preventDefault()
    try {
      const g = await createGroup(name.trim(), user.id)
      navigate(`/grupo/${g.id}`)
    } catch (err) {
      setError(err.message)
    }
  }

  function join(e) {
    e.preventDefault()
    const c = code.trim().split('/').pop()
    if (c) navigate(`/convite/${c}`)
  }

  return (
    <>
      <header className="page-head">
        <h1>Grupos</h1>
      </header>
      {error && <div className="error">{error}</div>}

      {groups?.map((g) => (
        <Link key={g.id} to={`/grupo/${g.id}`} className="card row-link">
          <b>{g.name}</b>
          <span className="muted small">{g.members} membros ›</span>
        </Link>
      ))}
      {groups?.length === 0 && <div className="card empty muted">Você ainda não está em nenhum grupo.</div>}

      <form className="card inline-form" onSubmit={create}>
        <input required placeholder="Nome do novo grupo" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn primary">Criar</button>
      </form>

      <form className="card inline-form" onSubmit={join}>
        <input required placeholder="Código ou link de convite" value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn">Entrar</button>
      </form>
    </>
  )
}
