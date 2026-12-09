import { daysBetween, fromKey, today } from './dates'
import { levelInfo } from './levels'

export function progress(p) {
  const steps = p.project_steps || []
  const done = steps.filter((s) => s.status === 'done').length
  const goals = (p.goals || []).filter((g) => !g.archived)
  const parts = goals.map(levelInfo).filter(Boolean).map((l) => l.fraction)
  if (steps.length) parts.push(done / steps.length)
  const pct = parts.length ? Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100) : 0
  return { done, total: steps.length, goals: goals.length, pct }
}

export function nextStep(p) {
  const steps = p.project_steps || []
  return steps.find((s) => s.status === 'doing') || steps.find((s) => s.status === 'todo') || null
}

export function dueLabel(p) {
  if (p.done_at || !p.due_on) return null
  const n = daysBetween(today(), fromKey(p.due_on))
  if (n > 1) return { text: `faltam ${n} dias`, late: false }
  if (n === 1) return { text: 'vence amanhã', late: false }
  if (n === 0) return { text: 'vence hoje', late: true }
  return { text: `atrasado ${-n} ${n === -1 ? 'dia' : 'dias'}`, late: true }
}
