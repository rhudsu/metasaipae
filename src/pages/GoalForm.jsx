import Skeleton from '../components/Skeleton'
import { ask } from '../lib/ask'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth'
import { createGroupGoal, deleteGoal, getGoal, getGroup, saveGoal } from '../lib/api'
import { COLOR_NAMES, COLORS, GOAL_TYPES } from '../lib/goalTypes'

const EMPTY = { title: '', type: 'daily', target: 1, unit: '', color: COLORS[0], is_hidden: false }

export default function GoalForm() {
  const { id, groupId } = useParams()
  const [groupName, setGroupName] = useState('')
  const { user } = useAuth()
  const navigate = useNavigate()
  const [goal, setGoal] = useState(id ? null : EMPTY)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (groupId) getGroup(groupId).then((g) => setGroupName(g.name)).catch(() => {})
  }, [groupId])

  useEffect(() => {
    if (id)
      getGoal(id)
        .then(({ profiles, ...g }) => setGoal(g))
        .catch((e) => setError(e.message))
  }, [id])

  if (!goal) return <Skeleton error={error} />

  const type = GOAL_TYPES[goal.type]
  const set = (k) => (e) => setGoal({ ...goal, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  function pickType(t) {
    const T = GOAL_TYPES[t]
    setGoal({ ...goal, type: t, target: T.defaultTarget, unit: T.defaultUnit || '' })
  }

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    try {
      if (groupId) {
        await createGroupGoal({ groupId, userId: user.id, goal: { ...goal, target: Number(goal.target) || 1 } })
        return navigate(`/grupo/${groupId}`, { replace: true })
      }
      const saved = await saveGoal({
        ...goal,
        user_id: user.id,
        target: Number(goal.target) || 1,
        unit: goal.unit || null,
      })
      navigate(`/meta/${saved.id}`, { replace: true })
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  async function remove() {
    if (!ask('Apagar esta meta e todo o histórico dela?')) return
    await deleteGoal(id)
    navigate('/', { replace: true })
  }

  return (
    <form className="form" onSubmit={submit}>
      <header className="page-head">
        <div>
          <h1>{id ? 'Editar meta' : groupId ? 'Nova meta do grupo' : 'Nova meta'}</h1>
          {groupId && (
            <p className="muted small">
              Todos de {groupName || 'grupo'} vão receber o convite para aceitar. Você já entra participando.
            </p>
          )}
        </div>
      </header>
      {error && <div className="error">{error}</div>}

      <label>
        Nome da meta
        <input required value={goal.title} onChange={set('title')} placeholder="Ex.: Academia, Beber água, Ler" />
      </label>

      <div className="label" id="tipo-label">Tipo</div>
      <div className="type-grid" role="group" aria-labelledby="tipo-label">
        {Object.entries(GOAL_TYPES).map(([key, t]) => (
          <button
            type="button"
            key={key}
            className={`type-option${goal.type === key ? ' active' : ''}`}
            aria-pressed={goal.type === key}
            disabled={!!id}
            onClick={() => pickType(key)}
          >
            <b>{t.label}</b>
            <span>{t.description}</span>
          </button>
        ))}
      </div>
      {id && <div className="muted small">O tipo não pode ser alterado depois de criado.</div>}

      {type.targetLabel && (
        <label>
          {type.targetLabel}
          <input
            type="number"
            min="1"
            max={goal.type === 'weekly' ? 7 : undefined}
            required
            value={goal.target}
            onChange={set('target')}
          />
        </label>
      )}

      {goal.type === 'count' && (
        <label>
          Unidade
          <input value={goal.unit || ''} onChange={set('unit')} placeholder="vezes, páginas, flexões…" />
        </label>
      )}

      <div className="label" id="cor-label">Cor</div>
      <div className="colors" role="group" aria-labelledby="cor-label">
        {COLORS.map((c, i) => (
          <button
            type="button"
            key={c}
            className={`color${goal.color === c ? ' active' : ''}`}
            style={{ background: c }}
            onClick={() => setGoal({ ...goal, color: c })}
            aria-label={COLOR_NAMES[i]}
            aria-pressed={goal.color === c}
          />
        ))}
      </div>

      {!groupId && (
      <label className="switch">
        <input type="checkbox" checked={goal.is_hidden} onChange={set('is_hidden')} />
        <span>
          Meta oculta <small className="muted">(seus amigos não veem esta meta)</small>
        </span>
      </label>
      )}

      <button className="btn primary big" disabled={saving}>
        {saving ? 'Salvando…' : groupId ? 'Criar e convidar o grupo' : 'Salvar'}
      </button>
      {id && (
        <button type="button" className="btn danger" onClick={remove}>
          Apagar meta
        </button>
      )}
    </form>
  )
}
