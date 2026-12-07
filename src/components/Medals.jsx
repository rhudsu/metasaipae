import { TIERS } from '../lib/medals'

export function MedalIcon({ medal, size = 22 }) {
  const Icon = medal.icon
  return (
    <span className={`medal-icon tier-${medal.tier}`}>
      <Icon size={size} aria-hidden="true" />
    </span>
  )
}

export default function Medals({ medals, featured }) {
  const earned = medals.filter((m) => m.tier > 0)
  const sorted = [...earned.sort((a, b) => (b.key === featured) - (a.key === featured) || b.tier - a.tier), ...medals.filter((m) => m.tier === 0)]
  return (
    <section className="card">
      <h3>
        Medalhas <span className="muted small">{earned.length} de {medals.length}</span>
      </h3>
      <ul className="achievements medals">
        {sorted.map((m) => (
          <li key={m.key} className={`${m.tier ? 'earned' : ''}${m.key === featured ? ' featured' : ''}`}>
            {m.key === featured && <span className="medal-flag">Destaque</span>}
            <MedalIcon medal={m} />
            <b>{m.title}</b>
            <span className="muted small">
              {m.tier ? `${TIERS[m.tier - 1]} · ` : ''}
              {m.next ? `${m.value}/${m.next} ${m.unit}` : `${m.value} ${m.unit}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
