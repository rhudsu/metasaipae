import { Link } from 'react-router-dom'
import { ChevronsUp, FolderKanban, Mountain } from 'lucide-react'
import { levelInfo, levelReady } from '../lib/levels'
import { formatAmount, typeOf } from '../lib/goalTypes'

export default function LevelCard({ goal, map, isOwner, project, onLevelUp }) {
  const info = levelInfo(goal)
  if (!info && !project) return null
  const ready = info && levelReady(goal, map)
  const show = (n) => (typeOf(goal).period === 'week' ? `${n}x/sem` : formatAmount(goal, n))
  return (
    <section className="card level-card" style={{ '--goal': goal.color }}>
      {project && (
        <Link to={`/projeto/${project.id}`} className="level-project">
          <FolderKanban size={15} aria-hidden="true" /> Projeto: <b>{project.title}</b>
        </Link>
      )}
      {info && (
        <>
          <div className="level-head">
            <Mountain size={18} aria-hidden="true" />
            <b>
              Nível {info.index + 1} de {info.total}
            </b>
            <span className="muted small">{info.done ? 'último nível!' : `próximo: ${show(info.next)}`}</span>
          </div>
          <ol className="level-trail" aria-label="Níveis">
            {info.levels.map((n, i) => (
              <li key={n} className={i < info.index ? 'past' : i === info.index ? 'on' : ''}>
                {show(n)}
              </li>
            ))}
          </ol>
          {isOwner && !info.done && (
            <div className={`level-up${ready ? ' ready' : ''}`}>
              <p className="small">
                {ready ? `Você bateu ${show(info.current)} em ${ready.hits} dos últimos ${ready.of} dias. Pronto para subir?` : `Quando bater ${show(info.current)} em 5 dos últimos 7 dias, o app avisa aqui.`}
              </p>
              <button type="button" className={`btn${ready ? ' primary' : ''}`} onClick={() => onLevelUp(info.next)}>
                <ChevronsUp size={18} aria-hidden="true" /> Subir para {show(info.next)}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
