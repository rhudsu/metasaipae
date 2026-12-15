import { useEffect } from 'react'
import { undone } from '../lib/notice'
import { usePersisted } from '../lib/usePersisted'
import { Camera, Trophy, UsersRound } from 'lucide-react'
import { challengeLabel, challengeOf } from '../lib/rules'
import { acceptGroupGoal, declineGroupGoal, getPendingGroupGoals } from '../lib/api'
import { typeOf } from '../lib/goalTypes'

export default function PendingGroupGoals({ userId, onAccepted }) {
  const [items, setItems] = usePersisted(`pending:${userId}`, [])

  useEffect(() => {
    getPendingGroupGoals(userId).then((l) => setItems(l.filter((g) => challengeOf(g)?.status !== 'ended'))).catch(() => {})
  }, [userId])

  async function answer(gg, accept) {
    const before = items
    setItems((list) => list.filter((x) => x.id !== gg.id))
    try {
      if (accept) onAccepted(await acceptGroupGoal(gg, userId), gg)
      else await declineGroupGoal(gg.id, userId)
    } catch (e) {
      setItems(before)
      undone(e)
    }
  }

  if (!items.length) return null
  return items.map((gg) => {
    const ch = challengeOf(gg)
    return (
    <section key={gg.id} className="card invite-card" style={{ borderColor: gg.color }}>
      <div className="with-icon muted small">
        <UsersRound size={16} aria-hidden="true" />
        {ch ? <Trophy size={16} aria-hidden="true" /> : null}
        {gg.profiles?.name} {ch ? 'lançou um desafio' : 'propôs'} no grupo {gg.groups?.name}
      </div>
      <div className="goal-name">{gg.title}</div>
      {gg.description && <p className="challenge-desc">{gg.description}</p>}
      <div className="meta-badges">
        <span className="muted small">{typeOf(gg).describe(gg)}</span>
        {ch && <span className={`badge challenge ${ch.status}`}>{ch.total} dias · {challengeLabel(ch)}</span>}
        {gg.require_photo && (
          <span className="badge with-icon">
            <Camera size={13} aria-hidden="true" /> exige foto
          </span>
        )}
      </div>
      <div className="row">
        <button className="btn primary" onClick={() => answer(gg, true)}>
          Participar
        </button>
        <button className="btn" onClick={() => answer(gg, false)}>
          Agora não
        </button>
      </div>
    </section>
    )
  })
}
