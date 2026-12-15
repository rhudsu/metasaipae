// Executa no relógio a ação escolhida (fila local). O celular envia depois, no sync.
import { mark, startTimer, stopTimer, timerStart } from './store'

const MARKED = 'Marcado · enviando…'

export function apply(goal, op) {
  if (op.type === 'photo') return { note: 'Essa meta pede foto: marque pelo celular' }
  if (op.type === 'timer') {
    if (!timerStart(goal.id)) {
      startTimer(goal.id)
      return { note: 'Cronômetro rodando', buzz: true }
    }
    const minutes = Math.round(stopTimer(goal.id) / 60000)
    if (minutes < 1) return { note: 'Menos de 1 minuto: não somou' }
    mark(goal.id, minutes, true)
    return { note: MARKED, buzz: true, sync: true }
  }
  if (op.type === 'add' || op.type === 'set') {
    mark(goal.id, op.value, op.type === 'add')
    return { note: MARKED, buzz: true, sync: true }
  }
  return {}
}
