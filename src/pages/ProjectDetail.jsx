import { useEffect, useState } from 'react'
import { describeGoal } from '../lib/schedule'
import { quiet, usePersisted } from '../lib/usePersisted'
import { Link, useParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, Check, ChevronsUp, Link2, PartyPopper, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useAuth } from '../auth'
import { addStep, createPost, deleteStep, getGoals, getProject, saveGoal, saveProject, updateStep } from '../lib/api'
import { levelInfo, levelReady } from '../lib/levels'
import { checkinMap } from '../lib/analysis'
import { readCache, writeCache } from '../lib/cache'
import { dueLabel, progress } from '../lib/projects'
import { shortDate, toKey } from '../lib/dates'
import BackButton from '../components/BackButton'
import BottomSheet from '../components/BottomSheet'
import Skeleton from '../components/Skeleton'
import { useConfirm } from '../components/Confirm'
import { notify, undone } from '../lib/notice'
import SwipeRow from '../components/SwipeRow'
import { useLive } from '../lib/live'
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

  const [linking, setLinking] = useState(false)
  const [mine, setMine] = useState([])

  useEffect(() => {
    getProject(id).then(setProject).catch(quiet(setError, !!project))
  }, [id])

  useLive(user.id, () => getProject(id).then(setProject).catch(() => {}))

  function openLinking() {
    setMine((readCache(`today-goals:${user.id}`) || []).filter((g) => !g.group_goals))
    setLinking(true)
    getGoals(user.id).then((list) => setMine(list.filter((g) => !g.group_goals))).catch(() => {})
  }

  function link(goal) {
    setLinking(false)
    run(async () => {
      const { profiles, group_goals, ...fields } = goal
      setProject((p) => ({ ...p, goals: [...(p.goals || []).filter((g) => g.id !== goal.id), { ...fields, project_id: project.id }] }))
      await saveGoal({ ...fields, project_id: project.id })
    })
  }

  function unlink(goal) {
    run(async () => {
      setProject((p) => ({ ...p, goals: (p.goals || []).filter((g) => g.id !== goal.id) }))
      await saveGoal({ id: goal.id, project_id: null })
      const list = readCache(`today-goals:${user.id}`)
      if (list) writeCache(`today-goals:${user.id}`, list.map((g) => (g.id === goal.id ? { ...g, project_id: null } : g)))
      notify('Meta tirada do projeto. Ela continua nas suas metas.', 'ok')
    })
  }

  if (!project) return <Skeleton error={error} />

  const isOwner = project.user_id === user.id
  const steps = project.project_steps
  const { done, total, pct, goals: goalCount } = progress(project)
  const goals = project.goals || []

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
            <b>{[goalCount ? `${goalCount} ${goalCount === 1 ? 'meta' : 'metas'}` : null, total ? `${done} de ${total} etapas` : null].filter(Boolean).join(' · ') || 'Comece adicionando metas'}</b>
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

      {isOwner && !project.done_at && (total > 0 || goalCount > 0) && pct === 100 && (
        <section className="card celebrate">
          <PartyPopper size={22} aria-hidden="true" />
          <div className="grow">
            <b>{total ? 'Tudo no último nível e etapas feitas!' : 'Todas as metas no último nível!'}</b>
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

      <div className="section-row">
        <h3 className="section-title">Metas do projeto</h3>
      </div>
      {goals.length === 0 && <p className="muted small">{isOwner ? 'Coloque aqui as metas que levam ao objetivo. Cada uma pode subir de nível, como correr 5 km, depois 10, 15…' : 'Nenhuma meta neste projeto.'}</p>}
      {goals.map((g) => {
        const info = levelInfo(g)
        const ready = info && levelReady(g, checkinMap(g.checkins || []))
        return (
          <SwipeRow key={g.id} label={g.title} actionLabel="Tirar do projeto" onSwipe={() => unlink(g)} disabled={!isOwner}>
            <Link to={`/meta/${g.id}`} className="card project-goal" style={{ borderLeftColor: g.color }}>
              <div className="project-goal-top">
                <b>{g.title}</b>
                {ready && (
                  <span className="badge ready">
                    <ChevronsUp size={13} aria-hidden="true" /> pronto para subir
                  </span>
                )}
              </div>
              <span className="muted small">{describeGoal(g)}</span>
              {info && (
                <div className="progress-row">
                  <div className="bar">
                    <div style={{ width: `${Math.max(4, info.fraction * 100)}%`, background: g.color }} />
                  </div>
                  <span>
                    Nível {info.index + 1}/{info.total}
                  </span>
                </div>
              )}
            </Link>
          </SwipeRow>
        )
      })}
      {isOwner && goals.length > 0 && <p className="muted small swipe-hint">Arraste uma meta para o lado para tirar do projeto.</p>}
      {isOwner && !project.done_at && (
        <div className="row project-goal-actions">
          <Link className="btn grow" to={`/meta/nova?projeto=${project.id}`}>
            <Plus size={16} aria-hidden="true" /> Nova meta
          </Link>
          <button type="button" className="btn grow" onClick={openLinking}>
            <Link2 size={16} aria-hidden="true" /> Ligar meta
          </button>
        </div>
      )}

      {total > 0 && (
        <>
      <div className="section-row">
        <h3 className="section-title">Etapas</h3>
      </div>

      {groups.doing.length > 0 && (
        <section className="card">
          <h3>Fazendo</h3>
          <ul className="steps">{groups.doing.map(row)}</ul>
        </section>
      )}

      {!(project.done_at && groups.todo.length === 0) && (
      <section className="card">
        <h3>A fazer</h3>
        {groups.todo.length === 0 && <p className="muted small">{total === 0 ? 'Opcional: tarefas de uma vez só, como comprar o tênis ou fazer a inscrição.' : 'Nada pendente.'}</p>}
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
        </>
      )}

      <BottomSheet open={linking} onClose={() => setLinking(false)} title="Ligar uma meta ao projeto">
        <div className="sheet-stack">
          {mine.filter((g) => g.project_id !== project.id).length === 0 && <p className="muted small">Todas as suas metas já estão aqui. Crie uma nova.</p>}
          {mine
            .filter((g) => g.project_id !== project.id)
            .map((g) => (
              <button key={g.id} type="button" className="create-option" onClick={() => link(g)}>
                <span className="dot" style={{ background: g.color }} aria-hidden="true" />
                <span>
                  <b>{g.title}</b>
                  <small>{g.project_id ? 'Sai do outro projeto e entra neste' : describeGoal(g)}</small>
                </span>
              </button>
            ))}
        </div>
      </BottomSheet>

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
