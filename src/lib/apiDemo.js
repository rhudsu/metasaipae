import { addDays, toKey, today } from './dates'
import { applyInvalidations } from './invalid'
import { fillCleanDays } from './avoid'
import { queueable } from './outbox'
import { overlayCheckins, overlayGoals, overlaySteps, pendingGoal, trackCheckin } from './pending'

export const DEMO_KEY = 'metas-demo-v15'
const KEY = DEMO_KEY
const ME = 'me'

function photo(emoji, a, b) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="800" height="520" fill="url(#g)"/><text x="400" y="320" font-size="200" text-anchor="middle">${emoji}</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function cover() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F97316"/><stop offset="1" stop-color="#7c2d12"/></linearGradient></defs><rect width="960" height="540" fill="url(#g)"/><text x="480" y="330" font-size="190" text-anchor="middle">🏋️‍♂️🏃‍♀️💧</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function rand(seed) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}

const NOTES = {
  g1: { 1: 'Treino de costas, carga nova no remada', 3: 'Perna. Sofri mas fui' },
  g5: { 0: '5 km leves antes do trabalho', 2: 'Intervalado na pista' },
  g11: { 1: 'Recusei o bolo do aniversário, orgulho' },
}

function seed() {
  const start = addDays(today(), -120).toISOString()
  const s3 = toKey(addDays(today(), -4)), e3 = toKey(addDays(today(), 5)), c3 = addDays(today(), -4).toISOString()
  const s4 = toKey(addDays(today(), -12)), e4 = toKey(addDays(today(), -6)), c4 = addDays(today(), -12).toISOString()
  const profiles = [
    { id: ME, name: 'Você', avatar_url: null, bio: 'Testando o app 💪', focus: 'Correr minha primeira meia maratona', location: 'Belo Horizonte', link: null, featured_badge: 'streak' },
    { id: 'ana', name: 'Ana Souza', avatar_url: null, bio: 'Corrida e água' },
    { id: 'beto', name: 'Beto Lima', avatar_url: null, bio: 'Foco no shape' },
    { id: 'carla', name: 'Carla Dias', avatar_url: null, bio: null },
  ]
  const g = (id, user_id, title, type, target, color, extra = {}) => ({
    id, user_id, title, type, target, color, unit: null, is_hidden: false, archived: false, created_at: start, ...extra,
  })
  const goals = [
    g('g1', ME, 'Academia', 'weekly', 4, '#39d353'),
    g('g2', ME, 'Beber água', 'liquid', 2500, '#58a6ff', { unit: 'ml' }),
    g('g3', ME, 'Leitura', 'count', 20, '#d2a8ff', { unit: 'páginas' }),
    g('g4', ME, 'Meditar', 'daily', 1, '#f778ba', { is_hidden: true }),
    g('g5', 'ana', 'Correr', 'weekly', 3, '#ffa657'),
    g('g6', 'ana', 'Beber água', 'liquid', 2000, '#58a6ff', { unit: 'ml' }),
    g('g7', 'beto', 'Flexões', 'count', 50, '#ff7b72', { unit: 'flexões' }),
    g('g8', 'beto', 'Sem refrigerante', 'avoid', 1, '#e3b341'),
    g('g9', 'carla', 'Academia', 'weekly', 5, '#39d353'),
    g('g10', 'carla', 'Diário secreto', 'daily', 1, '#d2a8ff', { is_hidden: true }),
    g('g11', 'ana', 'Sem açúcar', 'daily', 1, '#e3b341', { group_goal_id: 'gg1' }),
    g('g12', 'beto', 'Sem açúcar', 'daily', 1, '#e3b341', { group_goal_id: 'gg1' }),
    g('g13', 'carla', 'Sem açúcar', 'daily', 1, '#e3b341', { group_goal_id: 'gg1' }),
    g('g14', 'beto', 'Dormir 8h', 'weekly', 5, '#58a6ff', { group_goal_id: 'gg2' }),
    g('g15', 'ana', '10 dias de treino', 'daily', 1, '#F97316', { group_goal_id: 'gg3', require_photo: true, created_at: c3 }),
    g('g16', 'beto', '10 dias de treino', 'daily', 1, '#F97316', { group_goal_id: 'gg3', require_photo: true, created_at: c3 }),
    g('g17', 'carla', '10 dias de treino', 'daily', 1, '#F97316', { group_goal_id: 'gg3', require_photo: true, created_at: c3 }),
    g('g18', 'ana', 'Semana sem delivery', 'daily', 1, '#22C55E', { group_goal_id: 'gg4', created_at: c4 }),
    g('g19', ME, 'Semana sem delivery', 'daily', 1, '#22C55E', { group_goal_id: 'gg4', created_at: c4 }),
    g('g20', 'carla', 'Semana sem delivery', 'daily', 1, '#22C55E', { group_goal_id: 'gg4', created_at: c4 }),
    g('g21', ME, 'Sem doce', 'avoid', 1, '#ff7b72', { track_slips: true, created_at: addDays(today(), -40).toISOString() }),
    g('g30', ME, 'Estudar inglês', 'time', 30, '#ffa657', { unit: 'min' }),
    g('g31', ME, 'Correr', 'count', 10, '#F97316', { unit: 'km', project_id: 'pr1', levels: [5, 10, 15, 21] }),
    g('g32', ME, 'Treinos de corrida', 'weekly', 3, '#22C55E', { project_id: 'pr1', levels: [3, 4, 5] }),
    g('g33', ME, 'Ver um filme', 'weekly', 1, '#f778ba', { weekdays: [0, 6] }),
  ]
  const windows = { g15: [s3, e3], g16: [s3, e3], g17: [s3, e3], g18: [s4, e4], g19: [s4, e4], g20: [s4, e4] }
  const odds = { g15: 0.9, g16: 0.7, g17: 0.8, g18: 0.9, g19: 0.75, g20: 0.5, g1: 0.62, g2: 0.8, g3: 0.7, g4: 0.5, g5: 0.5, g6: 0.9, g7: 0.75, g8: 0.85, g9: 0.7, g10: 0.6, g11: 0.8, g12: 0.6, g13: 0.7, g14: 0.6, g30: 0.7, g31: 0.75, g32: 0.6, g33: 0.8 }
  const r = rand(42)
  const checkins = []
  for (const goal of goals) {
    if (goal.track_slips) continue
    for (let i = 119; i >= (goal.user_id === ME ? 1 : 0); i--) {
      const improving = 0.75 + (0.25 * (120 - i)) / 120
      if (r() > odds[goal.id] * improving) continue
      const day = toKey(addDays(today(), -i))
      const w = windows[goal.id]
      if (w && (day < w[0] || day > w[1])) continue
      if (goal.weekdays && !goal.weekdays.includes(addDays(today(), -i).getDay())) continue
      const full = goal.type === 'liquid' || goal.type === 'count' || goal.type === 'time'
      const value = full ? Math.round(goal.target * (r() < 0.8 ? 1 + r() * 0.2 : 0.4 + r() * 0.5)) : 1
      const photo_url = goal.require_photo ? photo('🏋️', goal.user_id === 'ana' ? '#ffa657' : goal.user_id === 'beto' ? '#ff7b72' : '#39d353', '#1f2937') : null
      checkins.push({ goal_id: goal.id, user_id: goal.user_id, day, value, note: NOTES[goal.id]?.[i] || null, photo_url })
    }
  }
  const inv = toKey(addDays(today(), -2))
  if (!checkins.some((c) => c.goal_id === 'g16' && c.day === inv))
    checkins.push({ goal_id: 'g16', user_id: 'beto', day: inv, value: 1, note: null, photo_url: photo('🏋️', '#ff7b72', '#1f2937') })
  for (const [i, note] of [[31, null], [12, 'Festa de aniversário, comi bolo'], [5, null]])
    checkins.push({ goal_id: 'g21', user_id: ME, day: toKey(addDays(today(), -i)), value: -1, note, photo_url: null })
  const ago = (h) => new Date(Date.now() - h * 3600000).toISOString()
  const posts = [
    { id: 'p1', user_id: 'ana', goal_id: 'g5', text: '10 km hoje! Melhor tempo do mês 🏃‍♀️', image_url: photo('🏃‍♀️', '#ffa657', '#d9480f'), created_at: ago(2) },
    { id: 'p2', user_id: 'beto', goal_id: 'g7', text: 'Bati as 50 flexões antes do café.', image_url: null, created_at: ago(7) },
    { id: 'p3', user_id: 'carla', goal_id: 'g9', text: 'Treino de perna pago 🦵', image_url: photo('🏋️', '#1f6f3f', '#39d353'), created_at: ago(20) },
    { id: 'p4', user_id: ME, goal_id: 'g3', text: 'Terminei o livro!', image_url: photo('📚', '#6e40c9', '#d2a8ff'), created_at: ago(30) },
  ]
  const outsiders = [
    { id: 'duda', name: 'Duda Ramos', avatar_url: null, bio: 'Yoga todo dia' },
    { id: 'edu', name: 'Edu Martins', avatar_url: null, bio: 'Lendo 1 livro por mês' },
    { id: 'fabi', name: 'Fabi Costa', avatar_url: null, bio: null },
  ]
  goals.push(g('g22', 'edu', 'Leitura', 'count', 15, '#d2a8ff', { unit: 'páginas' }))
  for (let i = 30; i >= 0; i--) if (i % 4) checkins.push({ goal_id: 'g22', user_id: 'edu', day: toKey(addDays(today(), -i)), value: 15 + (i % 3) * 5, note: null, photo_url: null })
  posts.push({ id: 'p5', user_id: 'edu', goal_id: 'g22', text: 'Terminei "O Hobbit" hoje 📖', image_url: photo('📖', '#6e40c9', '#1f2937'), created_at: ago(5) })
  posts.push({ id: 'p6', user_id: 'duda', goal_id: null, text: 'Ninguém aqui vê isso sem seguir de volta', image_url: null, created_at: ago(3) })
  return {
    profiles: [...profiles, ...outsiders],
    follows: [
      { follower_id: 'duda', followee_id: ME, created_at: ago(6) },
      { follower_id: ME, followee_id: 'edu', created_at: ago(200) },
      { follower_id: 'edu', followee_id: ME, created_at: ago(190) },
    ],
    goals,
    checkins,
    posts,
    groups: [{ id: 'grp1', name: 'Galera do Shape', invite_code: 'demo1234', owner_id: 'ana', allow_backfill: true, allow_yesterday: true, ranking_all_goals: true, cover_url: cover(), created_at: start }],
    members: profiles.map((p) => ({ group_id: 'grp1', user_id: p.id, joined_at: start, role: p.id === 'ana' || p.id === ME ? 'admin' : 'member' })),
    bans: [],
    invalidations: [{ goal_id: 'g16', day: toKey(addDays(today(), -2)), invalidated_by: 'ana', reason: 'A foto é do treino de ontem, não deste dia.', created_at: ago(30) }],
    comments: [
      { id: 'cm1', post_id: 'p1', user_id: 'beto', text: 'Monstra! Semana que vem eu vou junto', created_at: ago(1.5) },
      { id: 'cm2', post_id: 'p1', user_id: 'carla', text: 'Que ritmo 👏', created_at: ago(1) },
      { id: 'cm3', post_id: 'p3', user_id: 'ana', text: 'Amanhã ninguém anda kkkk', created_at: ago(18) },
    ],
    reactions: [
      { post_id: 'p1', user_id: 'beto', emoji: '🔥' },
      { post_id: 'p1', user_id: 'carla', emoji: '🔥' },
      { post_id: 'p1', user_id: 'carla', emoji: '👏' },
      { post_id: 'p2', user_id: 'ana', emoji: '💪' },
      { post_id: 'p3', user_id: 'beto', emoji: '😂' },
      { post_id: 'p4', user_id: 'ana', emoji: '❤️' },
    ],
    groupGoals: [
      { id: 'gg1', group_id: 'grp1', created_by: 'ana', title: 'Sem açúcar', type: 'daily', target: 1, unit: null, color: '#e3b341', created_at: start },
      { id: 'gg2', group_id: 'grp1', created_by: 'beto', title: 'Dormir 8h', type: 'weekly', target: 5, unit: null, color: '#58a6ff', created_at: addDays(today(), -10).toISOString() },
      { id: 'gg3', group_id: 'grp1', created_by: 'ana', title: '10 dias de treino', description: 'Qualquer treino de pelo menos 30 minutos vale: academia, corrida, bike ou funcional. Foto do treino obrigatória.', type: 'daily', target: 1, unit: null, color: '#F97316', require_photo: true, starts_on: s3, ends_on: e3, created_at: c3 },
      { id: 'gg4', group_id: 'grp1', created_by: 'carla', title: 'Semana sem delivery', type: 'daily', target: 1, unit: null, color: '#22C55E', starts_on: s4, ends_on: e4, created_at: c4 },
    ],
    declines: [],
    projects: [
      { id: 'pr1', user_id: ME, title: 'Correr uma meia maratona', description: '21 km até o fim de março, sem me machucar.', color: '#F97316', due_on: toKey(addDays(today(), 110)), is_hidden: false, done_at: null, created_at: addDays(today(), -25).toISOString() },
      { id: 'pr2', user_id: 'ana', title: 'Mudar de apartamento', description: null, color: '#58a6ff', due_on: toKey(addDays(today(), 40)), is_hidden: false, done_at: null, created_at: addDays(today(), -10).toISOString() },
    ],
    steps: [
      ...[['Comprar um tênis bom', 'done'], ['Consulta com ortopedista', 'done'], ['Montar a playlist', 'doing'], ['Fazer uma prova de 10 km', 'todo'], ['Inscrição na meia', 'todo']].map(([title, status], i) => ({ id: `st${i}`, project_id: 'pr1', title, status, position: i, done_at: status === 'done' ? addDays(today(), -20 + i * 6).toISOString() : null, created_at: start })),
      ...[['Separar o que doar', 'done'], ['Orçamento de mudança', 'doing'], ['Empacotar a cozinha', 'todo']].map(([title, status], i) => ({ id: `sa${i}`, project_id: 'pr2', title, status, position: i, done_at: status === 'done' ? ago(50) : null, created_at: start })),
    ],
    changes: [{ id: 'c1', goal_id: 'g2', user_id: ME, old_target: 2000, new_target: 2500, reason: 'Você cumpriu 88% nas últimas semanas.', created_at: addDays(today(), -30).toISOString() }],
  }
}

let db
try {
  db = JSON.parse(localStorage.getItem(KEY))
} catch {}
if (!db) {
  db = seed()
  save()
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db))
  } catch {}
}

if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return
    try {
      db = JSON.parse(e.newValue)
      window.dispatchEvent(new Event('metas-live'))
    } catch {}
  })

const offline = () => navigator.onLine === false
const pause = () => new Promise((r) => setTimeout(r, globalThis.__demoLatency ?? 60))
const netFail = () => Object.assign(new TypeError('Failed to fetch'), { network: true })
const wait = (v) => {
  if (offline()) return Promise.reject(netFail())
  const log = globalThis.__demoCalls
  const call = log && { start: performance.now() }
  log?.push(call)
  return new Promise((r) => setTimeout(() => {
    if (call) call.end = performance.now()
    r(structuredClone(v))
  }, globalThis.__demoLatency ?? 60))
}
const readLater = (rows, goals, from, scope) => {
  const readAt = Date.now()
  return wait({ rows, goals }).then((v) => withInv(overlayCheckins(v.rows, scope, readAt), v.goals, from))
}
const uid = () => Math.random().toString(36).slice(2, 10)
const prof = (id) => db.profiles.find((p) => p.id === id)
const follows = (a, b) => db.follows.some((f) => f.follower_id === a && f.followee_id === b)
const sameGroup = (u) => db.members.some((m) => m.user_id === ME && db.members.some((o) => o.group_id === m.group_id && o.user_id === u))
const canSee = (u) => u === ME || sameGroup(u) || (follows(ME, u) && follows(u, ME))
const visible = (g) => g && (g.user_id === ME || (!g.is_hidden && canSee(g.user_id)))

export function getProfile(id) {
  const p = prof(id)
  if (!p) return Promise.reject(new Error('Pessoa não encontrada'))
  return wait(canSee(id) || follows(ME, id) || follows(id, ME) ? p : { id: p.id, name: p.name, avatar_url: p.avatar_url, limited: true })
}

export async function updateProfile(id, fields) {
  if (offline()) throw netFail()
  await pause()
  Object.assign(prof(id), fields)
  save()
}

function withGroup(g) {
  const gg = g.group_goal_id && db.groupGoals.find((x) => x.id === g.group_goal_id)
  if (!gg) return { ...g, group_goals: null }
  const grp = db.groups.find((x) => x.id === gg.group_id)
  return { ...g, group_goals: { id: gg.id, group_id: gg.group_id, starts_on: gg.starts_on || null, ends_on: gg.ends_on || null, description: gg.description || null, groups: { name: grp?.name, allow_backfill: grp?.allow_backfill, allow_yesterday: grp?.allow_yesterday } } }
}

export const getGoals = (userId) =>
  wait(overlayGoals(db.goals.filter((g) => g.user_id === userId && !g.archived && visible(g)).map(withGroup), userId))

export async function getGoal(id) {
  const g = db.goals.find((x) => x.id === id)
  const row = overlayGoals(visible(g) ? [{ ...withGroup(g), profiles: { name: prof(g.user_id).name, avatar_url: prof(g.user_id).avatar_url } }] : [], null, true).find((x) => x.id === id)
  if (!row) return offline() ? Promise.reject(netFail()) : Promise.reject(new Error('Meta não encontrada.'))
  return wait(row)
}

const queuedSaveGoal = queueable('saveGoal', async (goal, isNew) => {
  if (offline()) throw netFail()
  await pause()
  const { profiles, group_goals, pending, ...fields } = goal
  const found = db.goals.find((x) => x.id === goal.id)
  if (found) Object.assign(found, isNew ? {} : fields)
  else if (isNew) db.goals.push({ archived: false, created_at: new Date().toISOString(), ...fields })
  save()
  return { ...db.goals.find((x) => x.id === goal.id) }
})

export async function saveGoal(goal) {
  const isNew = !goal.id
  const row = isNew ? { ...goal, id: uid() } : goal
  return (await queuedSaveGoal(row, isNew)) || pendingGoal(row)
}

export const saveGoalOrder = queueable('saveGoalOrder', async (ids) => {
  if (offline()) throw netFail()
  await pause()
  ids.forEach((id, position) => {
    const g = db.goals.find((x) => x.id === id)
    if (g) g.position = position
  })
  save()
})

export const deleteGoal = queueable('deleteGoal', async (id) => {
  if (offline()) throw netFail()
  await pause()
  db.goals = db.goals.filter((g) => g.id !== id)
  db.checkins = db.checkins.filter((c) => c.goal_id !== id)
  db.reminders = (db.reminders || []).filter((r) => r.goal_id !== id)
  save()
})

export function getCheckins({ userId, goalId, days = 371 }) {
  const from = toKey(addDays(today(), -days))
  const scope = (g) => (!userId || g.user_id === userId) && (!goalId || g.id === goalId)
  const rows = db.checkins.filter(
    (c) =>
      c.day >= from &&
      (!userId || c.user_id === userId) &&
      (!goalId || c.goal_id === goalId) &&
      visible(db.goals.find((g) => g.id === c.goal_id))
  )
  const goals = db.goals.filter((g) => !g.archived && visible(g) && (!userId || g.user_id === userId) && (!goalId || g.id === goalId))
  return readLater(rows, goals, from, scope)
}

const withInv = (list, goals = [], from) => applyInvalidations(fillCleanDays(goals.map(withGroup), list, from), db.invalidations.map((i) => ({ ...i, profiles: { name: prof(i.invalidated_by)?.name } })))

export async function invalidateDay(goalId, day, reason, byId) {
  if (offline()) throw netFail()
  await pause()
  db.invalidations = db.invalidations.filter((i) => !(i.goal_id === goalId && i.day === day))
  db.invalidations.push({ goal_id: goalId, day, reason, invalidated_by: byId, created_at: new Date().toISOString() })
  save()
}

export async function revalidateDay(goalId, day) {
  if (offline()) throw netFail()
  await pause()
  db.invalidations = db.invalidations.filter((i) => !(i.goal_id === goalId && i.day === day))
  save()
}

export async function isGroupAdmin(groupId) {
  const g = db.groups.find((x) => x.id === groupId)
  return g?.owner_id === ME || db.members.some((m) => m.group_id === groupId && m.user_id === ME && m.role === 'admin')
}

export function setCheckin(goal, day, value, note = null, photo_url = null, media) {
  const args = [{ id: goal.id, user_id: goal.user_id, require_photo: !!goal.require_photo }, day, value, note, photo_url, ...(media !== undefined ? [media] : [])]
  return trackCheckin(args, () => queuedSetCheckin(...args))
}

const queuedSetCheckin = queueable('setCheckin', async (goal, day, value, note = null, photo_url = null, media) => {
  if (offline()) throw netFail()
  await pause()
  if (value > 0 && goal.require_photo && !photo_url) throw new Error('Esta meta exige uma foto para contar o dia')
  const before = db.checkins.find((c) => c.goal_id === goal.id && c.day === day)
  const kept = media !== undefined ? (media?.length ? media : null) : before?.media || null
  db.checkins = db.checkins.filter((c) => c !== before)
  if (value !== 0 || note || photo_url || kept) db.checkins.push({ goal_id: goal.id, user_id: goal.user_id, day, value: value < 0 ? -1 : value, note: note || null, photo_url: photo_url || null, media: kept })
  save()
})

export function getCheckinsForGoals(goalIds, days = 120) {
  const from = toKey(addDays(today(), -days))
  return readLater(db.checkins.filter((c) => goalIds.includes(c.goal_id) && c.day >= from), db.goals.filter((g) => goalIds.includes(g.id) && !g.archived), from, (g) => goalIds.includes(g.id))
}

export const getGoalsOfUsers = (ids) => wait(db.goals.filter((g) => ids.includes(g.user_id) && !g.archived && visible(g)))

export const getGoalChanges = (goalId) =>
  wait(db.changes.filter((c) => c.goal_id === goalId).sort((a, b) => b.created_at.localeCompare(a.created_at)))

export async function evolveGoal(goal, newTarget, reason) {
  if (offline()) throw netFail()
  await pause()
  db.changes.push({ id: uid(), goal_id: goal.id, user_id: ME, old_target: goal.target, new_target: newTarget, reason, created_at: new Date().toISOString() })
  const g = db.goals.find((x) => x.id === goal.id)
  g.target = newTarget
  save()
  return wait(g)
}

const myGroupIds = () => db.members.filter((m) => m.user_id === ME).map((m) => m.group_id)

export const getMyGroups = () =>
  wait(
    db.groups
      .filter((g) => myGroupIds().includes(g.id))
      .map((g) => ({ ...g, members: db.members.filter((m) => m.group_id === g.id).length }))
  )

export async function createGroup(name, userId) {
  if (offline()) throw netFail()
  await pause()
  const g = { id: uid(), name, invite_code: uid(), owner_id: userId, allow_backfill: true, created_at: new Date().toISOString() }
  db.groups.push(g)
  db.members.push({ group_id: g.id, user_id: userId, joined_at: g.created_at, role: 'admin' })
  save()
  return wait(g)
}

export async function getGroup(id) {
  const g = db.groups.find((x) => x.id === id)
  if (!g || !myGroupIds().includes(id)) throw new Error('Grupo não encontrado')
  return wait({ ...g, members: db.members.filter((m) => m.group_id === id).map((m) => ({ ...prof(m.user_id), role: m.role })) })
}

export const uploadCanvas = async (userId, canvas) => {
  if (offline()) throw netFail()
  await pause()
  return canvas.toDataURL('image/jpeg', 0.8)
}

export async function updateGroup(id, fields) {
  if (offline()) throw netFail()
  await pause()
  Object.assign(db.groups.find((g) => g.id === id), fields)
  save()
}

export async function setMemberRole(groupId, userId, role) {
  if (offline()) throw netFail()
  await pause()
  db.members.find((m) => m.group_id === groupId && m.user_id === userId).role = role
  save()
}

export async function removeMember(groupId, userId) {
  if (offline()) throw netFail()
  await pause()
  db.members = db.members.filter((m) => !(m.group_id === groupId && m.user_id === userId))
  save()
}

export async function banMember(groupId, userId, byId) {
  if (offline()) throw netFail()
  await pause()
  db.bans.push({ group_id: groupId, user_id: userId, banned_by: byId, created_at: new Date().toISOString() })
  return removeMember(groupId, userId)
}

export function getBans(groupId) {
  return wait(db.bans.filter((b) => b.group_id === groupId).map((b) => ({ ...b, name: prof(b.user_id).name, avatar_url: null })))
}

export async function unbanMember(groupId, userId) {
  if (offline()) throw netFail()
  await pause()
  db.bans = db.bans.filter((b) => !(b.group_id === groupId && b.user_id === userId))
  save()
}

export async function leaveGroup(groupId) {
  if (offline()) throw netFail()
  await pause()
  const g = db.groups.find((x) => x.id === groupId)
  if (g?.owner_id === ME) {
    const heir = db.members
      .filter((m) => m.group_id === groupId && m.user_id !== ME)
      .sort((a, b) => (b.role === 'admin') - (a.role === 'admin') || a.joined_at.localeCompare(b.joined_at))[0]
    if (!heir) {
      db.groups = db.groups.filter((x) => x.id !== groupId)
    } else {
      g.owner_id = heir.user_id
      heir.role = 'admin'
    }
  }
  db.members = db.members.filter((m) => !(m.group_id === groupId && m.user_id === ME))
  save()
}

export async function groupPreview(code) {
  const g = db.groups.find((x) => x.invite_code === code)
  return wait(g ? { id: g.id, name: g.name, members: db.members.filter((m) => m.group_id === g.id).length } : null)
}

export async function joinGroup(code) {
  if (offline()) throw netFail()
  await pause()
  const g = db.groups.find((x) => x.invite_code === code)
  if (!g) throw new Error('Convite inválido')
  if (db.bans.some((b) => b.group_id === g.id && b.user_id === ME)) throw new Error('Você foi removido deste grupo e não pode entrar de novo')
  if (!db.members.some((m) => m.group_id === g.id && m.user_id === ME)) db.members.push({ group_id: g.id, user_id: ME, joined_at: new Date().toISOString() })
  save()
  return g.id
}

export function getFeed({ userId, limit = 30 } = {}) {
  const rows = db.posts
    .filter((p) => (!userId || p.user_id === userId) && canSee(p.user_id) && (!p.goal_id || visible(db.goals.find((g) => g.id === p.goal_id))))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit)
    .map((p) => {
      const pr = prof(p.user_id)
      const post_comments = db.comments
        .filter((c) => c.post_id === p.id)
        .map((c) => ({ ...c, profiles: { id: c.user_id, name: prof(c.user_id).name, avatar_url: null } }))
      const post_reactions = db.reactions.filter((r) => r.post_id === p.id).map((r) => ({ ...r, profiles: { id: r.user_id, name: prof(r.user_id).name, avatar_url: prof(r.user_id).avatar_url || null } }))
      return { ...p, profiles: { id: pr.id, name: pr.name, avatar_url: pr.avatar_url, prefs: pr.prefs || {} }, goals: db.goals.find((g) => g.id === p.goal_id) || null, post_comments, post_reactions }
    })
  return wait(rows)
}

export const keepPhoto = (file) => toDataUrl(file)

const demoFiles = (media, imageUrl) => (media ? { image_url: media.find((m) => m.kind === 'image')?.url || null, media: media.length ? media : null } : { image_url: imageUrl || null })

export const keepMedia = (items) =>
  Promise.all(items.map(async ({ kind, file, url }) => ({ kind, url: file ? (kind === 'video' ? URL.createObjectURL(file) : await toDataUrl(file)) : url })))

const queuedCreatePost = queueable('createPost', async ({ id, userId, goalId, text, imageUrl, media }) => {
  if (offline()) throw netFail()
  await pause()
  if (db.posts.some((p) => p.id === id)) return true
  db.posts.push({ id, user_id: userId, goal_id: goalId || null, text, ...demoFiles(media, imageUrl), created_at: new Date().toISOString() })
  save()
  return true
})

export async function createPost({ userId, goalId, text, imageUrl = null, media }) {
  const kept = media ? await keepMedia(media) : undefined
  return (await queuedCreatePost({ id: uid(), userId, goalId: goalId || null, text, imageUrl, media: kept })) !== null
}

const queuedAddComment = queueable('addComment', async (id, postId, userId, text) => {
  if (offline()) throw netFail()
  await pause()
  const post = db.posts.find((p) => p.id === postId)
  if (post && post.user_id !== userId && prof(post.user_id)?.prefs?.allow_comments === false) throw new Error('Esta pessoa desligou os comentários.')
  if (!db.comments.some((c) => c.id === id)) db.comments.push({ id, post_id: postId, user_id: userId, text, created_at: new Date().toISOString() })
  save()
})

export async function addComment(postId, userId, text) {
  const id = uid()
  await queuedAddComment(id, postId, userId, text)
  return { id, text, user_id: userId, created_at: new Date().toISOString() }
}

export const deleteComment = queueable('deleteComment', async (id) => {
  if (offline()) throw netFail()
  await pause()
  db.comments = db.comments.filter((c) => c.id !== id)
  save()
})

export const setReaction = queueable('setReaction', async (postId, userId, emoji, on) => {
  if (offline()) throw netFail()
  await pause()
  db.reactions = db.reactions.filter((r) => !(r.post_id === postId && r.user_id === userId && r.emoji === emoji))
  if (on) db.reactions.push({ post_id: postId, user_id: userId, emoji })
  save()
})

export const updatePost = queueable('updatePost', async ({ id, text, media }) => {
  if (offline()) throw netFail()
  await pause()
  db.posts = db.posts.map((p) => (p.id === id ? { ...p, text, ...demoFiles(media), edited_at: new Date().toISOString() } : p))
  save()
})

export const deletePost = queueable('deletePost', async (id) => {
  if (offline()) throw netFail()
  await pause()
  db.posts = db.posts.filter((p) => p.id !== id)
  save()
})

function toDataUrl(file, max = 900) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * scale)
      c.height = Math.round(img.height * scale)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      resolve(c.toDataURL('image/jpeg', 0.75))
    }
    img.onerror = () => reject(new Error('Arquivo de imagem inválido'))
    img.src = URL.createObjectURL(file)
  })
}

const FIELDS = ['title', 'type', 'target', 'unit', 'color', 'require_photo', 'track_slips', 'weekdays', 'levels']
const pick = (o) => Object.fromEntries(FIELDS.map((k) => [k, o[k] ?? null]))

export function getGroupGoals(groupId) {
  const groupGoals = db.groupGoals.filter((g) => g.group_id === groupId).sort((a, b) => b.created_at.localeCompare(a.created_at))
  const ids = groupGoals.map((g) => g.id)
  const goals = db.goals
    .filter((g) => ids.includes(g.group_goal_id) && !g.archived && visible(g))
    .map((g) => {
      const p = prof(g.user_id)
      return { ...g, profiles: { id: p.id, name: p.name, avatar_url: p.avatar_url } }
    })
  return wait({ groupGoals, goals })
}

export function getPendingGroupGoals(userId) {
  const mine = new Set(db.goals.filter((g) => g.user_id === userId).map((g) => g.group_goal_id))
  const declined = new Set(db.declines.filter((d) => d.user_id === userId).map((d) => d.group_goal_id))
  return wait(
    db.groupGoals
      .filter((g) => myGroupIds().includes(g.group_id) && !mine.has(g.id) && !declined.has(g.id))
      .map((g) => ({ ...g, groups: { name: db.groups.find((x) => x.id === g.group_id)?.name, allow_backfill: db.groups.find((x) => x.id === g.group_id)?.allow_backfill, allow_yesterday: db.groups.find((x) => x.id === g.group_id)?.allow_yesterday }, profiles: { name: prof(g.created_by).name } }))
  )
}

export async function createGroupGoal({ groupId, userId, goal }) {
  if (offline()) throw netFail()
  await pause()
  const gg = { ...pick(goal), id: uid(), group_id: groupId, created_by: userId, starts_on: goal.starts_on || null, ends_on: goal.ends_on || null, description: goal.description?.trim() || null, created_at: new Date().toISOString() }
  db.groupGoals.push(gg)
  const mine = await acceptGroupGoal(gg, userId)
  return wait({ ...gg, mine })
}

export async function acceptGroupGoal(groupGoal, userId) {
  if (offline()) throw netFail()
  await pause()
  const g = { ...pick(groupGoal), id: uid(), user_id: userId, group_goal_id: groupGoal.id, is_hidden: false, archived: false, created_at: new Date().toISOString() }
  db.goals.push(g)
  save()
  return wait(g)
}

export async function declineGroupGoal(groupGoalId, userId) {
  if (offline()) throw netFail()
  await pause()
  db.declines.push({ group_goal_id: groupGoalId, user_id: userId })
  save()
}

const withSteps = (p) => ({
  ...p,
  project_steps: db.steps.filter((s) => s.project_id === p.id).sort((a, b) => a.position - b.position),
  goals: overlayGoals(db.goals.filter((g) => visible(g)), null).filter((g) => g.project_id === p.id && !g.archived),
})

export const getProjects = (userId) => wait(db.projects.filter((p) => p.user_id === userId && visible(p)).map(withSteps).map(overlaySteps))

export function getProject(id) {
  const p = db.projects.find((x) => x.id === id)
  if (!visible(p)) return Promise.reject(new Error('Projeto não encontrado'))
  const o = prof(p.user_id)
  const from = toKey(addDays(today(), -14))
  const full = withSteps(p)
  full.goals = full.goals.map((g) => ({ ...g, checkins: db.checkins.filter((c) => c.goal_id === g.id && c.day >= from).map(({ day, value }) => ({ day, value })) }))
  return wait(overlaySteps({ ...full, profiles: { name: o.name, avatar_url: o.avatar_url } }))
}

export async function saveProject({ id, title, description, color, due_on, is_hidden, done_at }, steps = []) {
  if (offline()) throw netFail()
  await pause()
  const fields = { title, description: description || null, color, due_on: due_on || null, is_hidden: !!is_hidden }
  if (done_at !== undefined) fields.done_at = done_at
  if (id) {
    const p = db.projects.find((x) => x.id === id)
    Object.assign(p, fields)
    save()
    return wait(p)
  }
  const p = { ...fields, id: uid(), user_id: ME, done_at: null, created_at: new Date().toISOString() }
  db.projects.push(p)
  steps.forEach((title, i) => db.steps.push({ id: uid(), project_id: p.id, title, status: 'todo', position: Date.now() / 1000 + i, done_at: null, created_at: p.created_at }))
  save()
  return wait(p)
}

export async function deleteProject(id) {
  if (offline()) throw netFail()
  await pause()
  db.projects = db.projects.filter((p) => p.id !== id)
  db.steps = db.steps.filter((s) => s.project_id !== id)
  db.goals.forEach((g) => g.project_id === id && (g.project_id = null))
  save()
}

const queuedAddStep = queueable('addStep', async (projectId, title, position, id) => {
  if (offline()) throw netFail()
  await pause()
  if (!db.steps.some((s) => s.id === id)) db.steps.push({ id, project_id: projectId, title, status: 'todo', position, done_at: null, created_at: new Date().toISOString() })
  save()
})

export async function addStep(projectId, title, position) {
  const id = uid()
  await queuedAddStep(projectId, title, position, id)
  return { id, project_id: projectId, title, status: 'todo', position, done_at: null }
}

export const updateStep = queueable('updateStep', async (id, fields) => {
  if (offline()) throw netFail()
  await pause()
  const s = db.steps.find((x) => x.id === id)
  if (s) Object.assign(s, fields)
  save()
})

export const deleteStep = queueable('deleteStep', async (id) => {
  if (offline()) throw netFail()
  await pause()
  db.steps = db.steps.filter((s) => s.id !== id)
  save()
})

export function searchPeople(q) {
  const t = q.trim().toLowerCase()
  if (t.length < 2) return wait([])
  return wait(db.profiles.filter((p) => p.id !== ME && p.prefs?.discoverable !== false && p.name.toLowerCase().includes(t)).map(({ id, name, avatar_url }) => ({ id, name, avatar_url })))
}

export function getRelations(userId) {
  const people = {}
  for (const f of db.follows) {
    if (f.follower_id !== userId && f.followee_id !== userId) continue
    const mine = f.follower_id === userId
    const id = mine ? f.followee_id : f.follower_id
    const p = prof(id)
    people[id] ||= { id, name: p?.name || 'Alguém', avatar_url: p?.avatar_url || null, iFollow: false, followsMe: false, since: f.created_at }
    if (mine) people[id].iFollow = true
    else people[id].followsMe = true
  }
  return wait(people)
}

export async function follow(userId, otherId) {
  if (offline()) throw netFail()
  await pause()
  if (!follows(userId, otherId)) db.follows.push({ follower_id: userId, followee_id: otherId, created_at: new Date().toISOString() })
  save()
}

export async function unfollow(userId, otherId) {
  if (offline()) throw netFail()
  await pause()
  db.follows = db.follows.filter((f) => !(f.follower_id === userId && f.followee_id === otherId))
  save()
}

export const getFollowCounts = (u) =>
  wait({ followers: db.follows.filter((f) => f.followee_id === u).length, following: db.follows.filter((f) => f.follower_id === u).length })

export const getReminder = (goalId) => wait((db.reminders || []).find((r) => r.goal_id === goalId) || null)

export const saveReminder = queueable('saveReminder', async (rem) => {
  if (offline()) throw netFail()
  await pause()
  db.reminders = [...(db.reminders || []).filter((r) => r.goal_id !== rem.goal_id), { every_min: 60, ...rem, last_sent_at: null }]
  save()
})

export const deleteReminder = queueable('deleteReminder', async (goalId) => {
  if (offline()) throw netFail()
  await pause()
  db.reminders = (db.reminders || []).filter((r) => r.goal_id !== goalId)
  save()
})

export const getTaggable = (userId) =>
  wait(db.profiles.filter((p) => p.id !== userId && (canSee(p.id) || follows(userId, p.id) || follows(p.id, userId))).map(({ id, name, avatar_url }) => ({ id, name, avatar_url })))

export async function confirmWatch(code) {
  if (offline()) throw netFail()
  await pause()
  if (!/^\d{6}$/.test(String(code).replace(/\D/g, ''))) throw new Error('Código inválido ou expirado. Gere outro no relógio.')
  db.watches = [...(db.watches || []), { id: `w${Date.now()}`, device_name: 'Amazfit Bip 6', created_at: new Date().toISOString(), last_used_at: null }]
  save()
  return { device_name: 'Amazfit Bip 6' }
}

export const getWatches = () => wait(db.watches || [])

export async function disconnectWatch(id) {
  if (offline()) throw netFail()
  await pause()
  db.watches = (db.watches || []).filter((w) => w.id !== id)
  save()
}
