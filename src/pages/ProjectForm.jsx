import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ChevronDown, Link2, Pencil, Plus, X } from 'lucide-react'
import { deleteProject, getGoals, getProject, saveGoal, saveProject } from '../lib/api'
import { useAuth } from '../auth'
import { readCache, writeCache } from '../lib/cache'
import { parseLevels } from '../lib/levels'
import { describeGoal } from '../lib/schedule'
import BottomSheet from '../components/BottomSheet'
import { COLOR_NAMES, COLORS } from '../lib/goalTypes'
import { addDays, shortDate, toKey, today } from '../lib/dates'
import BackButton from '../components/BackButton'
import Skeleton from '../components/Skeleton'
import { useConfirm } from '../components/Confirm'
import { fail } from '../lib/notice'
import { usePrefs } from '../lib/prefs'

const DUES = [
  [0, 'Sem prazo'],
  [30, '1 mês'],
  [90, '3 meses'],
  [180, '6 meses'],
  [365, '1 ano'],
  [730, '2 anos'],
]

const EMPTY = { title: '', description: '', color: '#F97316', due_on: null, is_hidden: false }
const QUICK_UNITS = ['km', 'minutos', 'vezes', 'páginas']
const NEW_GOAL = { title: '', target: 5, unit: 'km', next: '' }

export default function ProjectForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const confirm = useConfirm()
  const prefs = usePrefs()
  const [project, setProject] = useState(id ? null : { ...EMPTY, is_hidden: prefs.hide_new })
  const [steps, setSteps] = useState([])
  const [draft, setDraft] = useState('')
  const [dueDays, setDueDays] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { user } = useAuth()
  const [newGoals, setNewGoals] = useState([])
  const [goalDraft, setGoalDraft] = useState(null)
  const [mine, setMine] = useState(() => readCache(`today-goals:${user.id}`) || [])
  const [linked, setLinked] = useState([])
  const [linking, setLinking] = useState(false)
  const [stepsOpen, setStepsOpen] = useState(false)

  useEffect(() => {
    if (id)
      getProject(id)
        .then(({ profiles, project_steps, ...p }) => {
          setProject(p)
          setDueDays(p.due_on ? null : 0)
        })
        .catch((e) => setError(e.message))
  }, [id])

  useEffect(() => {
    if (!id) getGoals(user.id).then(setMine).catch(() => {})
  }, [id])

  if (!project) return <Skeleton error={error} />

  const draftLevels = goalDraft ? parseLevels(goalDraft.next, Number(goalDraft.target)) : null
  function addGoal() {
    if (!goalDraft.title.trim() || !(Number(goalDraft.target) > 0)) return
    const { index, ...rest } = goalDraft
    const goal = { ...rest, title: goalDraft.title.trim().slice(0, 80), levels: draftLevels }
    setNewGoals(index == null ? [...newGoals, goal] : newGoals.map((g, j) => (j === index ? goal : g)))
    setGoalDraft(null)
  }

  const set = (k) => (e) => setProject({ ...project, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  function pickDue(n) {
    setDueDays(n)
    setProject({ ...project, due_on: n ? toKey(addDays(today(), n)) : null })
  }

  function addDraft() {
    const t = draft.trim()
    if (!t) return
    setSteps([...steps, t.slice(0, 120)])
    setDraft('')
  }

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const all = draft.trim() ? [...steps, draft.trim().slice(0, 120)] : steps
      const saved = await saveProject(project, all)
      if (!id) await linkGoals(saved)
      navigate(`/projeto/${saved.id}`, { replace: true })
    } catch (err) {
      fail(err, setError)
      setSaving(false)
    }
  }

  async function linkGoals(saved) {
    const base = { user_id: user.id, project_id: saved.id, color: project.color, is_hidden: !!project.is_hidden }
    const made = await Promise.all([
      ...newGoals.map((g) => saveGoal({ ...base, title: g.title, type: 'count', target: Number(g.target), unit: g.unit, levels: g.levels })),
      ...linked.map((gid) => saveGoal({ id: gid, project_id: saved.id })),
    ])
    const list = readCache(`today-goals:${user.id}`)
    if (!list) return
    const byId = Object.fromEntries(made.filter(Boolean).map((g) => [g.id, g]))
    writeCache(`today-goals:${user.id}`, [...list.map((g) => (byId[g.id] ? { ...g, project_id: saved.id } : g)), ...made.filter((g) => g && !list.some((x) => x.id === g.id))])
  }

  async function remove() {
    if (!(await confirm({ title: 'Apagar projeto?', message: 'O projeto e todas as etapas somem. Não dá para desfazer.', confirmLabel: 'Apagar', danger: true }))) return
    await deleteProject(id)
    navigate('/', { replace: true })
  }

  return (
    <form className="form" onSubmit={submit}>
      <header className="page-head">
        <BackButton />
        <div className="grow">
          <h1>{id ? 'Editar projeto' : 'Novo projeto'}</h1>
          {!id && <p className="muted small">Um objetivo grande, feito de metas que você vai evoluindo.</p>}
        </div>
      </header>
      {error && <div className="error">{error}</div>}

      <label>
        Nome
        <input required maxLength={80} value={project.title} onChange={set('title')} placeholder="Ex.: Correr uma meia maratona" />
      </label>

      <label>
        Objetivo <small className="muted">opcional</small>
        <textarea rows={2} maxLength={500} value={project.description || ''} onChange={set('description')} placeholder="Onde você quer chegar?" />
      </label>

      <div className="label" id="prazo-label">Prazo</div>
      <div className="chip-grid three" role="group" aria-labelledby="prazo-label">
        {DUES.map(([n, l]) => (
          <button type="button" key={n} className={dueDays === n ? 'on' : ''} aria-pressed={dueDays === n} onClick={() => pickDue(n)}>
            {l}
          </button>
        ))}
      </div>
      {project.due_on && <div className="muted small">Até {shortDate(project.due_on)}.</div>}

      {id && project.goals?.length > 0 && (
        <>
          <div className="label">Metas do projeto</div>
          {project.goals.map((g) => (
            <Link key={g.id} to={`/meta/${g.id}/editar`} className="card project-goal draft-goal" style={{ borderLeftColor: g.color }} aria-label={`Editar ${g.title}`}>
              <div className="project-goal-top">
                <b>{g.title}</b>
                <Pencil size={16} aria-hidden="true" className="muted" />
              </div>
              <span className="muted small">{describeGoal(g)}</span>
            </Link>
          ))}
        </>
      )}

      {!id && (
        <>
          <div className="label" id="metas-label">Metas do projeto</div>
          {newGoals.length === 0 && linked.length === 0 && !goalDraft && (
            <div className="muted small">Ex.: correr 5 km por dia e ir subindo para 10, 15 e 21 km. Cada meta pode subir de nível.</div>
          )}
          {newGoals.map((g, i) => goalDraft?.index === i ? null : (
            <div key={`n${i}`} className="card project-goal draft-goal" style={{ borderLeftColor: project.color }}>
              <div className="project-goal-top">
                <b>{g.title}</b>
                <span className="draft-goal-actions">
                  <button type="button" className="icon-btn" aria-label={`Editar ${g.title}`} onClick={() => setGoalDraft({ ...g, index: i })}>
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Tirar ${g.title}`}
                    onClick={() => {
                      setNewGoals(newGoals.filter((_, j) => j !== i))
                      if (goalDraft?.index != null) setGoalDraft(null)
                    }}
                  >
                    <X size={18} />
                  </button>
                </span>
              </div>
              <span className="muted small">{g.levels ? `Sobe de nível: ${g.levels.join(' › ')} ${g.unit}` : `${g.target} ${g.unit} por dia`}</span>
            </div>
          ))}
          {linked.map((gid) => {
            const g = mine.find((x) => x.id === gid)
            if (!g) return null
            return (
              <div key={gid} className="card project-goal draft-goal" style={{ borderLeftColor: g.color }}>
                <div className="project-goal-top">
                  <b>{g.title}</b>
                  <button type="button" className="icon-btn" aria-label={`Tirar ${g.title}`} onClick={() => setLinked(linked.filter((x) => x !== gid))}>
                    <X size={18} />
                  </button>
                </div>
                <span className="muted small">{describeGoal(g)}</span>
              </div>
            )
          })}
          {goalDraft && (
            <div className="card goal-draft">
              <label>
                Nome da meta
                <input autoFocus maxLength={80} value={goalDraft.title} onChange={(e) => setGoalDraft({ ...goalDraft, title: e.target.value })} placeholder="Ex.: Correr" />
              </label>
              <div className="goal-draft-row">
                <label>
                  Começa com
                  <input type="number" min="1" inputMode="decimal" value={goalDraft.target} onChange={(e) => setGoalDraft({ ...goalDraft, target: e.target.value })} />
                </label>
                <div className="chip-grid four" role="group" aria-label="Unidade">
                  {QUICK_UNITS.map((u) => (
                    <button type="button" key={u} className={goalDraft.unit === u ? 'on' : ''} aria-pressed={goalDraft.unit === u} onClick={() => setGoalDraft({ ...goalDraft, unit: u })}>
                      {u}
                    </button>
                  ))}
                </div>
              </div>
              <label>
                Próximos níveis <small className="muted">opcional</small>
                <input inputMode="decimal" value={goalDraft.next} onChange={(e) => setGoalDraft({ ...goalDraft, next: e.target.value })} placeholder={`${Number(goalDraft.target) * 2 || 10}, ${Number(goalDraft.target) * 3 || 15}`} />
              </label>
              {draftLevels && (
                <ol className="level-trail" aria-label="Níveis">
                  {draftLevels.map((n) => (
                    <li key={n} className={n === Number(goalDraft.target) ? 'on' : ''}>
                      {n}
                    </li>
                  ))}
                </ol>
              )}
              <div className="row">
                <button type="button" className="btn grow" onClick={() => setGoalDraft(null)}>
                  Cancelar
                </button>
                <button type="button" className="btn primary grow" onClick={addGoal} disabled={!goalDraft.title.trim()}>
                  {goalDraft.index == null ? 'Adicionar meta' : 'Salvar meta'}
                </button>
              </div>
            </div>
          )}
          {!goalDraft && (
            <div className="row project-goal-actions">
              <button type="button" className="btn grow" onClick={() => setGoalDraft({ ...NEW_GOAL })}>
                <Plus size={16} aria-hidden="true" /> Criar meta
              </button>
              {mine.some((g) => !linked.includes(g.id)) && (
                <button type="button" className="btn grow" onClick={() => setLinking(true)}>
                  <Link2 size={16} aria-hidden="true" /> Ligar uma minha
                </button>
              )}
            </div>
          )}
          <BottomSheet open={linking} onClose={() => setLinking(false)} title="Ligar meta">
            <div className="sheet-stack">
              {mine.filter((g) => !linked.includes(g.id)).map((g) => (
                <button type="button" key={g.id} className="create-option" onClick={() => { setLinked([...linked, g.id]); setLinking(false) }}>
                  <span className="dot" style={{ background: g.color }} aria-hidden="true" />
                  <span>
                    <b>{g.title}</b>
                    <small>{g.project_id ? 'Sai do outro projeto e entra neste' : describeGoal(g)}</small>
                  </span>
                </button>
              ))}
            </div>
          </BottomSheet>

          <button type="button" className="steps-toggle" aria-expanded={stepsOpen || steps.length > 0} onClick={() => setStepsOpen(!stepsOpen)}>
            <span>
              <b>Etapas</b> <span className="muted">(opcional)</span>
              <small className="muted">Coisas de uma vez só, ex.: comprar tênis</small>
            </span>
            <ChevronDown size={20} aria-hidden="true" />
          </button>
          {(stepsOpen || steps.length > 0) && (
            <>
          {steps.length > 0 && (
            <ol className="draft-steps" aria-labelledby="etapas-label">
              {steps.map((s, i) => (
                <li key={i}>
                  <span>{s}</span>
                  <button type="button" className="icon-btn" aria-label={`Tirar ${s}`} onClick={() => setSteps(steps.filter((_, j) => j !== i))}>
                    <X size={18} />
                  </button>
                </li>
              ))}
            </ol>
          )}
          <div className="add-step">
            <input
              value={draft}
              maxLength={120}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addDraft()
                }
              }}
              placeholder={steps.length ? 'Próxima etapa' : 'Primeira etapa, ex.: Comprar tênis'}
              aria-label="Nova etapa"
            />
            <button type="button" className="btn" onClick={addDraft} disabled={!draft.trim()} aria-label="Adicionar etapa">
              <Plus size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="muted small">Pode começar com poucas. Dá para adicionar e mudar etapas depois.</div>
            </>
          )}
        </>
      )}

      <div className="label" id="cor-label">Cor</div>
      <div className="colors" role="group" aria-labelledby="cor-label">
        {['#F97316', ...COLORS].map((c, i) => (
          <button
            type="button"
            key={c}
            className={`color${project.color === c ? ' active' : ''}`}
            style={{ background: c }}
            onClick={() => setProject({ ...project, color: c })}
            aria-label={i === 0 ? 'Laranja forte' : COLOR_NAMES[i - 1]}
            aria-pressed={project.color === c}
          />
        ))}
      </div>

      <label className="switch">
        <input type="checkbox" checked={!!project.is_hidden} onChange={set('is_hidden')} />
        <span>
          Projeto oculto <small className="muted">Só você vê</small>
        </span>
      </label>

      <button className="btn primary big" disabled={saving}>
        {saving ? 'Salvando…' : id ? 'Salvar' : 'Criar projeto'}
      </button>
      {id && (
        <button type="button" className="btn danger" onClick={remove}>
          Apagar projeto
        </button>
      )}
    </form>
  )
}
