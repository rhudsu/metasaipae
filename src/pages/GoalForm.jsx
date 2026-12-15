import Skeleton from '../components/Skeleton'
import { useConfirm } from '../components/Confirm'
import BackButton from '../components/BackButton'
import { Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth'
import { createGroupGoal, deleteGoal, deleteReminder, getGoal, getGroup, getProjects, getReminder, saveGoal, saveReminder } from '../lib/api'
import { buildLevels, canLevel, levelsAfter, levelsBefore } from '../lib/levels'
import LevelsEditor from '../components/LevelsEditor'
import { enablePush, pushState } from '../lib/push'
import { COLOR_NAMES, COLORS, GOAL_TYPES, UNIT_CHOICES } from '../lib/goalTypes'
import { addDays, fromKey, shortDate, startOfWeek, toKey, today } from '../lib/dates'
import { fail } from '../lib/notice'
import { usePrefs } from '../lib/prefs'
import { readCache, writeCache } from '../lib/cache'
import { WEEKEND, WORKDAYS, canSchedule, weekdaysLabel } from '../lib/schedule'

const EMPTY = { title: '', type: 'daily', target: 1, unit: '', color: COLORS[0], is_hidden: false, require_photo: false, track_slips: false }
const DESCRIPTION_MAX = 250
const DURATIONS = [3, 7, 14, 21, 30]
const DAY_CHIPS = [[1, 'S', 'Segunda'], [2, 'T', 'Terça'], [3, 'Q', 'Quarta'], [4, 'Q', 'Quinta'], [5, 'S', 'Sexta'], [6, 'S', 'Sábado'], [0, 'D', 'Domingo']]
const NO_REMINDER = { on: false, at: '08:00', repeat: false, until: '22:00', saved: false }
const PUSH_HINT = {
  blocked: 'As notificações estão bloqueadas para este app. Libere nas configurações do aparelho.',
  install: 'No iPhone, adicione o app à tela de início para receber lembretes.',
  unsupported: 'Este navegador não mostra notificações.',
}
const STARTS = () => [
  { key: toKey(today()), label: 'Hoje' },
  { key: toKey(addDays(today(), 1)), label: 'Amanhã' },
  { key: toKey(addDays(startOfWeek(today()), 7)), label: 'Segunda' },
].filter((o, i, all) => all.findIndex((x) => x.key === o.key) === i)

function stripGoal(g) {
  if (!g) return null
  const { profiles, pending, ...rest } = g
  return rest
}

function cachedGoal(userId, id) {
  return readCache(`goal:${id}`) || (readCache(`today-goals:${userId}`) || []).find((g) => g.id === id) || null
}

function keepGoal(userId, saved) {
  const before = readCache(`goal:${saved.id}`) || {}
  for (const pid of new Set([before.project_id, saved.project_id].filter(Boolean))) {
    const p = readCache(`project:${pid}`)
    if (!p) continue
    const rest = (p.goals || []).filter((g) => g.id !== saved.id)
    writeCache(`project:${pid}`, { ...p, goals: saved.project_id === pid ? [...rest, { ...before, ...saved }] : rest })
  }
  const goal = { ...before, ...saved }
  writeCache(`goal:${saved.id}`, goal)
  const list = readCache(`today-goals:${userId}`)
  if (list) writeCache(`today-goals:${userId}`, list.some((g) => g.id === saved.id) ? list.map((g) => (g.id === saved.id ? { ...g, ...saved } : g)) : [...list, goal])
}

export default function GoalForm() {
  const { id, groupId } = useParams()
  const [groupName, setGroupName] = useState('')
  const { user } = useAuth()
  const navigate = useNavigate()
  const confirm = useConfirm()
  const prefs = usePrefs()
  const [params] = useSearchParams()
  const [goal, setGoal] = useState(() => (id ? stripGoal(cachedGoal(user.id, id)) : { ...EMPTY, is_hidden: prefs.hide_new, project_id: params.get('projeto') || null }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [challenge, setChallenge] = useState(params.get('desafio') === '1')
  const [startsOn, setStartsOn] = useState(toKey(today()))
  const [days, setDays] = useState(7)
  const [description, setDescription] = useState('')
  const [customUnit, setCustomUnit] = useState(false)
  const [rem, setRem] = useState(NO_REMINDER)
  const [projects, setProjects] = useState(() => (readCache(`today-projects:${user.id}`) || []).filter((p) => !p.done_at))
  const [levelsOn, setLevelsOn] = useState(null)
  const [levelsDraft, setLevelsDraft] = useState(null)
  const [push, setPush] = useState(pushState)

  useEffect(() => {
    if (groupId) getGroup(groupId).then((g) => setGroupName(g.name)).catch(() => {})
    getProjects(user.id).then((list) => setProjects(list.filter((p) => !p.done_at))).catch(() => {})
  }, [groupId])

  useEffect(() => {
    if (id)
      getGoal(id)
        .then((g) => setGoal(stripGoal(g)))
        .catch((e) => !(e.network && cachedGoal(user.id, id)) && setError(e.message))
    if (id)
      getReminder(id)
        .then((r) => r && setRem({ on: true, at: r.at.slice(0, 5), repeat: !!r.until, until: (r.until || '22:00').slice(0, 5), saved: true }))
        .catch(() => {})
  }, [id])

  if (!goal) return <Skeleton error={error} />

  const type = GOAL_TYPES[goal.type]
  const hasLevels = levelsOn ?? !!goal.levels?.length
  const draftLevels = levelsDraft ?? levelsAfter(goal)
  const pastLevels = levelsBefore(goal).filter((n) => n !== Number(goal.target) && !draftLevels.includes(n))
  const levelPreview = hasLevels ? buildLevels(goal.target, draftLevels, pastLevels) : null
  const custom = customUnit || (!!goal.unit && !UNIT_CHOICES.some((u) => u.unit === goal.unit))
  const pickUnit = (u) => {
    setCustomUnit(false)
    setGoal({ ...goal, unit: u.unit, target: id ? goal.target : u.target })
  }
  const someDays = Array.isArray(goal.weekdays) && goal.weekdays.length > 0
  const weeklyGoal = type?.period === 'week'
  const fewDays = weeklyGoal && someDays && goal.weekdays.length < (Number(goal.target) || 1)
  const toggleDay = (d) => {
    const cur = goal.weekdays || []
    const next = cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]
    if (next.length < 7) setGoal({ ...goal, weekdays: next })
  }
  const set = (k) => (e) => setGoal({ ...goal, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  function pickType(t) {
    const T = GOAL_TYPES[t]
    setGoal({ ...goal, type: t, target: T.defaultTarget, unit: T.defaultUnit || '', track_slips: t === 'avoid', require_photo: t === 'avoid' ? false : goal.require_photo })
  }

  async function toggleReminder(on) {
    setRem({ ...rem, on })
    if (!on || !['off', 'granted'].includes(push)) return
    try {
      await enablePush(user.id)
    } catch (e) {
      fail(e)
    }
    setPush(pushState())
  }

  async function storeReminder(goalId) {
    const wants = rem.on && !(goal.type === 'avoid' && goal.track_slips)
    if (!wants && !rem.saved) return
    try {
      if (wants)
        await saveReminder({ goal_id: goalId, user_id: user.id, at: rem.at, until: rem.repeat ? rem.until : null, tz: Intl.DateTimeFormat().resolvedOptions().timeZone })
      else await deleteReminder(goalId)
    } catch (e) {
      fail(e)
    }
  }

  async function submit(e) {
    e.preventDefault()
    if (canSchedule(goal) && fewDays) return setError(`Marque pelo menos ${goal.target} dias ou diminua as vezes por semana.`)
    setSaving(true)
    try {
      const shared = {
        target: Number(goal.target) || 1,
        unit: goal.unit || null,
        levels: canLevel(goal) ? levelPreview : null,
        weekdays: canSchedule(goal) && goal.weekdays?.length ? [...goal.weekdays].sort() : null,
      }
      if (groupId) {
        const extra = challenge ? { starts_on: startsOn, ends_on: toKey(addDays(new Date(startsOn + 'T00:00'), days - 1)), description } : {}
        const { mine } = await createGroupGoal({ groupId, userId: user.id, goal: { ...goal, ...extra, ...shared } })
        if (mine?.id && goal.project_id) await saveGoal({ id: mine.id, project_id: goal.project_id }).catch(fail)
        if (mine?.id) await storeReminder(mine.id)
        return navigate(`/grupo/${groupId}`, { replace: true })
      }
      const saved = await saveGoal({ ...goal, ...shared, user_id: user.id, project_id: goal.project_id || null })
      keepGoal(user.id, saved)
      await storeReminder(saved.id)
      navigate(params.get('projeto') && saved.project_id ? `/projeto/${saved.project_id}` : `/meta/${saved.id}`, { replace: true })
    } catch (err) {
      fail(err, setError)
      setSaving(false)
    }
  }

  async function remove() {
    if (!(await confirm({ title: 'Apagar esta meta?', message: 'Todo o histórico de dias, comentários e fotos dela some junto. Não dá para desfazer.', confirmLabel: 'Apagar meta', danger: true }))) return
    deleteGoal(id).catch(fail)
    writeCache(`today-goals:${user.id}`, (readCache(`today-goals:${user.id}`) || []).filter((g) => g.id !== id))
    navigate('/', { replace: true })
  }

  return (
    <form className="form" onSubmit={submit}>
      <header className="page-head">
        <BackButton />
        <div className="grow">
          <h1>{id ? 'Editar meta' : groupId ? 'Nova meta do grupo' : 'Nova meta'}</h1>
          {groupId && (
            <p className="muted small">
              Todo mundo de {groupName || 'grupo'} recebe o convite. Você já entra participando.
            </p>
          )}
        </div>
      </header>
      {error && <div className="error">{error}</div>}

      <label>
        Nome
        <input required value={goal.title} onChange={set('title')} placeholder="Ex.: Academia, Água, Leitura" />
      </label>

      {groupId && (
        <>
          <div className="label" id="modo-grupo-label">Formato</div>
          <div className="chip-grid two" role="group" aria-labelledby="modo-grupo-label">
            <button type="button" className={!challenge ? 'on' : ''} aria-pressed={!challenge} onClick={() => setChallenge(false)}>
              Hábito contínuo
            </button>
            <button type="button" className={challenge ? 'on' : ''} aria-pressed={challenge} onClick={() => setChallenge(true)}>
              <Trophy size={16} aria-hidden="true" /> Desafio
            </button>
          </div>
          <div className="muted small">
            {challenge ? 'Tem começo e fim. Ranking só do período e vencedor no final.' : 'Sem data para acabar. Cada um segue no seu ritmo, com ranking por período.'}
          </div>
          {challenge && (
            <div className="challenge-fields">
              <div className="label" id="dur-label">Duração</div>
              <div className="chip-grid" role="group" aria-labelledby="dur-label">
                {DURATIONS.map((n) => (
                  <button type="button" key={n} className={days === n ? 'on' : ''} aria-pressed={days === n} onClick={() => setDays(n)}>
                    {n}d
                  </button>
                ))}
              </div>
              <div className="label" id="start-label">Começa</div>
              <div className="chip-grid three" role="group" aria-labelledby="start-label">
                {STARTS().map((o) => (
                  <button type="button" key={o.key} className={startsOn === o.key ? 'on' : ''} aria-pressed={startsOn === o.key} onClick={() => setStartsOn(o.key)}>
                    {o.label}
                  </button>
                ))}
              </div>
              <div className="muted small">
                De {shortDate(startsOn)} a {shortDate(toKey(addDays(fromKey(startsOn), days - 1)))}. Dá para entrar até o último dia.
              </div>
              <label>
                Descrição <small className="muted">opcional</small>
                <textarea rows={3} maxLength={DESCRIPTION_MAX} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Regras, o que vale, prêmio para quem vencer…" />
                <span className="char-count">{description.length}/{DESCRIPTION_MAX}</span>
              </label>
            </div>
          )}
        </>
      )}


      <div className="label" id="tipo-label">Tipo</div>
      <div className="type-grid" role="group" aria-labelledby="tipo-label">
        {Object.entries(GOAL_TYPES).filter(([key, t]) => !t.hidden || goal.type === key).map(([key, t]) => (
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
      {id && <div className="muted small">O tipo não muda depois de criado.</div>}

      {goal.type === 'count' && (
        <>
          <div className="label" id="unidade-label">Unidade</div>
          <div className="chip-grid unit-grid" role="group" aria-labelledby="unidade-label">
            {UNIT_CHOICES.map((u) => (
              <button type="button" key={u.unit} className={!custom && (goal.unit || 'vezes') === u.unit ? 'on' : ''} aria-pressed={!custom && (goal.unit || 'vezes') === u.unit} onClick={() => pickUnit(u)}>
                {u.unit}
              </button>
            ))}
            <button type="button" className={custom ? 'on' : ''} aria-pressed={custom} onClick={() => { setCustomUnit(true); setGoal({ ...goal, unit: '' }) }}>
              Outra
            </button>
          </div>
          {custom && (
            <label>
              Qual unidade?
              <input autoFocus maxLength={20} value={goal.unit || ''} onChange={set('unit')} placeholder="flexões, capítulos, kcal…" required />
            </label>
          )}
        </>
      )}

      {type.targetLabel && (
        <label>
          {type.targetLabel}{goal.type === 'count' && goal.unit ? ` (${goal.unit})` : ''}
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

      {canSchedule(goal) && (
        <>
          <div className="label" id="dias-label">Quais dias?</div>
          <div className="segmented" role="group" aria-labelledby="dias-label">
            <button type="button" className={!someDays ? 'on' : ''} aria-pressed={!someDays} onClick={() => setGoal({ ...goal, weekdays: null })}>
              {weeklyGoal ? 'Qualquer dia' : 'Todo dia'}
            </button>
            <button type="button" className={someDays ? 'on' : ''} aria-pressed={someDays} onClick={() => !someDays && setGoal({ ...goal, weekdays: [...WEEKEND] })}>
              Dias da semana
            </button>
          </div>
          {someDays && (
            <>
              <div className="weekday-grid" role="group" aria-label="Dias da semana">
                {DAY_CHIPS.map(([d, l, name]) => (
                  <button type="button" key={d} className={goal.weekdays.includes(d) ? 'on' : ''} aria-pressed={goal.weekdays.includes(d)} aria-label={name} onClick={() => toggleDay(d)}>
                    {l}
                  </button>
                ))}
              </div>
              <div className="weekday-presets">
                {[[WEEKEND, 'Fim de semana'], [WORKDAYS, 'Dias úteis']].map(([days, l]) => (
                  <button type="button" key={l} className={weekdaysLabel({ ...goal, weekdays: days }) === weekdaysLabel(goal) ? 'on' : ''} onClick={() => setGoal({ ...goal, weekdays: [...days] })}>
                    {l}
                  </button>
                ))}
              </div>
              {fewDays ? (
                <div className="field-warn">Marque pelo menos {goal.target} dias para fazer {goal.target}x por semana.</div>
              ) : (
                <div className="muted small">
                  {weekdaysLabel(goal)}.{' '}
                  {weeklyGoal
                    ? 'A semana conta pelos dias marcados, e o lembrete só toca neles. Nos outros dias a meta fica apagadinha e no fim da lista.'
                    : 'Nos outros dias ela continua na tela Hoje, só que apagadinha e no fim da lista, e esses dias não contam na sua porcentagem.'}
                </div>
              )}
            </>
          )}
        </>
      )}

      {canLevel(goal) && (
        <div className="levels-box">
          <label className="switch">
            <span>
              Subir de nível aos poucos
              <small className="muted">Ex.: correr 5 km, depois 10, 15 e 21. Você sobe quando estiver pronto.</small>
            </span>
            <input type="checkbox" checked={hasLevels} onChange={(e) => setLevelsOn(e.target.checked)} />
          </label>
          {hasLevels && <LevelsEditor start={goal.target} unit={type?.period === 'week' ? 'x/sem' : goal.unit} past={pastLevels} value={draftLevels} onChange={setLevelsDraft} />}
        </div>
      )}

      {(projects.length > 0 || goal.project_id) && (
        <label>
          {groupId ? 'Projeto (só na sua meta)' : 'Projeto'}
          <select value={goal.project_id || ''} onChange={(e) => setGoal({ ...goal, project_id: e.target.value || null })}>
            <option value="">Nenhum</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
      )}

      {goal.type === 'avoid' && (
        <>
          <div className="label" id="modo-label">Como marcar</div>
          <div className="chip-grid two" role="group" aria-labelledby="modo-label">
            {[[true, 'Só quando furar'], [false, 'Todo dia limpo']].map(([v, l]) => (
              <button type="button" key={l} className={!!goal.track_slips === v ? 'on' : ''} aria-pressed={!!goal.track_slips === v} disabled={!!id} onClick={() => setGoal({ ...goal, track_slips: v, require_photo: v ? false : goal.require_photo })}>
                {l}
              </button>
            ))}
          </div>
          <div className="muted small">
            {goal.track_slips ? 'Cada dia conta como limpo sozinho. Se furar, você marca e a sequência zera.' : 'Você marca cada dia que ficou sem. Dia sem marcar não conta.'}
          </div>
        </>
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

      {!goal.track_slips && (
        <label className="switch">
          <input type="checkbox" checked={!!goal.require_photo} onChange={set('require_photo')} />
          <span>
            Exigir foto <small className="muted">O dia só conta com foto</small>
          </span>
        </label>
      )}

      {!(goal.type === 'avoid' && goal.track_slips) && (
        <>
          <label className="switch">
            <input type="checkbox" checked={rem.on} onChange={(e) => toggleReminder(e.target.checked)} />
            <span>
              Lembrar de marcar <small className="muted">{groupId ? 'Só para você. ' : ''}Notificação se ainda não marcou no dia</small>
            </span>
          </label>
          {rem.on && (
            <div className="reminder">
              <div className="reminder-row">
                <label>
                  Horário
                  <input type="time" required value={rem.at} onChange={(e) => setRem({ ...rem, at: e.target.value })} />
                </label>
                {rem.repeat && (
                  <label>
                    Até
                    <input type="time" required min={rem.at} value={rem.until} onChange={(e) => setRem({ ...rem, until: e.target.value })} />
                  </label>
                )}
              </div>
              <label className="switch">
                <input type="checkbox" checked={rem.repeat} onChange={(e) => setRem({ ...rem, repeat: e.target.checked })} />
                <span>Repetir de hora em hora até marcar</span>
              </label>
              {push === 'off' && (
                <button type="button" className="btn" onClick={() => toggleReminder(true)}>
                  Permitir notificações neste aparelho
                </button>
              )}
              {PUSH_HINT[push] && <small className="muted">{PUSH_HINT[push]}</small>}
            </div>
          )}
        </>
      )}

      {!groupId && (
      <label className="switch">
        <input type="checkbox" checked={goal.is_hidden} onChange={set('is_hidden')} />
        <span>
          Meta oculta <small className="muted">Só você vê</small>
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
