import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Plus, X } from 'lucide-react'
import { deleteProject, getProject, saveProject } from '../lib/api'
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

  useEffect(() => {
    if (id)
      getProject(id)
        .then(({ profiles, project_steps, ...p }) => {
          setProject(p)
          setDueDays(p.due_on ? null : 0)
        })
        .catch((e) => setError(e.message))
  }, [id])

  if (!project) return <Skeleton error={error} />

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
      navigate(`/projeto/${saved.id}`, { replace: true })
    } catch (err) {
      fail(err, setError)
      setSaving(false)
    }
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
          {!id && <p className="muted small">Algo grande, que você vai fazendo aos poucos, etapa por etapa.</p>}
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

      {!id && (
        <>
          <div className="label" id="etapas-label">Etapas</div>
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
              placeholder={steps.length ? 'Próxima etapa' : 'Primeira etapa, ex.: Correr 5 km'}
              aria-label="Nova etapa"
            />
            <button type="button" className="btn" onClick={addDraft} disabled={!draft.trim()} aria-label="Adicionar etapa">
              <Plus size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="muted small">Pode começar com poucas. Dá para adicionar e mudar etapas depois.</div>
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
