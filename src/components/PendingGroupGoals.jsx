import { useEffect, useState } from 'react'
import { UsersRound } from 'lucide-react'
import { acceptGroupGoal, declineGroupGoal, getPendingGroupGoals } from '../lib/api'
import { typeOf } from '../lib/goalTypes'

export default function PendingGroupGoals({ userId, onAccepted }) {
  const [items, setItems] = useState([])
  const [busy, setBusy] = useState(null)

  useEffect(() => {
    getPendingGroupGoals(userId).then(setItems).catch(() => setItems([]))
  }, [userId])

  async function answer(gg, accept) {
    setBusy(gg.id)
    try {
      if (accept) onAccepted(await acceptGroupGoal(gg, userId), gg)
      else await declineGroupGoal(gg.id, userId)
      setItems((list) => list.filter((x) => x.id !== gg.id))
    } finally {
      setBusy(null)
    }
  }

  if (!items.length) return null
  return items.map((gg) => (
    <section key={gg.id} className="card invite-card" style={{ borderColor: gg.color }}>
      <div className="with-icon muted small">
        <UsersRound size={16} aria-hidden="true" />
        {gg.profiles?.name} propôs no grupo {gg.groups?.name}
      </div>
      <div className="goal-name">{gg.title}</div>
      <div className="muted small">{typeOf(gg).describe(gg)}</div>
      <div className="row">
        <button className="btn primary" disabled={busy === gg.id} onClick={() => answer(gg, true)}>
          Aceitar e participar
        </button>
        <button className="btn" disabled={busy === gg.id} onClick={() => answer(gg, false)}>
          Agora não
        </button>
      </div>
    </section>
  ))
}
