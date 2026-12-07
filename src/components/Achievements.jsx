import { Award, CalendarCheck, Flame, Medal, Star, Trophy } from 'lucide-react'
import { typeOf } from '../lib/goalTypes'

export default function Achievements({ goal, map, result, changes }) {
  const weekly = typeOf(goal).period === 'week'
  const count = Object.values(map).filter((v) => v > 0).length
  const best = result.streak.best
  const list = [
    { icon: Star, title: 'Primeiro passo', desc: 'Primeiro registro', value: count, goal: 1 },
    weekly
      ? { icon: Flame, title: 'Mês firme', desc: '4 semanas seguidas batidas', value: best, goal: 4 }
      : { icon: Flame, title: 'Semana de fogo', desc: '7 dias seguidos', value: best, goal: 7 },
    weekly
      ? { icon: Trophy, title: 'Trimestre de ferro', desc: '12 semanas seguidas', value: best, goal: 12 }
      : { icon: Trophy, title: 'Mês de ferro', desc: '30 dias seguidos', value: best, goal: 30 },
    { icon: CalendarCheck, title: 'Meio século', desc: '50 dias registrados', value: count, goal: 50 },
    { icon: Medal, title: 'Centenário', desc: '100 dias registrados', value: count, goal: 100 },
    { icon: Award, title: 'Subiu de nível', desc: 'Evoluiu a meta', value: changes.filter((c) => c.new_target > c.old_target).length, goal: 1 },
  ]
  const earned = list.filter((a) => a.value >= a.goal).length

  return (
    <section className="card">
      <h3>
        Conquistas <span className="muted small">{earned} de {list.length}</span>
      </h3>
      <ul className="achievements">
        {list.map((a) => {
          const ok = a.value >= a.goal
          const Icon = a.icon
          return (
            <li key={a.title} className={ok ? 'earned' : ''} style={ok ? { '--c': goal.color } : undefined}>
              <span className="ach-icon">
                <Icon size={22} aria-hidden="true" />
              </span>
              <b>{a.title}</b>
              <span className="muted small">{ok ? a.desc : `${Math.min(a.value, a.goal)}/${a.goal} · ${a.desc}`}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
