// Regras das metas no relógio. Espelham src/lib/goalTypes.js do app web, só com o que a tela do relógio usa.
// Sem imports do Zepp OS para poder testar no Node (npm test).

export const UNIT_ADDS = {
  vezes: [1, 5, 10],
  ml: [200, 300, 500],
  copos: [1, 2, 3],
  'páginas': [5, 10, 20],
  minutos: [5, 15, 30],
  km: [1, 2, 5],
  passos: [1000, 2000, 5000],
  'repetições': [5, 10, 20]
}

const DEFAULT_UNIT = { liquid: 'ml', count: 'vezes', time: 'min' }
const TIME_ADDS = [5, 15, 30]

const pad = (n) => String(n).padStart(2, '0')

// time: objeto Time de @zos/sensor (getMonth é 1-12, getDay é 1 = segunda ... 7 = domingo).
export function dayKey(time) {
  return `${time.getFullYear()}-${pad(time.getMonth())}-${pad(time.getDate())}`
}

// 0 = domingo ... 6 = sábado, igual ao campo weekdays do banco.
export function weekdayOf(time) {
  return time.getDay() % 7
}

export function kindOf(goal) {
  if (goal.type === 'avoid') return goal.track_slips ? 'slip' : 'toggle'
  if (goal.type === 'time') return 'time'
  if (goal.type === 'count' || goal.type === 'liquid') return 'amount'
  return 'toggle'
}

export function unitOf(goal) {
  return goal.unit || DEFAULT_UNIT[goal.type] || ''
}

export function quickAdds(goal) {
  const kind = kindOf(goal)
  if (kind === 'time') return TIME_ADDS
  if (kind !== 'amount') return []
  return UNIT_ADDS[unitOf(goal)] || (goal.type === 'liquid' ? UNIT_ADDS.ml : UNIT_ADDS.vezes)
}

export function scheduledToday(goal, weekday) {
  const w = goal.weekdays
  if (!Array.isArray(w) || w.length === 0 || w.length >= 7 || goal.type === 'avoid') return true
  return w.map(Number).includes(weekday)
}

const num = (v) => (v == null ? 0 : Number(v) || 0)

export function isDone(goal) {
  const v = goal.value
  const kind = kindOf(goal)
  if (kind === 'slip') return !(v != null && Number(v) < 0)
  if (kind === 'toggle') return num(v) >= 1
  return num(v) >= Number(goal.target || 1)
}

export function ratio(goal) {
  const kind = kindOf(goal)
  if (kind === 'toggle' || kind === 'slip') return isDone(goal) ? 1 : 0
  return Math.max(0, Math.min(1, num(goal.value) / Number(goal.target || 1)))
}

export function formatNumber(n) {
  const r = Math.round(num(n) * 10) / 10
  const [i, d] = String(Math.abs(r)).split('.')
  const int = i.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return (r < 0 ? '-' : '') + int + (d ? `,${d}` : '')
}

export function formatMinutes(min) {
  const m = Math.round(num(min))
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  return m % 60 ? `${h}h${pad(m % 60)}` : `${h}h`
}

// Linha de baixo de cada meta na lista: o que falta ou o que já foi feito hoje.
export function statusText(goal) {
  const kind = kindOf(goal)
  if (kind === 'slip') return isDone(goal) ? 'Limpo hoje' : 'Furou hoje'
  if (goal.type === 'avoid') return isDone(goal) ? 'Limpo hoje' : 'Marque se ficou limpo'
  if (goal.type === 'weekly') {
    const week = Number(goal.week_done || 0)
    return `${week}/${goal.target} na semana${isDone(goal) ? ' · feito hoje' : ''}`
  }
  if (kind === 'toggle') return isDone(goal) ? 'Feito hoje' : 'Ainda não'
  if (kind === 'time') return `${formatMinutes(goal.value)} de ${formatMinutes(goal.target)}`
  return `${formatNumber(goal.value)} de ${formatNumber(goal.target)} ${unitOf(goal)}`
}

// Aplica no cache local o que a pessoa tocou, antes de o celular confirmar.
export function applyOp(goal, op) {
  if (op.add) return { ...goal, value: Math.max(0, num(goal.value) + Number(op.value)) }
  return { ...goal, value: Number(op.value) < 0 ? -1 : Number(op.value) }
}

// Lista do dia: primeiro o que vale hoje, depois os dias de folga.
export function todayList(goals, weekday) {
  const on = []
  const off = []
  for (const g of goals || []) (scheduledToday(g, weekday) ? on : off).push(g)
  return { on, off }
}

export function hexColor(color, fallback = 0x39d353) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(color || ''))
  return m ? parseInt(m[1], 16) : fallback
}

export function formatCode(code) {
  const c = String(code || '')
  return c.length === 6 ? `${c.slice(0, 3)} ${c.slice(3)}` : c
}
