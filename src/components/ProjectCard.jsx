import { Link } from 'react-router-dom'
import { FolderKanban, Lock, Trophy } from 'lucide-react'
import { dueLabel, nextStep, progress } from '../lib/projects'

export default function ProjectCard({ project }) {
  const { done, total, pct, goals } = progress(project)
  const next = nextStep(project)
  const due = dueLabel(project)
  return (
    <Link to={`/projeto/${project.id}`} className="card project-card" style={{ borderLeftColor: project.color }}>
      <div className="project-top">
        <span className="goal-name">
          {project.done_at ? <Trophy size={16} aria-hidden="true" /> : <FolderKanban size={16} aria-hidden="true" />}
          {project.title} {project.is_hidden && <Lock size={14} aria-label="Projeto oculto" />}
        </span>
        <b className="project-pct">{pct}%</b>
      </div>
      <div className="bar" role="img" aria-label={`${pct}% do projeto`}>
        <div style={{ width: `${pct}%`, background: project.color }} />
      </div>
      <div className="muted small project-meta">
        <span>{project.done_at ? 'Concluído' : [goals ? `${goals} ${goals === 1 ? 'meta' : 'metas'}` : null, total ? `${done} de ${total} etapas` : null].filter(Boolean).join(' · ') || 'Sem metas ainda'}</span>
        {due && <span className={due.late ? 'late' : ''}>{due.text}</span>}
      </div>
      {!project.done_at && next && (
        <div className="project-next">
          <span className={`step-dot ${next.status}`} aria-hidden="true" />
          {next.status === 'doing' ? 'Fazendo' : 'Próxima'}: {next.title}
        </div>
      )}
    </Link>
  )
}
