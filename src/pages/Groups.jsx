import { useEffect, useState } from 'react'
import { quiet, usePersisted } from '../lib/usePersisted'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Plus, Ticket, UsersRound } from 'lucide-react'
import BottomSheet from '../components/BottomSheet'
import { useAuth } from '../auth'
import { createGroup, getMyGroups } from '../lib/api'
import { COLORS } from '../lib/goalTypes'
import { fail } from '../lib/notice'
import { writeCache } from '../lib/cache'
import Fab from '../components/Fab'

function colorOf(name) {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return COLORS[h % COLORS.length]
}

export default function Groups() {
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [groups, setGroups] = usePersisted(`groups:${user.id}`, null)
  const [panel, setPanel] = useState(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    getMyGroups(user.id).then(setGroups).catch(quiet(setError, !!groups))
  }, [user.id])

  async function create(e) {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    try {
      const g = await createGroup(name.trim(), user.id)
      const me = { id: user.id, name: profile?.name, avatar_url: profile?.avatar_url, role: 'admin' }
      writeCache(`group:${g.id}`, { group: { ...g, members: [me] }, goals: [], groupGoals: [], participations: [], checkins: [], admin: true, bans: [] })
      navigate(`/grupo/${g.id}`)
    } catch (err) {
      fail(err, setError)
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
      </header>
      <Fab label="Novo grupo ou entrar com convite" onClick={() => open('create')} />

      <BottomSheet open={!!panel} onClose={() => setPanel(null)} title={panel === 'join' ? 'Entrar num grupo' : 'Novo grupo'}>
        <div className="sheet-stack">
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
                <input maxLength={40} placeholder="Ex.: Galera do treino" value={name} onChange={(e) => setName(e.target.value)} />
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
                <input autoCapitalize="off" autoCorrect="off" placeholder="Cole aqui o link ou o código" value={code} onChange={(e) => setCode(e.target.value)} />
              </label>
              <button className="btn primary big" disabled={!code.trim()}>
                Ver convite
              </button>
            </form>
          )}
        </div>
      </BottomSheet>

      {error && <div className="error">{error}</div>}

      {groups?.map((g) => (
        <Link key={g.id} to={`/grupo/${g.id}`} className="card group-row">
          <span className={`group-avatar${g.cover_url ? ' has-cover' : ''}`} style={g.cover_url ? { backgroundImage: `url("${g.cover_url}")` } : { background: colorOf(g.name) }} aria-hidden="true">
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

      {groups?.length === 0 && (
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
