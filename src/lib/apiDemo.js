import { addDays, toKey, today } from './dates'

export const DEMO_KEY = 'metas-demo-v2'
const KEY = DEMO_KEY
const ME = 'me'

function photo(emoji, a, b) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="800" height="520" fill="url(#g)"/><text x="400" y="320" font-size="200" text-anchor="middle">${emoji}</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function rand(seed) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}

function seed() {
  const start = addDays(today(), -120).toISOString()
  const profiles = [
    { id: ME, name: 'Você', avatar_url: null, bio: 'Testando o app 💪' },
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
    g('g8', 'beto', 'Sem refrigerante', 'daily', 1, '#e3b341'),
    g('g9', 'carla', 'Academia', 'weekly', 5, '#39d353'),
    g('g10', 'carla', 'Diário secreto', 'daily', 1, '#d2a8ff', { is_hidden: true }),
    g('g11', 'ana', 'Sem açúcar', 'daily', 1, '#e3b341', { group_goal_id: 'gg1' }),
    g('g12', 'beto', 'Sem açúcar', 'daily', 1, '#e3b341', { group_goal_id: 'gg1' }),
    g('g13', 'carla', 'Sem açúcar', 'daily', 1, '#e3b341', { group_goal_id: 'gg1' }),
    g('g14', 'beto', 'Dormir 8h', 'weekly', 5, '#58a6ff', { group_goal_id: 'gg2' }),
  ]
  const odds = { g1: 0.62, g2: 0.8, g3: 0.7, g4: 0.5, g5: 0.5, g6: 0.9, g7: 0.75, g8: 0.85, g9: 0.7, g10: 0.6, g11: 0.8, g12: 0.6, g13: 0.7, g14: 0.6 }
  const r = rand(42)
  const checkins = []
  for (const goal of goals) {
    for (let i = 119; i >= (goal.user_id === ME ? 1 : 0); i--) {
      const improving = 0.75 + (0.25 * (120 - i)) / 120
      if (r() > odds[goal.id] * improving) continue
      const full = goal.type === 'liquid' || goal.type === 'count'
      const value = full ? Math.round(goal.target * (r() < 0.8 ? 1 + r() * 0.2 : 0.4 + r() * 0.5)) : 1
      checkins.push({ goal_id: goal.id, user_id: goal.user_id, day: toKey(addDays(today(), -i)), value })
    }
  }
  const ago = (h) => new Date(Date.now() - h * 3600000).toISOString()
  const posts = [
    { id: 'p1', user_id: 'ana', goal_id: 'g5', text: '10 km hoje! Melhor tempo do mês 🏃‍♀️', image_url: photo('🏃‍♀️', '#ffa657', '#d9480f'), created_at: ago(2) },
    { id: 'p2', user_id: 'beto', goal_id: 'g7', text: 'Bati as 50 flexões antes do café.', image_url: null, created_at: ago(7) },
    { id: 'p3', user_id: 'carla', goal_id: 'g9', text: 'Treino de perna pago 🦵', image_url: photo('🏋️', '#1f6f3f', '#39d353'), created_at: ago(20) },
    { id: 'p4', user_id: ME, goal_id: 'g3', text: 'Terminei o livro!', image_url: photo('📚', '#6e40c9', '#d2a8ff'), created_at: ago(30) },
  ]
  return {
    profiles,
    goals,
    checkins,
    posts,
    groups: [{ id: 'grp1', name: 'Galera do Shape', invite_code: 'demo1234', owner_id: 'ana', created_at: start }],
    members: profiles.map((p) => ({ group_id: 'grp1', user_id: p.id, joined_at: start })),
    groupGoals: [
      { id: 'gg1', group_id: 'grp1', created_by: 'ana', title: 'Sem açúcar', type: 'daily', target: 1, unit: null, color: '#e3b341', created_at: start },
      { id: 'gg2', group_id: 'grp1', created_by: 'beto', title: 'Dormir 8h', type: 'weekly', target: 5, unit: null, color: '#58a6ff', created_at: addDays(today(), -10).toISOString() },
    ],
    declines: [],
    changes: [{ id: 'c1', goal_id: 'g2', user_id: ME, old_target: 2000, new_target: 2500, reason: 'Você cumpriu 88% nas últimas semanas.', created_at: addDays(today(), -30).toISOString() }],
  }
}

let db
try {
  db = JSON.parse(localStorage.getItem(KEY))
} catch {}
if (!db) db = seed()

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db))
  } catch {}
}

const wait = (v) => new Promise((r) => setTimeout(() => r(structuredClone(v)), 60))
const uid = () => Math.random().toString(36).slice(2, 10)
const prof = (id) => db.profiles.find((p) => p.id === id)
const visible = (g) => g && (g.user_id === ME || !g.is_hidden)

export const getProfile = (id) => wait(prof(id))

export async function updateProfile(id, fields) {
  Object.assign(prof(id), fields)
  save()
}

function withGroup(g) {
  const gg = g.group_goal_id && db.groupGoals.find((x) => x.id === g.group_goal_id)
  if (!gg) return { ...g, group_goals: null }
  const grp = db.groups.find((x) => x.id === gg.group_id)
  return { ...g, group_goals: { id: gg.id, group_id: gg.group_id, groups: { name: grp?.name } } }
}

export const getGoals = (userId) =>
  wait(db.goals.filter((g) => g.user_id === userId && !g.archived && visible(g)).map(withGroup))

export async function getGoal(id) {
  const g = db.goals.find((x) => x.id === id)
  if (!visible(g)) throw new Error('Meta não encontrada')
  const p = prof(g.user_id)
  return wait({ ...withGroup(g), profiles: { name: p.name, avatar_url: p.avatar_url } })
}

export async function saveGoal(goal) {
  if (goal.id) {
    const g = db.goals.find((x) => x.id === goal.id)
    const { profiles, group_goals, ...fields } = goal
    Object.assign(g, fields)
    save()
    return wait(g)
  }
  const g = { archived: false, ...goal, id: uid(), created_at: new Date().toISOString() }
  db.goals.push(g)
  save()
  return wait(g)
}

export async function deleteGoal(id) {
  db.goals = db.goals.filter((g) => g.id !== id)
  db.checkins = db.checkins.filter((c) => c.goal_id !== id)
  save()
}

export function getCheckins({ userId, goalId, days = 371 }) {
  const from = toKey(addDays(today(), -days))
  return wait(
    db.checkins.filter(
      (c) =>
        c.day >= from &&
        (!userId || c.user_id === userId) &&
        (!goalId || c.goal_id === goalId) &&
        visible(db.goals.find((g) => g.id === c.goal_id))
    )
  )
}

export async function setCheckin(goal, day, value) {
  db.checkins = db.checkins.filter((c) => !(c.goal_id === goal.id && c.day === day))
  if (value > 0) db.checkins.push({ goal_id: goal.id, user_id: goal.user_id, day, value })
  save()
}

export function getCheckinsForGoals(goalIds, days = 120) {
  const from = toKey(addDays(today(), -days))
  return wait(db.checkins.filter((c) => goalIds.includes(c.goal_id) && c.day >= from))
}

export const getGoalsOfUsers = (ids) => wait(db.goals.filter((g) => ids.includes(g.user_id) && !g.archived && visible(g)))

export const getGoalChanges = (goalId) =>
  wait(db.changes.filter((c) => c.goal_id === goalId).sort((a, b) => b.created_at.localeCompare(a.created_at)))

export async function evolveGoal(goal, newTarget, reason) {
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
  const g = { id: uid(), name, invite_code: uid(), owner_id: userId, created_at: new Date().toISOString() }
  db.groups.push(g)
  db.members.push({ group_id: g.id, user_id: userId, joined_at: g.created_at })
  save()
  return wait(g)
}

export async function getGroup(id) {
  const g = db.groups.find((x) => x.id === id)
  if (!g || !myGroupIds().includes(id)) throw new Error('Grupo não encontrado')
  return wait({ ...g, members: db.members.filter((m) => m.group_id === id).map((m) => prof(m.user_id)) })
}

export async function leaveGroup(groupId, userId) {
  db.members = db.members.filter((m) => !(m.group_id === groupId && m.user_id === userId))
  save()
}

export async function groupPreview(code) {
  const g = db.groups.find((x) => x.invite_code === code)
  return wait(g ? { id: g.id, name: g.name, members: db.members.filter((m) => m.group_id === g.id).length } : null)
}

export async function joinGroup(code) {
  const g = db.groups.find((x) => x.invite_code === code)
  if (!g) throw new Error('Convite inválido')
  if (!db.members.some((m) => m.group_id === g.id && m.user_id === ME)) db.members.push({ group_id: g.id, user_id: ME, joined_at: new Date().toISOString() })
  save()
  return g.id
}

export function getFeed({ userId, limit = 30 } = {}) {
  const rows = db.posts
    .filter((p) => (!userId || p.user_id === userId) && (!p.goal_id || visible(db.goals.find((g) => g.id === p.goal_id))))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit)
    .map((p) => {
      const pr = prof(p.user_id)
      return { ...p, profiles: { id: pr.id, name: pr.name, avatar_url: pr.avatar_url }, goals: db.goals.find((g) => g.id === p.goal_id) || null }
    })
  return wait(rows)
}

export async function createPost({ userId, goalId, text, file }) {
  const image_url = file ? await toDataUrl(file) : null
  const p = { id: uid(), user_id: userId, goal_id: goalId || null, text, image_url, created_at: new Date().toISOString() }
  db.posts.push(p)
  save()
  return wait(p)
}

export async function deletePost(id) {
  db.posts = db.posts.filter((p) => p.id !== id)
  save()
}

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

const FIELDS = ['title', 'type', 'target', 'unit', 'color']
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
      .map((g) => ({ ...g, groups: { name: db.groups.find((x) => x.id === g.group_id)?.name }, profiles: { name: prof(g.created_by).name } }))
  )
}

export async function createGroupGoal({ groupId, userId, goal }) {
  const gg = { ...pick(goal), id: uid(), group_id: groupId, created_by: userId, created_at: new Date().toISOString() }
  db.groupGoals.push(gg)
  await acceptGroupGoal(gg, userId)
  return wait(gg)
}

export async function acceptGroupGoal(groupGoal, userId) {
  const g = { ...pick(groupGoal), id: uid(), user_id: userId, group_goal_id: groupGoal.id, is_hidden: false, archived: false, created_at: new Date().toISOString() }
  db.goals.push(g)
  save()
  return wait(g)
}

export async function declineGroupGoal(groupGoalId, userId) {
  db.declines.push({ group_goal_id: groupGoalId, user_id: userId })
  save()
}
