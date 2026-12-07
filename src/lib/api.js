import { supabase } from './supabase'
import { addDays, toKey, today } from './dates'

function check({ data, error }) {
  if (error) throw error
  return data
}

export async function getProfile(id) {
  return check(await supabase.from('profiles').select('*').eq('id', id).single())
}

export async function updateProfile(id, fields) {
  return check(await supabase.from('profiles').update(fields).eq('id', id))
}

export async function getGoals(userId) {
  return check(
    await supabase
      .from('goals')
      .select('*, group_goals(id, group_id, groups(name))')
      .eq('user_id', userId)
      .eq('archived', false)
      .order('created_at')
  )
}

export async function getGoal(id) {
  return check(
    await supabase.from('goals').select('*, profiles(name, avatar_url), group_goals(id, group_id, groups(name))').eq('id', id).single()
  )
}

export async function saveGoal(goal) {
  if (goal.id) {
    const { id, profiles, group_goals, ...fields } = goal
    return check(await supabase.from('goals').update(fields).eq('id', id).select().single())
  }
  return check(await supabase.from('goals').insert(goal).select().single())
}

export async function deleteGoal(id) {
  return check(await supabase.from('goals').delete().eq('id', id))
}

export async function getCheckins({ userId, goalId, days = 371 }) {
  let q = supabase.from('checkins').select('goal_id, day, value').gte('day', toKey(addDays(today(), -days)))
  if (userId) q = q.eq('user_id', userId)
  if (goalId) q = q.eq('goal_id', goalId)
  return check(await q)
}

export async function setCheckin(goal, day, value) {
  if (value <= 0) {
    return check(await supabase.from('checkins').delete().eq('goal_id', goal.id).eq('day', day))
  }
  return check(
    await supabase
      .from('checkins')
      .upsert({ goal_id: goal.id, user_id: goal.user_id, day, value }, { onConflict: 'goal_id,day' })
  )
}

export async function getCheckinsForGoals(goalIds, days = 120) {
  if (!goalIds.length) return []
  return check(
    await supabase
      .from('checkins')
      .select('goal_id, user_id, day, value')
      .in('goal_id', goalIds)
      .gte('day', toKey(addDays(today(), -days)))
  )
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
  const group = check(await supabase.from('groups').select('*').eq('id', id).single())
  const members = check(
    await supabase.from('group_members').select('joined_at, profiles(*)').eq('group_id', id).order('joined_at')
  )
  return { ...group, members: members.map((m) => m.profiles) }
}

export async function leaveGroup(groupId, userId) {
  return check(await supabase.from('group_members').delete().eq('group_id', groupId).eq('user_id', userId))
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
    .select('*, profiles(id, name, avatar_url), goals(id, title, type, target, unit, color, created_at)')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (userId) q = q.eq('user_id', userId)
  return check(await q)
}

export async function createPost({ userId, goalId, text, file }) {
  let image_url = null
  if (file) {
    const blob = await shrinkImage(file)
    const path = `${userId}/${Date.now()}.jpg`
    check(await supabase.storage.from('posts').upload(path, blob, { contentType: 'image/jpeg' }))
    image_url = supabase.storage.from('posts').getPublicUrl(path).data.publicUrl
  }
  return check(
    await supabase.from('posts').insert({ user_id: userId, goal_id: goalId || null, text, image_url }).select().single()
  )
}

export async function deletePost(id) {
  return check(await supabase.from('posts').delete().eq('id', id))
}

function shrinkImage(file, max = 1280) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao processar a foto'))), 'image/jpeg', 0.82)
      URL.revokeObjectURL(img.src)
    }
    img.onerror = () => reject(new Error('Arquivo de imagem inválido'))
    img.src = URL.createObjectURL(file)
  })
}

const GOAL_FIELDS = ['title', 'type', 'target', 'unit', 'color']
const pick = (o) => Object.fromEntries(GOAL_FIELDS.map((k) => [k, o[k] ?? null]))

export async function getGroupGoals(groupId) {
  const groupGoals = check(
    await supabase.from('group_goals').select('*').eq('group_id', groupId).order('created_at', { ascending: false })
  )
  const ids = groupGoals.map((g) => g.id)
  const goals = ids.length
    ? check(await supabase.from('goals').select('*, profiles(id, name, avatar_url)').in('group_goal_id', ids).eq('archived', false))
    : []
  return { groupGoals, goals }
}

export async function getPendingGroupGoals(userId) {
  const all = check(await supabase.from('group_goals').select('*, groups(name), profiles(name)'))
  const mine = check(await supabase.from('goals').select('group_goal_id').eq('user_id', userId).not('group_goal_id', 'is', null))
  const declined = check(await supabase.from('group_goal_declines').select('group_goal_id').eq('user_id', userId))
  const skip = new Set([...mine, ...declined].map((x) => x.group_goal_id))
  return all.filter((g) => !skip.has(g.id))
}

export async function createGroupGoal({ groupId, userId, goal }) {
  const gg = check(
    await supabase.from('group_goals').insert({ ...pick(goal), group_id: groupId, created_by: userId }).select().single()
  )
  await acceptGroupGoal(gg, userId)
  return gg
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
