// Executa na pulseira a ação escolhida (fila local). O celular envia depois, no sync.
import { mark, pauseTimer, startTimer, stopTimer, timerOf } from './store.js'

const MARKED = 'Marcado · enviando…'

export function apply(goal, op) {
  if (op.type === 'photo') return { note: 'Essa meta pede foto: marque pelo celular' }
  if (op.type === 'pause') {
    pauseTimer(goal.id)
    return { note: 'Pausado', buzz: true }
  }
  if (op.type === 'resume') {
    startTimer(goal.id)
    return { note: '', buzz: true }
  }
  if (op.type === 'timer') {
    if (!timerOf(goal.id)) {
      startTimer(goal.id)
      return { note: '', buzz: true }
    }
    const minutes = Math.round(stopTimer(goal.id) / 60000)
    if (minutes < 1) return { note: 'Menos de 1 minuto: não somou', buzz: true }
    mark(goal.id, minutes, true)
    return { note: `+${minutes} min · enviando…`, buzz: true, sync: true }
  }
  if (op.type === 'add' || op.type === 'set') {
    mark(goal.id, op.value, op.type === 'add')
    return { note: MARKED, buzz: true, sync: true }
  }
  return {}
}
