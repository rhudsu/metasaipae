import { Minus, TrendingDown, TrendingUp } from 'lucide-react'

export default function Analysis({ result, unitLabel }) {
  const { score, level, rate, streak, trend, tips } = result
  const [TrendIcon, trendText, trendClass] =
    trend > 0.05 ? [TrendingUp, 'subindo', 'good'] : trend < -0.05 ? [TrendingDown, 'caindo', 'bad'] : [Minus, 'estável', '']
  return (
    <div className="card">
      <div className="score-row">
        <div className="score" style={{ '--p': score }} role="img" aria-label={`Nota ${score} de 100`}>
          <span>{score}</span>
        </div>
        <div>
          <div className="score-level">{level}</div>
          <div className="muted small">Nota de 0 a 100 (últimas 4 semanas)</div>
        </div>
      </div>
      <div className="stats">
        <div>
          <b>{Math.round(rate * 100)}%</b>
          <span>cumprido</span>
        </div>
        <div>
          <b>{streak.current}</b>
          <span>{unitLabel} seguidos</span>
        </div>
        <div>
          <b>{streak.best}</b>
          <span>recorde</span>
        </div>
        <div>
          <b className={`trend ${trendClass}`}>
            <TrendIcon size={16} aria-hidden="true" /> {trendText}
          </b>
          <span>tendência</span>
        </div>
      </div>
      <h4>O que melhorar</h4>
      <ul className="tips">
        {tips.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </div>
  )
}
