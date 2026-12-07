import { useState } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import { typeOf } from '../lib/goalTypes'

export default function CheckinControl({ goal, value = 0, onChange, disabled }) {
  const type = typeOf(goal)
  const [custom, setCustom] = useState('')

  if (type.input === 'toggle') {
    const done = value >= 1
    return (
      <button
        className={`check-btn${done ? ' done' : ''}`}
        style={done ? { background: goal.color, borderColor: goal.color } : { borderColor: goal.color }}
        aria-pressed={done}
        aria-label={done ? `${goal.title}: feito. Toque para desmarcar` : `Marcar ${goal.title} como feito`}
        disabled={disabled}
        onClick={() => onChange(done ? 0 : 1)}
      >
        <Check size={18} aria-hidden="true" strokeWidth={done ? 3 : 2} />
        {done ? 'Feito' : 'Marcar'}
      </button>
    )
  }

  const unit = goal.unit || type.defaultUnit
  return (
    <div className="amount">
      <div className="quick">
        {type.quickAdds.map((q) => (
          <button key={q} className="chip" disabled={disabled} onClick={() => onChange(value + q)} aria-label={`Adicionar ${q} ${unit}`}>
            +{q}
          </button>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const n = Number(custom)
            if (n) onChange(Math.max(0, value + n))
            setCustom('')
          }}
        >
          <input
            className="chip-input"
            aria-label={`Outra quantidade em ${unit} (use negativo para tirar)`}
            type="number"
            inputMode="numeric"
            placeholder={`± ${unit}`}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
          />
        </form>
        {value > 0 && (
          <button className="chip ghost icon" disabled={disabled} onClick={() => onChange(0)} aria-label="Zerar o dia" title="Zerar o dia">
            <RotateCcw size={18} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  )
}
