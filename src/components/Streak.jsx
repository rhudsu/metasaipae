import { Flame } from 'lucide-react'

export default function Streak({ value, unit = 'dias' }) {
  return (
    <span className={`streak${value > 0 ? ' on' : ''}`} title={`Sequência: ${value} ${unit}`}>
      <Flame size={14} aria-hidden="true" />
      {value} <span className="sr-only">{unit} seguidos</span>
    </span>
  )
}
