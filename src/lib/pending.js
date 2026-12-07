import { pendingOps } from './outbox'

export function overlayCheckins(rows, inScope) {
  const ops = pendingOps('setCheckin').filter((op) => inScope(op.args[0]))
  if (!ops.length) return rows
  let out = rows
  for (const { args } of ops) {
    const [goal, day, value, note, photo_url] = args
    out = out.filter((r) => !(r.goal_id === goal.id && r.day === day))
    if (value !== 0 || note || photo_url)
      out.push({ goal_id: goal.id, user_id: goal.user_id, day, value: value < 0 ? -1 : value, note: note || null, photo_url: photo_url || null })
  }
  return out
}

export function overlaySteps(project) {
  const ops = pendingOps().filter((op) => ['addStep', 'updateStep', 'deleteStep'].includes(op.name))
  if (!ops.length) return project
  let steps = project.project_steps || []
  for (const { name, args } of ops) {
    if (name === 'addStep' && args[0] === project.id && !steps.some((s) => s.id === args[3]))
      steps = [...steps, { id: args[3], project_id: args[0], title: args[1], status: 'todo', position: args[2], done_at: null }]
    if (name === 'updateStep') steps = steps.map((s) => (s.id === args[0] ? { ...s, ...args[1] } : s))
    if (name === 'deleteStep') steps = steps.filter((s) => s.id !== args[0])
  }
  return { ...project, project_steps: steps.sort((a, b) => a.position - b.position) }
}
