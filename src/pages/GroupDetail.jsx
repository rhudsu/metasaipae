import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Plus, Trophy, UserPlus } from 'lucide-react'
import { useAuth } from '../auth'
import { acceptGroupGoal, getCheckinsForGoals, getGoalsOfUsers, getGroup, getGroupGoals, leaveGroup } from '../lib/api'
import { checkinMap } from '../lib/analysis'
import { typeOf } from '../lib/goalTypes'
import { goalPeriod } from '../lib/periods'
import { ask } from '../lib/ask'
import { DEMO } from '../lib/supabase'
import Avatar from '../components/Avatar'
import PeriodPicker from '../components/PeriodPicker'
import Skeleton from '../components/Skeleton'

function scoreOf(goal, checkins, period) {
  const map = checkinMap(checkins.filter((c) => c.goal_id === goal.id))
  return goalPeriod(goal, map, period).cur
}

function Ranking({ rows, label }) {
  return (
    <ol className="ranking">
      {rows.map((r, i) => (
        <li key={r.profile.id}>
          <Link to={r.href || `/perfil/${r.profile.id}`} className="owner">
            <span className="pos">{i + 1}</span>
            <Avatar profile={r.profile} size={34} />
            <div>
              <b>{r.profile.name}</b>
              <div className="muted small">{label(r)}</div>
            </div>
          </Link>
          <div className={`rank-score${i === 0 && r.score ? ' first' : ''}`}>
            {i === 0 && r.score ? <Trophy size={16} aria-label="Primeiro lugar" /> : null}
            {r.score == null ? '–' : `${Math.round(r.score * 100)}%`}
          </div>
        </li>
      ))}
    </ol>
  )
}

export default function GroupDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [period, setPeriod] = useState('week')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    const group = await getGroup(id)
    const goals = await getGoalsOfUsers(group.members.map((m) => m.id))
    const { groupGoals, goals: participations } = await getGroupGoals(id)
    const ids = [...new Set([...goals, ...participations].map((g) => g.id))]
    const checkins = await getCheckinsForGoals(ids, 120)
    setData({ group, goals, groupGoals, participations, checkins })
  }

  useEffect(() => {
    load().catch((e) => setError(e.message))
  }, [id])

  if (!data) return <Skeleton error={error} />
  const { group, goals, groupGoals, participations, checkins } = data

  const ranking = group.members
    .map((m) => {
      const mine = goals.filter((g) => g.user_id === m.id)
      const score = mine.length ? mine.reduce((s, g) => s + scoreOf(g, checkins, period).pct, 0) / mine.length : null
      return { profile: m, goals: mine.length, score }
    })
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1))

  const inviteLink = DEMO
    ? `${window.location.href.split('#')[0]}#/convite/${group.invite_code}`
    : `${window.location.origin}/convite/${group.invite_code}`

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: group.name, text: `Entra no meu grupo de metas "${group.name}"!`, url: inviteLink })
        return
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(inviteLink)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  async function join(gg) {
    try {
      await acceptGroupGoal(gg, user.id)
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  async function leave() {
    if (!ask('Sair deste grupo?')) return
    await leaveGroup(group.id, user.id)
    navigate('/grupos', { replace: true })
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{group.name}</h1>
          <div className="muted small">{group.members.length} membros</div>
        </div>
        <button className="btn primary" onClick={share}>
          <UserPlus size={18} aria-hidden="true" />
          {copied ? 'Link copiado!' : 'Convidar'}
        </button>
      </header>
      {error && <div className="error">{error}</div>}

      <PeriodPicker value={period} onChange={setPeriod} options={['week', 'month', 'quarter']} />

      <div className="section-row">
        <h3 className="section-title">Metas do grupo</h3>
        <Link className="btn" to={`/grupo/${group.id}/nova-meta`}>
          <Plus size={18} aria-hidden="true" /> Nova
        </Link>
      </div>
      {groupGoals.length === 0 && (
        <div className="card empty muted">Nenhuma meta do grupo ainda. Crie uma e todos podem aceitar o desafio.</div>
      )}
      {groupGoals.map((gg) => {
        const parts = participations.filter((g) => g.group_goal_id === gg.id)
        const mine = parts.find((g) => g.user_id === user.id)
        const rows = parts
          .map((g) => {
            const st = scoreOf(g, checkins, period)
            return { profile: g.profiles, score: st.pct, done: st.done, expected: st.expected, href: `/meta/${g.id}` }
          })
          .sort((a, b) => b.score - a.score)
        const creator = group.members.find((m) => m.id === gg.created_by)
        return (
          <section key={gg.id} className="card group-goal" style={{ borderTopColor: gg.color }}>
            <div className="group-goal-head">
              <div>
                <div className="goal-name">{gg.title}</div>
                <div className="muted small">
                  {typeOf(gg).describe(gg)} · proposta por {creator?.name || 'alguém'} · {parts.length}{' '}
                  {parts.length === 1 ? 'participante' : 'participantes'}
                </div>
              </div>
              {mine ? (
                <Link className="btn" to={`/meta/${mine.id}`}>
                  Minha meta
                </Link>
              ) : (
                <button className="btn primary" onClick={() => join(gg)}>
                  Participar
                </button>
              )}
            </div>
            {rows.length > 0 && <Ranking rows={rows} label={(r) => `${r.done} de ${r.expected} ${r.expected === 1 ? "dia" : "dias"}`} />}
          </section>
        )
      })}

      <h3 className="section-title">Ranking geral</h3>
      <section className="card">
        <Ranking rows={ranking} label={(r) => `${r.goals} metas visíveis`} />
      </section>

      <section className="card">
        <div className="muted small">Código de convite</div>
        <div className="code">{group.invite_code}</div>
      </section>

      <button className="btn danger" onClick={leave}>
        Sair do grupo
      </button>
    </>
  )
}
