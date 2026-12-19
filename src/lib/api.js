import { supabase } from './supabase'
import { addDays, toKey, today } from './dates'
import { applyInvalidations } from './invalid'
import { fillCleanDays } from './avoid'
import { isNetworkError, readCache, writeCache } from './cache'
import { deleteBlob, getBlob, isLocal, keepLocal, localKey } from './blobs'
import { queueable } from './outbox'
import { overlayCheckins, overlayGoals, overlaySteps, pendingGoal, trackCheckin } from './pending'

function check({ data, error }) {
  if (error) {
    if (isNetworkError(error)) {
      const e = new Error('Sem internet. Tente de novo quando conectar.')
      e.network = true
      throw e
    }
    throw error
  }
  return data
}

export async function getProfile(id) {
  const { data } = await supabase.from('profiles').select('*').eq('id', id).maybeSingle()
  if (data) return data
  const rows = check(await supabase.rpc('public_profile', { u: id }))
  if (!rows?.length) throw new Error('Pessoa não encontrada')
  return { ...rows[0], limited: true }
}

export async function updateProfile(id, fields) {
  return check(await supabase.from('profiles').update(fields).eq('id', id))
}

export async function getGoals(userId) {
  const rows = check(
    await supabase
      .from('goals')
      .select('*, group_goals(id, group_id, starts_on, ends_on, description, groups(name, allow_backfill, allow_yesterday))')
      .eq('user_id', userId)
      .eq('archived', false)
      .order('created_at')
  )
  return overlayGoals(rows, userId)
}

export async function getGoal(id) {
  const { data, error } = await supabase
    .from('goals')
    .select('*, profiles(name, avatar_url), group_goals(id, group_id, starts_on, ends_on, description, groups(name, allow_backfill, allow_yesterday))')
    .eq('id', id)
    .maybeSingle()
  check({ error })
  const row = overlayGoals(data ? [data] : [], null, true).find((g) => g.id === id)
  if (!row) throw new Error('Meta não encontrada.')
  return row
}

const queuedSaveGoal = queueable('saveGoal', async (goal, isNew) => {
  const { id, profiles, group_goals, pending, ...fields } = goal
  if (!isNew) return check(await supabase.from('goals').update(fields).eq('id', id).select().single())
  const res = await supabase.from('goals').insert({ id, ...fields }).select().single()
  if (res.error?.code === '23505') return check(await supabase.from('goals').select('*').eq('id', id).single())
  return check(res)
})

export async function saveGoal(goal) {
  const isNew = !goal.id
  const row = isNew ? { ...goal, id: crypto.randomUUID() } : goal
  return (await queuedSaveGoal(row, isNew)) || pendingGoal(row)
}

export const saveGoalOrder = queueable('saveGoalOrder', async (ids) => {
  await Promise.all(ids.map(async (id, position) => check(await supabase.from('goals').update({ position }).eq('id', id))))
})

export const deleteGoal = queueable('deleteGoal', async (id) => {
  check(await supabase.from('goals').delete().eq('id', id))
})

export async function getCheckins({ userId, goalId, days = 371 }) {
  const readAt = Date.now()
  const from = toKey(addDays(today(), -days))
  let q = supabase.from('checkins').select('goal_id, day, value, note, photo_url, media').gte('day', from)
  let gq = supabase.from('goals').select(SLIP_SELECT).eq('type', 'avoid').eq('track_slips', true).eq('archived', false)
  let iq = supabase.from('checkin_invalidations').select(userId ? `${INV_SELECT}, goals!inner(user_id)` : INV_SELECT)
  if (userId) {
    q = q.eq('user_id', userId)
    gq = gq.eq('user_id', userId)
    iq = iq.eq('goals.user_id', userId)
  }
  if (goalId) {
    q = q.eq('goal_id', goalId)
    gq = gq.eq('id', goalId)
    iq = iq.eq('goal_id', goalId)
  }
  const [rows, slipGoals, invs] = await Promise.all([q, gq, iq])
  const scope = (g) => (!userId || g.user_id === userId) && (!goalId || g.id === goalId)
  const merged = overlayCheckins(check(rows).map((r) => ({ ...r, user_id: r.user_id || userId })), scope, readAt)
  return applyInvalidations(fillCleanDays(check(slipGoals), merged, from), check(invs))
}

const INV_SELECT = 'goal_id, day, reason, created_at, profiles(name)'
const SLIP_SELECT = 'id, user_id, type, track_slips, created_at, group_goals(starts_on, ends_on)'

export async function invalidateDay(goalId, day, reason, byId) {
  return check(await supabase.from('checkin_invalidations').insert({ goal_id: goalId, day, reason, invalidated_by: byId }))
}

export async function revalidateDay(goalId, day) {
  return check(await supabase.from('checkin_invalidations').delete().eq('goal_id', goalId).eq('day', day))
}

export async function isGroupAdmin(groupId) {
  return check(await supabase.rpc('is_admin', { g: groupId }))
}

async function rawSetCheckin(goal, day, value, note = null, photo_url = null, media) {
  photo_url = await sendPhoto(goal.user_id, photo_url)
  if (media) media = await Promise.all(media.map(async (m) => ({ kind: m.kind, url: await sendPhoto(goal.user_id, m.url) })))
  if (value === 0 && !note && !photo_url && !media?.length) {
    return check(await supabase.from('checkins').delete().eq('goal_id', goal.id).eq('day', day))
  }
  const row = { goal_id: goal.id, user_id: goal.user_id, day, value: value < 0 ? -1 : value, note: note || null, photo_url: photo_url || null }
  if (media !== undefined) row.media = media?.length ? media : null
  return check(await supabase.from('checkins').upsert(row, { onConflict: 'goal_id,day' }))
}

export function setCheckin(goal, day, value, note = null, photo_url = null, media) {
  const args = [{ id: goal.id, user_id: goal.user_id, require_photo: !!goal.require_photo }, day, value, note, photo_url, ...(media !== undefined ? [media] : [])]
  return trackCheckin(args, () => queuedSetCheckin(...args))
}
const queuedSetCheckin = queueable('setCheckin', rawSetCheckin)

export async function getCheckinsForGoals(goalIds, days = 120) {
  if (!goalIds.length) return []
  const readAt = Date.now()
  const from = toKey(addDays(today(), -days))
  const [rows, slipGoals, invs] = await Promise.all([
    supabase.from('checkins').select('goal_id, user_id, day, value, note, photo_url, media').in('goal_id', goalIds).gte('day', from),
    supabase.from('goals').select(SLIP_SELECT).in('id', goalIds).eq('type', 'avoid').eq('track_slips', true).eq('archived', false),
    supabase.from('checkin_invalidations').select(INV_SELECT).in('goal_id', goalIds),
  ])
  const merged = overlayCheckins(check(rows), (g) => goalIds.includes(g.id), readAt)
  return applyInvalidations(fillCleanDays(check(slipGoals), merged, from), check(invs))
}

export async function getGoalsOfUsers(userIds) {
  if (!userIds.length) return []
  return check(await supabase.from('goals').select('*').in('user_id', userIds).eq('archived', false))
}

export async function getGoalChanges(goalId) {
  return check(
    await supabase.from('goal_changes').select('*').eq('goal_id', goalId).order('created_at', { ascending: false })
  )
}

export async function evolveGoal(goal, newTarget, reason) {
  check(
    await supabase.from('goal_changes').insert({
      goal_id: goal.id,
      user_id: goal.user_id,
      old_target: goal.target,
      new_target: newTarget,
      reason,
    })
  )
  return check(await supabase.from('goals').update({ target: newTarget }).eq('id', goal.id).select().single())
}

export async function getMyGroups(userId) {
  const rows = check(
    await supabase.from('group_members').select('groups(*, group_members(count))').eq('user_id', userId)
  )
  return rows.map((r) => ({ ...r.groups, members: r.groups.group_members[0]?.count ?? 0 }))
}

export async function createGroup(name, userId) {
  return check(await supabase.from('groups').insert({ name, owner_id: userId }).select().single())
}

export async function getGroup(id) {
  const [g, m] = await Promise.all([
    supabase.from('groups').select('*').eq('id', id).single(),
    supabase.from('group_members').select('joined_at, role, profiles(*)').eq('group_id', id).order('joined_at'),
  ])
  const group = check(g)
  const members = check(m)
  return { ...group, members: members.map((m) => ({ ...m.profiles, role: m.role })) }
}

export async function uploadCanvas(userId, canvas, prefix = 'foto') {
  const blob = await new Promise((r, j) => canvas.toBlob((b) => (b ? r(b) : j(new Error('Falha ao processar a foto'))), 'image/jpeg', 0.85))
  const path = `${userId}/${prefix}-${Date.now()}.jpg`
  check(await supabase.storage.from('posts').upload(path, blob, { contentType: 'image/jpeg' }))
  return supabase.storage.from('posts').getPublicUrl(path).data.publicUrl
}

export async function updateGroup(id, fields) {
  return check(await supabase.from('groups').update(fields).eq('id', id))
}

export async function setMemberRole(groupId, userId, role) {
  return check(await supabase.from('group_members').update({ role }).eq('group_id', groupId).eq('user_id', userId))
}

export async function removeMember(groupId, userId) {
  return check(await supabase.from('group_members').delete().eq('group_id', groupId).eq('user_id', userId))
}

export async function banMember(groupId, userId, byId) {
  check(await supabase.from('group_bans').insert({ group_id: groupId, user_id: userId, banned_by: byId }))
  return removeMember(groupId, userId)
}

export async function getBans(groupId) {
  return check(await supabase.rpc('group_bans_list', { g: groupId }))
}

export async function unbanMember(groupId, userId) {
  return check(await supabase.from('group_bans').delete().eq('group_id', groupId).eq('user_id', userId))
}

export async function leaveGroup(groupId) {
  return check(await supabase.rpc('leave_group', { g: groupId }))
}

export async function groupPreview(code) {
  const rows = check(await supabase.rpc('group_preview', { code }))
  return rows[0] || null
}

export async function joinGroup(code) {
  return check(await supabase.rpc('join_group', { code }))
}

export async function getFeed({ userId, limit = 30 } = {}) {
  let q = supabase
    .from('posts')
    .select('*, profiles!posts_user_id_fkey(id, name, avatar_url, prefs), goals(id, title, type, target, unit, color, created_at), post_comments(id, text, created_at, user_id, profiles!post_comments_user_id_fkey(id, name, avatar_url)), post_reactions(user_id, emoji, profiles!post_reactions_user_id_fkey(id, name, avatar_url))')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (userId) q = q.eq('user_id', userId)
  return check(await q)
}

export async function keepPhoto(file) {
  return keepLocal(await shrinkImage(file, 1280))
}

export async function keepMedia(items) {
  return Promise.all(items.map(async ({ kind, file, url }) => ({ kind, url: file ? (kind === 'video' ? await keepLocal(file) : await keepPhoto(file)) : url })))
}

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' }

async function sendPhoto(userId, url) {
  if (!isLocal(url)) return url
  const key = localKey(url)
  const sent = readCache(`up:${key}`)
  if (sent) return sent
  const blob = await getBlob(key)
  if (!blob) throw new Error('A foto guardada no aparelho não foi encontrada.')
  const type = blob.type || 'image/jpeg'
  const path = `${userId}/${key}.${EXT[type] || type.split('/')[1] || 'jpg'}`
  const { error } = await supabase.storage.from('posts').upload(path, blob, { contentType: type })
  if (error && !/exist|duplicate/i.test(error.message)) check({ error })
  const pub = supabase.storage.from('posts').getPublicUrl(path).data.publicUrl
  writeCache(`up:${key}`, pub)
  deleteBlob(key).catch(() => {})
  return pub
}

async function sendMedia(userId, media, imageUrl) {
  if (!media) return { image_url: await sendPhoto(userId, imageUrl) }
  const sent = []
  for (const m of media) sent.push({ kind: m.kind, url: await sendPhoto(userId, m.url) })
  return { image_url: sent.find((m) => m.kind === 'image')?.url || null, media: sent.length ? sent : null }
}

const ignoreDuplicate = ({ error }) => {
  if (error && error.code !== '23505') check({ error })
}

const queuedCreatePost = queueable('createPost', async ({ id, userId, goalId, text, imageUrl, media }) => {
  const files = await sendMedia(userId, media, imageUrl)
  ignoreDuplicate(await supabase.from('posts').insert({ id, user_id: userId, goal_id: goalId, text, ...files }))
  return true
})

export async function createPost({ userId, goalId, text, imageUrl = null, media }) {
  const kept = media ? await keepMedia(media) : undefined
  return (await queuedCreatePost({ id: crypto.randomUUID(), userId, goalId: goalId || null, text, imageUrl, media: kept })) !== null
}

const queuedAddComment = queueable('addComment', async (id, postId, userId, text) =>
  ignoreDuplicate(await supabase.from('post_comments').insert({ id, post_id: postId, user_id: userId, text }))
)

export async function addComment(postId, userId, text) {
  const id = crypto.randomUUID()
  await queuedAddComment(id, postId, userId, text)
  return { id, text, user_id: userId, created_at: new Date().toISOString() }
}

export const deleteComment = queueable('deleteComment', async (id) => check(await supabase.from('post_comments').delete().eq('id', id)))

export const setReaction = queueable('setReaction', async (postId, userId, emoji, on) => {
  if (on) return ignoreDuplicate(await supabase.from('post_reactions').insert({ post_id: postId, user_id: userId, emoji }))
  return check(await supabase.from('post_reactions').delete().eq('post_id', postId).eq('user_id', userId).eq('emoji', emoji))
})

export const updatePost = queueable('updatePost', async ({ id, userId, text, media }) => {
  const files = await sendMedia(userId, media)
  check(await supabase.from('posts').update({ text, image_url: files.image_url, media: files.media, edited_at: new Date().toISOString() }).eq('id', id))
})

export const deletePost = queueable('deletePost', async (id) => check(await supabase.from('posts').delete().eq('id', id)))

function shrinkImage(file, max = 1280, square = false) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      if (square) {
        const side = Math.min(img.width, img.height)
        canvas.width = canvas.height = Math.min(max, side)
        canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height)
      } else {
        const scale = Math.min(1, max / Math.max(img.width, img.height))
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      }
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao processar a foto'))), 'image/jpeg', 0.82)
      URL.revokeObjectURL(img.src)
    }
    img.onerror = () => reject(new Error('Arquivo de imagem inválido'))
    img.src = URL.createObjectURL(file)
  })
}

const GOAL_FIELDS = ['title', 'type', 'target', 'unit', 'color', 'require_photo', 'track_slips', 'weekdays', 'levels']
const pick = (o) => Object.fromEntries(GOAL_FIELDS.map((k) => [k, o[k] ?? null]))

export async function getGroupGoals(groupId) {
  const [gg, g] = await Promise.all([
    supabase.from('group_goals').select('*').eq('group_id', groupId).order('created_at', { ascending: false }),
    supabase.from('goals').select('*, profiles(id, name, avatar_url), group_goals!inner(group_id)').eq('group_goals.group_id', groupId).eq('archived', false),
  ])
  return { groupGoals: check(gg), goals: check(g).map(({ group_goals, ...goal }) => goal) }
}

export async function getPendingGroupGoals(userId) {
  const [a, m, d] = await Promise.all([
    supabase.from('group_goals').select('*, groups(name, allow_backfill, allow_yesterday), profiles!group_goals_created_by_fkey(name)'),
    supabase.from('goals').select('group_goal_id').eq('user_id', userId).not('group_goal_id', 'is', null),
    supabase.from('group_goal_declines').select('group_goal_id').eq('user_id', userId),
  ])
  const all = check(a)
  const mine = check(m)
  const declined = check(d)
  const skip = new Set([...mine, ...declined].map((x) => x.group_goal_id))
  return all.filter((g) => !skip.has(g.id))
}

export async function createGroupGoal({ groupId, userId, goal }) {
  const gg = check(
    await supabase.from('group_goals').insert({ ...pick(goal), group_id: groupId, created_by: userId, starts_on: goal.starts_on || null, ends_on: goal.ends_on || null, description: goal.description?.trim() || null }).select().single()
  )
  const mine = await acceptGroupGoal(gg, userId)
  return { ...gg, mine }
}

export async function acceptGroupGoal(groupGoal, userId) {
  return check(
    await supabase
      .from('goals')
      .insert({ ...pick(groupGoal), user_id: userId, group_goal_id: groupGoal.id })
      .select()
      .single()
  )
}

export async function declineGroupGoal(groupGoalId, userId) {
  return check(await supabase.from('group_goal_declines').insert({ group_goal_id: groupGoalId, user_id: userId }))
}

const PROJECT_GOAL_FIELDS = 'id, user_id, title, type, target, unit, color, levels, weekdays, position, archived, is_hidden, track_slips, require_photo, project_id, created_at'
const PROJECT_STEPS = 'project_steps(id, title, status, position, done_at, created_at)'
const PROJECT_SELECT = `*, ${PROJECT_STEPS}, goals(${PROJECT_GOAL_FIELDS})`
const sortSteps = (p) => ({
  ...p,
  project_steps: [...(p.project_steps || [])].sort((a, b) => a.position - b.position),
  goals: (overlayGoals([...(p.goals || [])], null) || []).filter((g) => g.project_id === p.id && !g.archived).sort((a, b) => (a.created_at || '').localeCompare(b.created_at || '')),
})

export async function getProjects(userId) {
  const rows = check(await supabase.from('projects').select(PROJECT_SELECT).eq('user_id', userId).order('created_at'))
  return rows.map(sortSteps).map(overlaySteps)
}

export async function getProject(id) {
  const from = toKey(addDays(today(), -14))
  const row = check(
    await supabase
      .from('projects')
      .select(`*, ${PROJECT_STEPS}, goals(${PROJECT_GOAL_FIELDS}, checkins(day, value)), profiles(name, avatar_url)`)
      .eq('id', id)
      .gte('goals.checkins.day', from)
      .single()
  )
  return overlaySteps(sortSteps(row))
}

export async function saveProject({ id, title, description, color, due_on, is_hidden, done_at }, steps = []) {
  const fields = { title, description: description || null, color, due_on: due_on || null, is_hidden: !!is_hidden }
  if (done_at !== undefined) fields.done_at = done_at
  if (id) return check(await supabase.from('projects').update(fields).eq('id', id).select().single())
  const p = check(await supabase.from('projects').insert(fields).select().single())
  if (steps.length) {
    const base = Date.now() / 1000
    check(await supabase.from('project_steps').insert(steps.map((title, i) => ({ project_id: p.id, title, position: base + i }))))
  }
  return p
}

export async function deleteProject(id) {
  return check(await supabase.from('projects').delete().eq('id', id))
}

const queuedAddStep = queueable('addStep', async (projectId, title, position, id) =>
  check(await supabase.from('project_steps').upsert({ id, project_id: projectId, title, position }).select().single())
)

export async function addStep(projectId, title, position) {
  const id = crypto.randomUUID()
  await queuedAddStep(projectId, title, position, id)
  return { id, project_id: projectId, title, status: 'todo', position, done_at: null }
}

export const updateStep = queueable('updateStep', async (id, fields) => check(await supabase.from('project_steps').update(fields).eq('id', id)))

export const deleteStep = queueable('deleteStep', async (id) => check(await supabase.from('project_steps').delete().eq('id', id)))

export async function searchPeople(q) {
  return check(await supabase.rpc('search_profiles', { q }))
}

export async function getRelations(userId) {
  const rows = check(
    await supabase
      .from('follows')
      .select('follower_id, followee_id, created_at, follower:profiles!follows_follower_id_fkey(id, name, avatar_url), followee:profiles!follows_followee_id_fkey(id, name, avatar_url)')
      .or(`follower_id.eq.${userId},followee_id.eq.${userId}`)
  )
  return relationsOf(userId, rows)
}

export function relationsOf(userId, rows) {
  const people = {}
  for (const r of rows) {
    const mine = r.follower_id === userId
    const other = mine ? r.followee : r.follower
    const id = mine ? r.followee_id : r.follower_id
    people[id] ||= { id, name: other?.name || 'Alguém', avatar_url: other?.avatar_url || null, iFollow: false, followsMe: false, since: r.created_at }
    if (mine) people[id].iFollow = true
    else people[id].followsMe = true
  }
  return people
}

export async function follow(userId, otherId) {
  return check(await supabase.from('follows').insert({ follower_id: userId, followee_id: otherId }))
}

export async function unfollow(userId, otherId) {
  return check(await supabase.from('follows').delete().eq('follower_id', userId).eq('followee_id', otherId))
}

export async function getFollowCounts(userId) {
  const rows = check(await supabase.rpc('follow_counts', { u: userId }))
  return rows?.[0] || { followers: 0, following: 0 }
}

export async function getReminder(goalId) {
  return check(await supabase.from('goal_reminders').select('*').eq('goal_id', goalId).maybeSingle())
}

export const saveReminder = queueable('saveReminder', async (rem) => {
  check(await supabase.from('goal_reminders').upsert({ every_min: 60, ...rem, last_sent_at: null }))
})

export const deleteReminder = queueable('deleteReminder', async (goalId) => {
  check(await supabase.from('goal_reminders').delete().eq('goal_id', goalId))
})

let taggable = null
export function getTaggable(userId) {
  taggable ||= supabase
    .from('profiles')
    .select('id, name, avatar_url')
    .neq('id', userId)
    .then(check)
    .catch((e) => {
      taggable = null
      throw e
    })
  return taggable
}

// Relógio Amazfit (Zepp OS): o relógio mostra um código e a pessoa confirma aqui.
export async function confirmWatch(code) {
  return check(await supabase.rpc('watch_pair_confirm', { p_code: code }))
}

export async function getWatches(userId) {
  return check(await supabase.from('watch_tokens').select('id, device_name, created_at, last_used_at').eq('user_id', userId).order('created_at'))
}

export async function disconnectWatch(id) {
  check(await supabase.from('watch_tokens').delete().eq('id', id))
}
