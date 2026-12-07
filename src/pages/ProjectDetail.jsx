import { useEffect, useState } from 'react'
import { quiet, usePersisted } from '../lib/usePersisted'
import { Link, useParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, Check, PartyPopper, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useAuth } from '../auth'
import { addStep, createPost, deleteStep, getProject, saveProject, updateStep } from '../lib/api'
import { dueLabel, progress } from '../lib/projects'
import { shortDate, toKey } from '../lib/dates'
import BackButton from '../components/BackButton'
import BottomSheet from '../components/BottomSheet'
import Skeleton from '../components/Skeleton'
import { useConfirm } from '../components/Confirm'
import { undone } from '../lib/notice'
import { usePrefs } from '../lib/prefs'

const STATUS = [
  ['todo', 'A fazer'],
  ['doing', 'Fazendo'],
  ['done', 'Feita'],
]

export default function ProjectDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const prefs = usePrefs()
  const confirm = useConfirm()
  const [project, setProject] = usePersisted(`project:${id}`, null)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState('')
  const [open, setOpen] = useState(null)
  const [rename, setRename] = useState('')

  useEffect(() => {
    getProject(id).then(setProject).catch(quiet(setError, !!project))
  }, [id])

  if (!project) return <Skeleton error={error} />

  const isOwner = project.user_id === user.id
  const steps = project.project_steps
  const { done, total, pct } = progress(project)
  const due = dueLabel(project)
  const groups = { doing: [], todo: [], done: [] }
  for (const s of steps) groups[s.status]?.push(s)

  function patchStep(stepId, fields) {
    setProject((p) => ({ ...p, project_steps: p.project_steps.map((s) => (s.id === stepId ? { ...s, ...fields } : s)).sort((a, b) => a.position - b.position) }))
  }

  async function run(fn) {
    setError('')
    const before = project
    try {
      await fn()
    } catch (e) {
      setProject(before)
      undone(e)
      getProject(id).then(setProject).catch(() => {})
    }
  }

  const setStatus = (s, status) =>
    run(async () => {
      const fields = { status, done_at: status === 'done' ? new Date().toISOString() : null }
      patchStep(s.id, fields)
      await updateStep(s.id, fields)
    })

  async function add(e) {
    e.preventDefault()
    const title = draft.trim()
    if (!title) return
    setDraft('')
    run(async () => {
      const last = steps.length ? Math.max(...steps.map((s) => s.position)) : 0
      const position = Math.max(last + 1, Date.now() / 1000)
      const temp = { id: `tmp-${Date.now()}`, project_id: project.id, title: title.slice(0, 120), status: 'todo', position, created_at: new Date().toISOString() }
      setProject((p) => ({ ...p, project_steps: [...p.project_steps, temp] }))
      const s = await addStep(project.id, temp.title, position)
      setProject((p) => ({ ...p, project_steps: p.project_steps.map((x) => (x.id === temp.id ? s : x)) }))
    })
  }

  function move(s, dir) {
    const list = groups[s.status]
    const j = list.findIndex((x) => x.id === s.id) + dir
    const other = list[j]
    if (!other) return
    run(async () => {
      patchStep(s.id, { position: other.position })
      patchStep(other.id, { position: s.position })
      await Promise.all([updateStep(s.id, { position: other.position }), updateStep(other.id, { position: s.position })])
    })
  }

  async function removeStep(s) {
    setOpen(null)
    if (!(await confirm({ title: 'Apagar etapa?', message: `"${s.title}" sai do projeto.`, confirmLabel: 'Apagar', danger: true }))) return
    run(async () => {
      setProject((p) => ({ ...p, project_steps: p.project_steps.filter((x) => x.id !== s.id) }))
      await deleteStep(s.id)
    })
  }

  async function conclude() {
    if (!(await confirm({ title: 'Concluir projeto?', message: 'Vai aparecer um post no feed dos seus grupos comemorando.', confirmLabel: 'Concluir' }))) return
    run(async () => {
      const done_at = new Date().toISOString()
      setProject((p) => ({ ...p, done_at }))
      await saveProject({ ...project, done_at })
      if (!project.is_hidden && prefs.post_projects) await createPost({ userId: user.id, goalId: null, text: `🏁 Concluí o projeto "${project.title}"! Foram ${total} etapas.` })
    })
  }

  const reopen = () =>
    run(async () => {
      setProject((p) => ({ ...p, done_at: null }))
      await saveProject({ ...project, done_at: null })
    })

  const current = open && steps.find((s) => s.id === open)

  const row = (s) => (
    <li key={s.id} className={`step ${s.status}`}>
      <button
        type="button"
        className="step-check"
        style={s.status === 'done' ? { background: project.color, borderColor: project.color } : { borderColor: project.color }}
        aria-pressed={s.status === 'done'}
        aria-label={s.status === 'done' ? `${s.title}: feita. Toque para reabrir` : `Marcar ${s.title} como feita`}
        disabled={!isOwner}
        onClick={() => setStatus(s, s.status === 'done' ? 'todo' : 'done')}
      >
        {s.status === 'done' && <Check size={16} strokeWidth={3} aria-hidden="true" />}
      </button>
      {isOwner ? (
        <button type="button" className="step-title" onClick={() => { setRename(s.title); setOpen(s.id) }}>
          <span>{s.title}</span>
          {s.status === 'done' && s.done_at && <small className="muted">{shortDate(toKey(new Date(s.done_at)))}</small>}
        </button>
      ) : (
        <span className="step-title">
          <span>{s.title}</span>
        </span>
      )}
    </li>
  )

  return (
    <>
      <header className="page-head">
        <BackButton />
        <div className="grow">
          <h1 style={{ color: project.color }}>{project.title}</h1>
          {!isOwner && (
            <Link to={`/perfil/${project.user_id}`} className="muted small">
              Projeto de {project.profiles?.name}
            </Link>
          )}
        </div>
        {isOwner && (
          <Link className="btn" to={`/projeto/${project.id}/editar`}>
            Editar
          </Link>
        )}
      </header>

      {error && <div className="error">{error}</div>}

      <section className="card project-summary">
        <div className="project-summary-top">
          <span className="big-pct" style={{ color: project.color }}>{pct}%</span>
          <div>
            <b>
              {done} de {total} etapas
            </b>
            <div className="muted small">
              {project.done_at ? `Concluído em ${shortDate(toKey(new Date(project.done_at)))}` : due ? <span className={due.late ? 'late' : ''}>{due.text}</span> : 'Sem prazo'}
            </div>
          </div>
        </div>
        <div className="bar">
          <div style={{ width: `${pct}%`, background: project.color }} />
        </div>
        {project.description && <p className="project-desc">{project.description}</p>}
      </section>

      {isOwner && !project.done_at && total > 0 && done === total && (
        <section className="card celebrate">
          <PartyPopper size={22} aria-hidden="true" />
          <div className="grow">
            <b>Todas as etapas feitas!</b>
            <div className="muted small">Fechou tudo? Conclua o projeto.</div>
          </div>
          <button type="button" className="btn primary" onClick={conclude}>
            Concluir
          </button>
        </section>
      )}
      {isOwner && project.done_at && (
        <button type="button" className="btn ghost" onClick={reopen}>
          <RotateCcw size={16} aria-hidden="true" /> Reabrir projeto
        </button>
      )}

      {groups.doing.length > 0 && (
        <section className="card">
          <h3>Fazendo</h3>
          <ul className="steps">{groups.doing.map(row)}</ul>
        </section>
      )}

      {!(project.done_at && groups.todo.length === 0) && (
      <section className="card">
        <h3>A fazer</h3>
        {groups.todo.length === 0 && <p className="muted small">{total === 0 ? 'Nenhuma etapa ainda. Quebre o projeto em passos pequenos.' : 'Nada pendente.'}</p>}
        <ul className="steps">{groups.todo.map(row)}</ul>
        {isOwner && !project.done_at && (
          <form className="add-step" onSubmit={add}>
            <input value={draft} maxLength={120} onChange={(e) => setDraft(e.target.value)} placeholder="Nova etapa" aria-label="Nova etapa" />
            <button className="btn" disabled={!draft.trim()} aria-label="Adicionar etapa">
              <Plus size={18} aria-hidden="true" />
            </button>
          </form>
        )}
      </section>
      )}

      {groups.done.length > 0 && (
        <details className="card done-steps">
          <summary>
            <h3>Feitas ({groups.done.length})</h3>
          </summary>
          <ul className="steps">{[...groups.done].sort((a, b) => (b.done_at || '').localeCompare(a.done_at || '')).map(row)}</ul>
        </details>
      )}

      <BottomSheet open={!!current} onClose={() => setOpen(null)} title="Etapa">
        {current && (
          <div className="sheet-stack">
            <form
              className="add-step"
              onSubmit={(e) => {
                e.preventDefault()
                const t = rename.trim()
                if (!t || t === current.title) return
                run(async () => {
                  patchStep(current.id, { title: t })
                  await updateStep(current.id, { title: t.slice(0, 120) })
                })
              }}
            >
              <input value={rename} maxLength={120} onChange={(e) => setRename(e.target.value)} aria-label="Nome da etapa" />
              <button className="btn" disabled={!rename.trim() || rename.trim() === current.title}>
                Salvar
              </button>
            </form>
            <div className="chip-grid three" role="group" aria-label="Situação">
              {STATUS.map(([k, l]) => (
                <button type="button" key={k} className={current.status === k ? 'on' : ''} aria-pressed={current.status === k} onClick={() => setStatus(current, k)}>
                  {l}
                </button>
              ))}
            </div>
            <div className="row">
              <button type="button" className="btn grow" onClick={() => move(current, -1)} disabled={groups[current.status][0]?.id === current.id}>
                <ArrowUp size={16} aria-hidden="true" /> Subir
              </button>
              <button type="button" className="btn grow" onClick={() => move(current, 1)} disabled={groups[current.status].at(-1)?.id === current.id}>
                <ArrowDown size={16} aria-hidden="true" /> Descer
              </button>
            </div>
            <button type="button" className="btn danger" onClick={() => removeStep(current)}>
              <Trash2 size={16} aria-hidden="true" /> Apagar etapa
            </button>
          </div>
        )}
      </BottomSheet>
    </>
  )
}
