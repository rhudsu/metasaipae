import Skeleton from '../components/Skeleton'
import { ask } from '../lib/ask'
import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth'
import { createGroupGoal, deleteGoal, getGoal, getGroup, saveGoal } from '../lib/api'
import { COLOR_NAMES, COLORS, GOAL_TYPES } from '../lib/goalTypes'
import { addDays, toKey, today } from '../lib/dates'

const EMPTY = { title: '', type: 'daily', target: 1, unit: '', color: COLORS[0], is_hidden: false, require_photo: false }
const DURATIONS = [3, 7, 14, 21, 30]

export default function GoalForm() {
  const { id, groupId } = useParams()
  const [groupName, setGroupName] = useState('')
  const { user } = useAuth()
  const navigate = useNavigate()
  const [goal, setGoal] = useState(id ? null : EMPTY)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [params] = useSearchParams()
  const [challenge, setChallenge] = useState(params.get('desafio') === '1')
  const [startsOn, setStartsOn] = useState(toKey(today()))
  const [days, setDays] = useState(7)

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
        const extra = challenge ? { starts_on: startsOn, ends_on: toKey(addDays(new Date(startsOn + 'T00:00'), days - 1)) } : {}
        await createGroupGoal({ groupId, userId: user.id, goal: { ...goal, ...extra, target: Number(goal.target) || 1 } })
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
          <h1>{id ? 'Editar meta' : groupId ? (challenge ? 'Novo desafio' : 'Nova meta do grupo') : 'Nova meta'}</h1>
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

      <label className="switch">
        <input type="checkbox" checked={!!goal.require_photo} onChange={set('require_photo')} />
        <span>
          Exigir foto <small className="muted">(o dia só conta com uma foto, tirada na hora ou da galeria)</small>
        </span>
      </label>

      {groupId && (
        <>
          <label className="switch">
            <input type="checkbox" checked={challenge} onChange={(e) => setChallenge(e.target.checked)} />
            <span>
              Desafio com prazo <small className="muted">(tem início e fim, com ranking e vencedor)</small>
            </span>
          </label>
          {challenge && (
            <div className="challenge-fields">
              <div className="label" id="dur-label">Duração</div>
              <div className="segmented wrap" role="group" aria-labelledby="dur-label">
                {DURATIONS.map((n) => (
                  <button type="button" key={n} className={days === n ? 'on' : ''} aria-pressed={days === n} onClick={() => setDays(n)}>
                    {n} dias
                  </button>
                ))}
              </div>
              <label>
                Começa em
                <input type="date" min={toKey(today())} value={startsOn} onChange={(e) => setStartsOn(e.target.value || toKey(today()))} />
              </label>
              <div className="muted small">
                Termina em {toKey(addDays(new Date(startsOn + 'T00:00'), days - 1)).split('-').reverse().join('/')}. Quem entrar depois ainda pode participar até o fim.
              </div>
            </div>
          )}
        </>
      )}

      {!groupId && (
      <label className="switch">
        <input type="checkbox" checked={goal.is_hidden} onChange={set('is_hidden')} />
        <span>
          Meta oculta <small className="muted">(seus amigos não veem esta meta)</small>
        </span>
      </label>
      )}

      <button className="btn primary big" disabled={saving}>
        {saving ? 'Salvando…' : groupId ? (challenge ? 'Lançar desafio' : 'Criar e convidar o grupo') : 'Salvar'}
      </button>
      {id && (
        <button type="button" className="btn danger" onClick={remove}>
          Apagar meta
        </button>
      )}
    </form>
  )
}
