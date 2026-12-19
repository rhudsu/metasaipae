import { firstImage } from './media'
import { pendingOps } from './outbox'

const sending = []

export async function trackCheckin(args, send) {
  const w = { args, done: 0 }
  sending.push(w)
  const drop = () => sending.splice(sending.indexOf(w), 1)
  try {
    const r = await send()
    w.done = Date.now()
    setTimeout(drop, 15000)
    return r
  } catch (e) {
    drop()
    throw e
  }
}

export function overlayCheckins(rows, inScope, readAt = Date.now()) {
  const recent = sending.filter((w) => !w.done || w.done >= readAt)
  const ops = [...recent, ...pendingOps('setCheckin')].filter((op) => inScope(op.args[0]))
  if (!ops.length) return rows
  let out = rows
  for (const { args } of ops) {
    const [goal, day, value, note, photo_url, media] = args
    const before = out.find((r) => r.goal_id === goal.id && r.day === day)
    const kept = args.length > 5 ? (media?.length ? media : null) : before?.media || null
    out = out.filter((r) => r !== before)
    if (value !== 0 || note || photo_url || kept)
      out.push({ goal_id: goal.id, user_id: goal.user_id, day, value: value < 0 ? -1 : value, note: note || null, photo_url: photo_url || null, media: kept })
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

const sameReaction = (r, userId, emoji) => r.user_id === userId && r.emoji === emoji

export function overlayFeed(posts, me) {
  const ops = pendingOps().filter((op) => ['createPost', 'updatePost', 'deletePost', 'addComment', 'deleteComment', 'setReaction'].includes(op.name))
  if (!ops.length || !posts) return posts
  let out = posts
  const mapPost = (id, fn) => (out = out.map((p) => (p.id === id ? fn(p) : p)))
  for (const { name, args, at } of ops) {
    const when = new Date(at).toISOString()
    if (name === 'createPost') {
      const a = args[0]
      if (!out.some((p) => p.id === a.id))
        out = [{ id: a.id, user_id: a.userId, goal_id: a.goalId, text: a.text, image_url: a.media ? firstImage(a.media) : a.imageUrl, media: a.media || null, created_at: when, profiles: me, goals: null, post_comments: [], post_reactions: [], pending: true }, ...out]
    }
    if (name === 'updatePost') {
      const a = args[0]
      mapPost(a.id, (p) => ({ ...p, text: a.text, image_url: a.media ? firstImage(a.media) : a.imageUrl, media: a.media || null, edited_at: when }))
    }
    if (name === 'deletePost') out = out.filter((p) => p.id !== args[0])
    if (name === 'addComment') {
      const [id, postId, userId, text] = args
      mapPost(postId, (p) => (p.post_comments?.some((c) => c.id === id) ? p : { ...p, post_comments: [...(p.post_comments || []), { id, text, user_id: userId, created_at: when, profiles: me, pending: true }] }))
    }
    if (name === 'deleteComment') out = out.map((p) => ({ ...p, post_comments: (p.post_comments || []).filter((c) => c.id !== args[0]) }))
    if (name === 'setReaction') {
      const [postId, userId, emoji, on] = args
      mapPost(postId, (p) => {
        const rest = (p.post_reactions || []).filter((r) => !sameReaction(r, userId, emoji))
        return { ...p, post_reactions: on ? [...rest, { user_id: userId, emoji }] : rest }
      })
    }
  }
  return out
}

export function pendingGoal(goal, at = Date.now()) {
  const { profiles, ...fields } = goal
  return { archived: false, created_at: new Date(at).toISOString(), group_goals: null, ...fields, pending: true }
}

export function overlayGoals(rows, userId, keepArchived = false) {
  const ops = pendingOps().filter((op) => op.name === 'saveGoal' || op.name === 'deleteGoal')
  if (!ops.length || !rows) return rows
  let out = rows
  for (const { name, args, at } of ops) {
    if (name === 'deleteGoal') {
      out = out.filter((g) => g.id !== args[0])
      continue
    }
    const [goal, isNew] = args
    const { profiles, group_goals, ...fields } = goal
    if (out.some((g) => g.id === goal.id)) out = out.map((g) => (g.id === goal.id ? { ...g, ...fields } : g))
    else if (isNew && (!userId || goal.user_id === userId)) out = [...out, pendingGoal(goal, at)]
  }
  return keepArchived ? out : out.filter((g) => !g.archived)
}
