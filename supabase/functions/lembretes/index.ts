// Envia por Web Push os lembretes das metas (pg_cron a cada 5 min) e o aviso de quem foi marcado com @ (gatilho no banco).
declare const Deno: any

const env = (k: string) => (typeof Deno !== 'undefined' ? Deno.env.get(k) : (globalThis as any).process?.env?.[k])
const enc = new TextEncoder()

export const b64u = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export const unb64u = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0))

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let i = 0
  for (const p of parts) {
    out.set(p, i)
    i += p.length
  }
  return out
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8))
}

export async function makeVapidKeys() {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  return {
    public_key: b64u(await crypto.subtle.exportKey('raw', kp.publicKey)),
    private_jwk: await crypto.subtle.exportKey('jwk', kp.privateKey),
  }
}

export async function vapidHeader(endpoint: string, keys: { public_key: string; private_jwk: JsonWebKey }, now = Date.now()) {
  const header = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: 'https://metasaipae.vercel.app' })))
  const key = await crypto.subtle.importKey('jwk', keys.private_jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${header}.${claims}`))
  return `vapid t=${header}.${claims}.${b64u(sig)}, k=${keys.public_key}`
}

export async function encryptPayload(payload: string, p256dh: string, auth: string) {
  const uaPublic = unb64u(p256dh)
  const authSecret = unb64u(auth)
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey))
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256))
  const ikm = await hkdf(authSecret, shared, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12)
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, concat(enc.encode(payload), new Uint8Array([2]))))
  const rs = new Uint8Array([0, 0, 16, 0])
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher)
}

export function localParts(date: Date, tz: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(date)
      .map((x) => [x.type, x.value])
  )
  return { day: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) }
}

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

export function isDue(rem: { at: string; until?: string | null; every_min?: number; tz: string; last_sent_at?: string | null }, now: Date) {
  const { day, minutes } = localParts(now, rem.tz)
  const at = toMin(rem.at)
  if (minutes < at) return false
  const last = rem.last_sent_at ? new Date(rem.last_sent_at) : null
  const sentToday = !!last && localParts(last, rem.tz).day === day
  if (!rem.until) return !sentToday && minutes < at + 120
  if (minutes > toMin(rem.until)) return false
  if (!sentToday) return true
  return now.getTime() - last!.getTime() >= (rem.every_min || 60) * 60000 - 60000
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10)

export function weekDays(day: string) {
  const d = new Date(`${day}T12:00:00Z`)
  const back = (d.getUTCDay() + 6) % 7
  return Array.from({ length: 7 }, (_, i) => dayKey(new Date(d.getTime() + (i - back) * 86400000)))
}

export function onDay(goal: any, day: string) {
  const w = goal.weekdays
  if (!Array.isArray(w) || w.length === 0 || w.length >= 7 || goal.type === 'avoid') return true
  return w.map(Number).includes(new Date(`${day}T12:00:00Z`).getUTCDay())
}

export function doneToday(goal: any, checkins: { day: string; value: number }[], day: string) {
  const val = (k: string) => checkins.filter((c) => c.day === k).reduce((n, c) => n + Number(c.value), 0)
  if (goal.type === 'weekly') {
    if (val(day) > 0) return true
    return weekDays(day).filter((k) => val(k) > 0).length >= Number(goal.target)
  }
  const need = ['liquid', 'count'].includes(goal.type) ? Number(goal.target) : 1
  return val(day) >= need
}

export function messageFor(goal: any, checkins: { day: string; value: number }[], day: string) {
  if (['liquid', 'count'].includes(goal.type)) {
    const have = checkins.filter((c) => c.day === day).reduce((n, c) => n + Number(c.value), 0)
    const unit = goal.unit || (goal.type === 'liquid' ? 'ml' : 'vezes')
    return have > 0 ? `Faltam ${Number(goal.target) - have} ${unit} hoje.` : `Meta de hoje: ${Number(goal.target)} ${unit}.`
  }
  if (goal.type === 'avoid') return 'Marque o dia limpo quando terminar o dia.'
  return 'Ainda dá tempo de marcar hoje.'
}

function db() {
  const url = env('SUPABASE_URL')
  const key = env('SUPABASE_SERVICE_ROLE_KEY')
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
  return async (path: string, init: RequestInit = {}) => {
    const res = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init.headers || {}) } })
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`)
    const text = await res.text()
    return text ? JSON.parse(text) : null
  }
}

async function ensureKeys(q: ReturnType<typeof db>) {
  const rows = await q('push_keys?select=public_key,private_jwk&id=eq.1')
  if (rows?.length) return rows[0]
  const keys = await makeVapidKeys()
  await q('push_keys', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify({ id: 1, ...keys }) })
  return (await q('push_keys?select=public_key,private_jwk&id=eq.1'))[0]
}

async function send(q: ReturnType<typeof db>, keys: any, sub: any, message: object) {
  const body = await encryptPayload(JSON.stringify(message), sub.p256dh, sub.auth)
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: { Authorization: await vapidHeader(sub.endpoint, keys), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '3600', Urgency: 'normal' },
    body,
  })
  if (res.status === 404 || res.status === 410) await q(`push_subscriptions?endpoint=eq.${encodeURIComponent(sub.endpoint)}`, { method: 'DELETE' })
  return res.ok
}

async function userFromToken(token: string) {
  const res = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, { headers: { apikey: env('SUPABASE_ANON_KEY') || env('SUPABASE_SERVICE_ROLE_KEY'), Authorization: `Bearer ${token}` } })
  return res.ok ? (await res.json()).id : null
}

const MENTION = /@\[([^\]\n]{1,60})\]\(([0-9a-f-]{36})\)/gi

export function mentionTargets(text: string, author: string) {
  return [...new Set([...(text || '').matchAll(MENTION)].map((m) => m[2].toLowerCase()))].filter((id) => id !== author)
}

export function linkedTo(author: string, ids: string[], follows: any[], members: any[]) {
  const groups = new Set(members.filter((m) => m.user_id === author).map((m) => m.group_id))
  return ids.filter(
    (id) =>
      follows.some((f) => (f.follower_id === author && f.followee_id === id) || (f.followee_id === author && f.follower_id === id)) ||
      members.some((m) => m.user_id === id && groups.has(m.group_id))
  )
}

async function notifyMentions(q: ReturnType<typeof db>, keys: any, m: { kind: string; id: string }) {
  const table = m.kind === 'comment' ? 'post_comments' : 'posts'
  if (!/^[0-9a-f-]{36}$/i.test(m.id || '')) return 0
  const row = (await q(`${table}?select=id,user_id,text,created_at&id=eq.${m.id}`))?.[0]
  if (!row || Date.now() - new Date(row.created_at).getTime() > 10 * 60000) return 0
  const ids = mentionTargets(row.text, row.user_id)
  if (!ids.length) return 0
  const list = [row.user_id, ...ids].join(',')
  const [follows, members, people] = await Promise.all([
    q(`follows?select=follower_id,followee_id&or=(follower_id.eq.${row.user_id},followee_id.eq.${row.user_id})`),
    q(`group_members?select=group_id,user_id&user_id=in.(${list})`),
    q(`profiles?select=name&id=eq.${row.user_id}`),
  ])
  const allowed = linkedTo(row.user_id, ids, follows, members)
  if (!allowed.length) return 0
  const subs = await q(`push_subscriptions?select=*&user_id=in.(${allowed.join(',')})`)
  const text = row.text.replace(MENTION, '@$1')
  const message = {
    title: `${people?.[0]?.name || 'Alguém'} marcou você ${m.kind === 'comment' ? 'num comentário' : 'num post'}`,
    body: text.length > 140 ? `${text.slice(0, 137)}…` : text,
    url: '/feed',
    tag: `marcou-${row.id}`,
  }
  let sent = 0
  for (const s of subs) if (await send(q, keys, s, message).catch(() => false)) sent++
  return sent
}

export async function run(req: Request) {
  const q = db()
  const keys = await ensureKeys(q)
  const input = await req.json().catch(() => ({}))
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info' }

  if (input.mention) return new Response(JSON.stringify({ sent: await notifyMentions(q, keys, input.mention) }), { headers: cors })

  if (input.test) {
    const userId = await userFromToken((req.headers.get('Authorization') || '').replace(/^Bearer /, ''))
    if (!userId) return new Response('{"error":"login"}', { status: 401, headers: cors })
    const subs = await q(`push_subscriptions?select=*&user_id=eq.${userId}`)
    let sent = 0
    for (const s of subs) if (await send(q, keys, s, { title: 'Metas com Amigos', body: 'Notificações funcionando por aqui 👌', url: '/' })) sent++
    return new Response(JSON.stringify({ sent, devices: subs.length }), { headers: { ...cors, 'Content-Type': 'application/json' } })
  }

  const now = new Date()
  const reminders = await q('goal_reminders?select=*,goals(id,title,type,target,unit,archived,track_slips,weekdays)')
  const due = reminders.filter((r: any) => r.goals && !r.goals.archived && !(r.goals.type === 'avoid' && r.goals.track_slips) && onDay(r.goals, localParts(now, r.tz).day) && isDue(r, now))
  if (!due.length) return new Response('{"sent":0}', { headers: cors })

  const ids = due.map((r: any) => r.goal_id).join(',')
  const since = dayKey(new Date(now.getTime() - 8 * 86400000))
  const checkins = await q(`checkins?select=goal_id,day,value&goal_id=in.(${ids})&day=gte.${since}`)
  const users = [...new Set(due.map((r: any) => r.user_id))].join(',')
  const subs = await q(`push_subscriptions?select=*&user_id=in.(${users})`)

  let sent = 0
  for (const r of due) {
    const today = localParts(now, r.tz).day
    const mine = checkins.filter((c: any) => c.goal_id === r.goal_id)
    if (doneToday(r.goals, mine, today)) continue
    const message = { title: r.goals.title, body: messageFor(r.goals, mine, today), url: `/meta/${r.goal_id}`, tag: r.goal_id }
    for (const s of subs.filter((s: any) => s.user_id === r.user_id)) if (await send(q, keys, s, message).catch(() => false)) sent++
    await q(`goal_reminders?goal_id=eq.${r.goal_id}`, { method: 'PATCH', body: JSON.stringify({ last_sent_at: now.toISOString() }) })
  }
  return new Response(JSON.stringify({ sent }), { headers: cors })
}

if (typeof Deno !== 'undefined')
  Deno.serve((req: Request) =>
    req.method === 'OPTIONS'
      ? new Response('ok', { headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info' } })
      : run(req).catch((e) => new Response(JSON.stringify({ error: String(e?.message || e) }), { status: 500 }))
  )
