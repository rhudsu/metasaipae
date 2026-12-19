import { useRef, useState } from 'react'
import { Ban, Check, RotateCcw, Undo2 } from 'lucide-react'
import { typeOf, quickAddsOf } from '../lib/goalTypes'
import { isSlipMode } from '../lib/avoid'
import { useConfirm } from './Confirm'
import GoalTimer from './GoalTimer'

export default function CheckinControl({ goal, value = 0, onChange: save, onAddTo: saveTo, day, disabled }) {
  const type = typeOf(goal)
  const [custom, setCustom] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const confirm = useConfirm()

  const once = (fn) => async (...args) => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try {
      await fn(...args)
    } catch {
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const onChange = once(save)
  const onAddTo = saveTo && once(saveTo)
  const wait = busy ? { 'aria-busy': true } : {}

  if (isSlipMode(goal)) {
    const slipped = value != null && value < 1
    if (slipped)
      return (
        <button className="check-btn slipped" aria-pressed="true" aria-label={`${goal.title}: furou. Toque para desfazer`} disabled={disabled} {...wait} onClick={() => onChange(1)}>
          <Undo2 size={18} aria-hidden="true" /> Furou
        </button>
      )
    return (
      <button
        className="check-btn slip"
        aria-label={`Marcar que furou ${goal.title}`}
        disabled={disabled}
        {...wait}
        onClick={async () => !lock.current && (await confirm({ title: 'Marcar que furou?', message: 'O dia deixa de contar e a sequência volta a zero. Dá para desfazer depois.', confirmLabel: 'Furei', danger: true })) && onChange(-1)}
      >
        <Ban size={18} aria-hidden="true" /> Furei
      </button>
    )
  }

  if (type.input === 'toggle') {
    const done = value >= 1
    return (
      <button
        className={`check-btn${done ? ' done' : ''}`}
        style={done ? { background: goal.color, borderColor: goal.color } : { borderColor: goal.color }}
        aria-pressed={done}
        aria-label={done ? `${goal.title}: ${type.words?.[0] || 'feito'}. Toque para desmarcar` : `Marcar ${goal.title} como ${type.words?.[0] || 'feito'}`}
        disabled={disabled}
        {...wait}
        onClick={() => onChange(done ? 0 : 1)}
      >
        <Check size={18} aria-hidden="true" strokeWidth={done ? 3 : 2} />
        {done ? (type.seg?.[0] || 'Feito') : 'Marcar'}
      </button>
    )
  }

  if (type.timer) return <GoalTimer goal={goal} day={day} value={value} disabled={disabled} onAdd={(d, m) => (onAddTo ? onAddTo(d, m) : onChange(value + m))} onReset={() => onChange(0)} />

  const unit = goal.unit || type.defaultUnit
  return (
    <div className="amount">
      <div className="quick">
        {quickAddsOf(goal).map((q) => (
          <button key={q} className="chip" disabled={disabled} {...wait} onClick={() => onChange(value + q)} aria-label={`Adicionar ${q} ${unit}`}>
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
            placeholder="Outro"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
          />
        </form>
        {value > 0 && (
          <button className="chip ghost icon" disabled={disabled} {...wait} onClick={() => onChange(0)} aria-label="Zerar o dia" title="Zerar o dia">
            <RotateCcw size={18} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  )
}
