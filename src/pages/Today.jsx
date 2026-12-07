import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth'
import { getCheckins, getGoals, setCheckin } from '../lib/api'
import { addDays, startOfWeek, toKey, today, WEEKDAYS } from '../lib/dates'
import { dayRatio, typeOf } from '../lib/goalTypes'
import OverallCard from '../components/OverallCard'
import PendingGroupGoals from '../components/PendingGroupGoals'
import GroupBadge from '../components/GroupBadge'
import CheckinControl from '../components/CheckinControl'
import GoalProgress from '../components/GoalProgress'
import Skeleton from '../components/Skeleton'
import Streak from '../components/Streak'
import { Lock, Plus } from 'lucide-react'
import { analyze } from '../lib/analysis'

function weekCount(goal, map) {
  const ws = startOfWeek(today())
  let n = 0
  for (let i = 0; i < 7; i++) if (dayRatio(goal, map[toKey(addDays(ws, i))]) >= 1) n++
  return n
}

export default function Today() {
  const { user, profile } = useAuth()
  const [goals, setGoals] = useState(null)
  const [checkins, setCheckins] = useState([])
  const [saving, setSaving] = useState(null)
  const [error, setError] = useState('')
  const todayKey = toKey(today())

  useEffect(() => {
    Promise.all([getGoals(user.id), getCheckins({ userId: user.id })])
      .then(([g, c]) => {
        setGoals(g)
        setCheckins(c)
      })
      .catch((e) => setError(e.message))
  }, [user.id])

  function mapFor(goalId) {
    const m = {}
    for (const c of checkins) if (c.goal_id === goalId) m[c.day] = Number(c.value)
    return m
  }

  async function change(goal, value) {
    setSaving(goal.id)
    const prev = checkins
    const rest = checkins.filter((c) => !(c.goal_id === goal.id && c.day === todayKey))
    setCheckins(value > 0 ? [...rest, { goal_id: goal.id, day: todayKey, value }] : rest)
    try {
      await setCheckin(goal, todayKey, value)
    } catch (e) {
      setCheckins(prev)
      setError(e.message)
    }
    setSaving(null)
  }

  if (!goals) return <Skeleton error={error} />

  const d = today()
  const first = (profile?.name || '').split(' ')[0]
  const results = goals.map((g) => {
    const map = mapFor(g.id)
    const r = analyze(g, map)
    const doneToday = dayRatio(g, map[todayKey]) >= 1
    const weekMet = typeOf(g).period === 'week' && weekCount(g, map) >= g.target
    return { g, map, r, done: doneToday || weekMet }
  })
  const doneCount = results.filter((x) => x.done).length
  const allDone = goals.length > 0 && doneCount === goals.length

  return (
    <>
      <header className="page-head">
        <div>
          <div className="muted small">
            {WEEKDAYS[d.getDay()]}, {d.getDate()}/{d.getMonth() + 1}
          </div>
          <h1>Olá{first ? `, ${first}` : ''}</h1>
        </div>
        <Link className="btn primary" to="/meta/nova">
          <Plus size={18} aria-hidden="true" /> Meta
        </Link>
      </header>

      {error && <div className="error">{error}</div>}

      {goals.length > 0 && (
        <section className={`card today-summary${allDone ? ' all-done' : ''}`} aria-live="polite">
          <div className="ring" style={{ '--p': (doneCount / goals.length) * 100 }} role="img" aria-label={`${doneCount} de ${goals.length} metas cumpridas hoje`}>
            <span>
              {doneCount}/{goals.length}
            </span>
          </div>
          <div>
            <div className="summary-title">{allDone ? 'Dia completo!' : 'Metas de hoje'}</div>
            <div className="muted small">
              {allDone ? 'Você cumpriu tudo. Bora manter a sequência amanhã.' : `Faltam ${goals.length - doneCount} para fechar o dia.`}
            </div>
          </div>
        </section>
      )}

      <PendingGroupGoals
        userId={user.id}
        onAccepted={(goal, gg) =>
          setGoals((list) => [...list, { ...goal, group_goals: { id: gg.id, group_id: gg.group_id, groups: gg.groups } }])
        }
      />

      <OverallCard title="Sua frequência" goals={goals} checkins={checkins} />

      {goals.length === 0 && (
        <div className="card empty">
          <p>Você ainda não tem metas.</p>
          <Link className="btn primary" to="/meta/nova">
            Criar minha primeira meta
          </Link>
        </div>
      )}

      {results.map(({ g, map, r, done }) => {
        return (
          <section className={`card goal-card${done ? ' is-done' : ''}`} key={g.id} style={{ borderLeftColor: g.color }}>
            <div className="goal-head">
              <Link to={`/meta/${g.id}`} className="goal-title">
                <span className="goal-name">
                  {g.title} {g.is_hidden && <Lock size={14} aria-label="Meta oculta" />}
                </span>
                <span className="meta-badges">
                  <span className="muted small">{typeOf(g).describe(g)}</span>
                  <Streak value={r.streak.current} unit={typeOf(g).period === 'week' ? 'semanas' : 'dias'} />
                </span>
              </Link>
              {typeOf(g).input === 'toggle' && (
                <CheckinControl goal={g} value={map[todayKey] || 0} disabled={saving === g.id} onChange={(v) => change(g, v)} />
              )}
            </div>
            {g.group_goals && (
              <div className="group-line">
                <GroupBadge goal={g} />
              </div>
            )}
            <GoalProgress goal={g} map={map} />
            {typeOf(g).input === 'amount' && (
              <CheckinControl goal={g} value={map[todayKey] || 0} disabled={saving === g.id} onChange={(v) => change(g, v)} />
            )}
          </section>
        )
      })}
    </>
  )
}
