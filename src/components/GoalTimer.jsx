import { Play, RotateCcw, Square, X } from 'lucide-react'
import { discardTimer, formatClock, startTimer, stopTimer } from '../lib/timers'
import { useNow, useTimers } from '../lib/useTimers'
import { notify } from '../lib/notice'
import { shortDate } from '../lib/dates'
import { useConfirm } from './Confirm'

export default function GoalTimer({ goal, day, value, onAdd, onReset, disabled }) {
  const timer = useTimers()[goal.id]
  const now = useNow(!!timer)
  const confirm = useConfirm()

  function stop() {
    const r = stopTimer(goal.id)
    if (!r) return
    if (r.minutes < 1) return notify('Menos de 1 minuto: não foi somado.', 'info')
    onAdd(r.day, r.minutes)
  }

  async function discard() {
    if (await confirm({ title: 'Descartar o cronômetro?', message: 'Esse tempo não vai contar.', confirmLabel: 'Descartar', danger: true })) discardTimer(goal.id)
  }

  if (timer)
    return (
      <div className="timer running" style={{ '--goal': goal.color }}>
        <span className="timer-clock" role="timer" aria-live="off">{formatClock(now - timer.start)}</span>
        {timer.day !== day && <small className="muted">conta para {shortDate(timer.day)}</small>}
        <button type="button" className="timer-btn stop" onClick={stop} disabled={disabled}>
          <Square size={16} aria-hidden="true" fill="currentColor" /> Parar
        </button>
        <button type="button" className="icon-btn" aria-label="Descartar cronômetro" onClick={discard}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>
    )

  return (
    <div className="timer" style={{ '--goal': goal.color }}>
      <button type="button" className="timer-btn start" onClick={() => startTimer(goal, day)} disabled={disabled}>
        <Play size={16} aria-hidden="true" fill="currentColor" /> Iniciar cronômetro
      </button>
      {value > 0 && (
        <button type="button" className="chip ghost icon" disabled={disabled} onClick={onReset} aria-label="Zerar o dia" title="Zerar o dia">
          <RotateCcw size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
