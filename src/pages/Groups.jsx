import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Plus, Ticket, UsersRound, X } from 'lucide-react'
import { useAuth } from '../auth'
import { createGroup, getMyGroups } from '../lib/api'
import { COLORS } from '../lib/goalTypes'

function colorOf(name) {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return COLORS[h % COLORS.length]
}

export default function Groups() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [groups, setGroups] = useState(null)
  const [panel, setPanel] = useState(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef()

  useEffect(() => {
    getMyGroups(user.id).then(setGroups).catch((e) => setError(e.message))
  }, [user.id])

  useEffect(() => {
    if (panel) inputRef.current?.focus()
  }, [panel])

  async function create(e) {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    try {
      const g = await createGroup(name.trim(), user.id)
      navigate(`/grupo/${g.id}`)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  function join(e) {
    e.preventDefault()
    const c = code.trim().replace(/\/+$/, '').split('/').pop()
    if (c) navigate(`/convite/${c}`)
  }

  const open = (p) => {
    setPanel(p)
    setError('')
  }

  return (
    <>
      <header className="page-head">
        <h1>Grupos</h1>
        <button className="btn primary icon-only" aria-label="Novo grupo ou entrar com convite" aria-expanded={!!panel} onClick={() => open(panel ? null : 'create')}>
          {panel ? <X size={22} aria-hidden="true" /> : <Plus size={22} aria-hidden="true" />}
        </button>
      </header>

      {panel && (
        <section className="card sheet">
          <div className="segmented" role="tablist">
            <button type="button" role="tab" aria-selected={panel === 'create'} className={panel === 'create' ? 'on' : ''} onClick={() => open('create')}>
              <Plus size={16} aria-hidden="true" /> Criar grupo
            </button>
            <button type="button" role="tab" aria-selected={panel === 'join'} className={panel === 'join' ? 'on' : ''} onClick={() => open('join')}>
              <Ticket size={16} aria-hidden="true" /> Tenho convite
            </button>
          </div>
          {panel === 'create' ? (
            <form className="sheet-form" onSubmit={create}>
              <label>
                Nome do grupo
                <input ref={inputRef} maxLength={40} placeholder="Ex.: Galera do treino" value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <p className="muted small">Depois de criar, você recebe um link para mandar no WhatsApp da galera.</p>
              <button className="btn primary big" disabled={busy || !name.trim()}>
                {busy ? 'Criando…' : 'Criar grupo'}
              </button>
            </form>
          ) : (
            <form className="sheet-form" onSubmit={join}>
              <label>
                Código ou link do convite
                <input ref={inputRef} autoCapitalize="off" autoCorrect="off" placeholder="Cole aqui o link ou o código" value={code} onChange={(e) => setCode(e.target.value)} />
              </label>
              <button className="btn primary big" disabled={!code.trim()}>
                Ver convite
              </button>
            </form>
          )}
        </section>
      )}

      {error && <div className="error">{error}</div>}

      {groups?.map((g) => (
        <Link key={g.id} to={`/grupo/${g.id}`} className="card group-row">
          <span className="group-avatar" style={{ background: colorOf(g.name) }} aria-hidden="true">
            {g.name.trim()[0]?.toUpperCase()}
          </span>
          <span className="group-row-text">
            <b>{g.name}</b>
            <span className="muted small">
              {g.members} {g.members === 1 ? 'membro' : 'membros'}
            </span>
          </span>
          <ChevronRight size={20} aria-hidden="true" className="muted" />
        </Link>
      ))}

      {groups?.length === 0 && !panel && (
        <section className="card empty">
          <UsersRound size={36} aria-hidden="true" className="empty-icon" />
          <p>Metas ficam mais fáceis com a galera junto.</p>
          <div className="row center">
            <button className="btn primary" onClick={() => open('create')}>
              <Plus size={18} aria-hidden="true" /> Criar grupo
            </button>
            <button className="btn" onClick={() => open('join')}>
              <Ticket size={18} aria-hidden="true" /> Tenho convite
            </button>
          </div>
        </section>
      )}
    </>
  )
}
