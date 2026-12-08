const KEY = 'metas-timers'
const listeners = new Set()

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}')
  } catch {
    return {}
  }
}

function write(all) {
  localStorage.setItem(KEY, JSON.stringify(all))
  listeners.forEach((fn) => fn(all))
}

export const runningTimers = () => read()
export const timerOf = (goalId) => read()[goalId] || null

export function startTimer(goal, day) {
  write({ ...read(), [goal.id]: { start: Date.now(), day, title: goal.title, color: goal.color } })
}

export function stopTimer(goalId) {
  const all = read()
  const t = all[goalId]
  if (!t) return null
  delete all[goalId]
  write(all)
  return { day: t.day, ms: Date.now() - t.start, minutes: Math.round((Date.now() - t.start) / 60000) }
}

export function discardTimer(goalId) {
  const all = read()
  delete all[goalId]
  write(all)
}

export function onTimers(fn) {
  listeners.add(fn)
  const storage = (e) => e.key === KEY && fn(read())
  window.addEventListener('storage', storage)
  return () => {
    listeners.delete(fn)
    window.removeEventListener('storage', storage)
  }
}

export function formatClock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0')
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}
