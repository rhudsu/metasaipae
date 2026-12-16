// Regras do descanso, sem nada do relógio: dá para testar no Node.
export const PRESETS = [30, 45, 60, 75, 90, 105, 120, 150, 180, 240, 300]
export const ADDS = [15, 30]
export const MIN = 15
export const MAX = 600

export const fresh = () => ({ mode: 'idle', base: 90, add: 0, set: 1, end: 0, total: 0, doneAt: 0 })

export function restore(raw) {
  const s = { ...fresh(), ...(raw && typeof raw === 'object' ? raw : {}) }
  s.base = clamp(Number(s.base) || 90, MIN, MAX)
  s.add = ADDS[s.add] ? s.add : 0
  s.set = Math.max(1, Math.floor(Number(s.set) || 1))
  if (!['idle', 'run', 'done'].includes(s.mode)) s.mode = 'idle'
  return s
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

export function fmt(sec) {
  const s = Math.max(0, Math.round(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export const nearest = (v) => PRESETS.reduce((bi, p, i) => (Math.abs(p - v) < Math.abs(PRESETS[bi] - v) ? i : bi), 0)

export const left = (s, now) => (s.end - now) / 1000

export function start(s, now) {
  return { ...s, mode: 'run', total: s.base, end: now + s.base * 1000, doneAt: 0 }
}

export function stop(s) {
  return { ...s, mode: 'idle', end: 0, total: 0, doneAt: 0 }
}

export function addTime(s, now) {
  const end = s.end + ADDS[s.add] * 1000
  return { ...s, end, total: Math.max(s.total, (end - now) / 1000) }
}

export const nudge = (s, d) => ({ ...s, base: clamp(s.base + d, MIN, MAX) })

// Chegou no zero: a série conta e o próximo descanso fica pronto. Só acontece uma vez por descanso.
export function tick(s, now) {
  if (s.mode !== 'run' || now < s.end) return { s, finished: false }
  return { s: { ...s, mode: 'done', doneAt: s.end, set: s.set + 1 }, finished: true }
}

// O que o cartão mostra agora.
export function view(s, now) {
  if (s.mode === 'run') {
    const rem = left(s, now)
    return { clock: fmt(Math.ceil(rem)), ratio: clamp(rem / s.total, 0, 1), last: rem <= 3.5, over: 0 }
  }
  if (s.mode === 'done') {
    const over = (now - s.doneAt) / 1000
    return { clock: over >= 1 ? `+${fmt(over)}` : '0:00', ratio: 0, last: false, over }
  }
  return { clock: fmt(s.base), ratio: 1, last: false, over: 0 }
}

// Hora (h:mm) em que o descanso acaba, a partir da hora atual do relógio.
export function backAt(h, m, sec, rem) {
  const total = h * 60 + m + Math.floor((sec + Math.max(0, rem)) / 60)
  return `${Math.floor(total / 60) % 24}:${String(total % 60).padStart(2, '0')}`
}
