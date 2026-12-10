// @vitest-environment node
import { describe, expect, it } from 'vitest'
import nodeCrypto from 'node:crypto'
import ece from 'http_ece'
import { b64u, doneToday, onDay, encryptPayload, isDue, localParts, makeVapidKeys, messageFor, unb64u, vapidHeader, weekDays } from '../../supabase/functions/lembretes/index.ts'

const TZ = 'America/Sao_Paulo'
const at = (iso) => new Date(iso)

describe('criptografia do Web Push', () => {
  it('o aparelho consegue abrir a mensagem (conferido com a biblioteca http_ece)', async () => {
    const ua = nodeCrypto.createECDH('prime256v1')
    ua.generateKeys()
    const auth = nodeCrypto.randomBytes(16)
    const message = JSON.stringify({ title: 'Ler', body: 'Faltam 10 páginas hoje.' })
    const body = await encryptPayload(message, b64u(ua.getPublicKey()), b64u(auth))
    const plain = ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: ua, authSecret: auth })
    expect(plain.toString('utf8')).toBe(message)
  })

  it('assinatura VAPID é válida para o serviço de push', async () => {
    const keys = await makeVapidKeys()
    const header = await vapidHeader('https://fcm.googleapis.com/fcm/send/abc', keys, Date.UTC(2026, 11, 9))
    const [, jwt, k] = header.match(/^vapid t=([^,]+), k=(.+)$/)
    expect(k).toBe(keys.public_key)
    const [h, c, sig] = jwt.split('.')
    expect(JSON.parse(new TextDecoder().decode(unb64u(c)))).toMatchObject({ aud: 'https://fcm.googleapis.com', sub: 'https://metasaipae.vercel.app' })
    const pub = await crypto.subtle.importKey('raw', unb64u(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, unb64u(sig), new TextEncoder().encode(`${h}.${c}`))).toBe(true)
  })

  it('base64url ida e volta', () => {
    const bytes = new Uint8Array([0, 250, 251, 252, 253, 254, 255, 62, 63])
    expect([...unb64u(b64u(bytes))]).toEqual([...bytes])
  })
})

describe('hora do lembrete', () => {
  it('usa o fuso da pessoa', () => {
    expect(localParts(at('2026-12-09T23:30:00Z'), TZ)).toEqual({ day: '2026-12-09', minutes: 20 * 60 + 30 })
    expect(localParts(at('2026-12-10T02:30:00Z'), TZ)).toEqual({ day: '2026-12-09', minutes: 23 * 60 + 30 })
  })

  it('horário fixo: avisa uma vez por dia, a partir do horário', () => {
    const r = { at: '20:00', tz: TZ }
    expect(isDue(r, at('2026-12-09T22:55:00Z'))).toBe(false)
    expect(isDue(r, at('2026-12-09T23:00:00Z'))).toBe(true)
    expect(isDue({ ...r, last_sent_at: '2026-12-09T23:00:00Z' }, at('2026-12-09T23:30:00Z'))).toBe(false)
    expect(isDue({ ...r, last_sent_at: '2026-12-08T23:00:00Z' }, at('2026-12-09T23:05:00Z'))).toBe(true)
  })

  it('não manda aviso atrasado horas depois', () => {
    expect(isDue({ at: '08:00', tz: TZ }, at('2026-12-09T20:00:00Z'))).toBe(false)
  })

  it('repetir até marcar: a cada intervalo, só dentro da janela', () => {
    const r = { at: '18:00', until: '22:00', every_min: 60, tz: TZ }
    expect(isDue(r, at('2026-12-09T21:00:00Z'))).toBe(true)
    const sent = { ...r, last_sent_at: '2026-12-09T21:00:00Z' }
    expect(isDue(sent, at('2026-12-09T21:30:00Z'))).toBe(false)
    expect(isDue(sent, at('2026-12-09T21:59:30Z'))).toBe(true)
    expect(isDue({ ...r, last_sent_at: '2026-12-10T00:00:00Z' }, at('2026-12-10T01:05:00Z'))).toBe(false)
  })
})

describe('meta já cumprida não recebe lembrete', () => {
  const day = '2026-12-09'
  it('diária e contagem', () => {
    expect(doneToday({ type: 'daily' }, [{ day, value: 1 }], day)).toBe(true)
    expect(doneToday({ type: 'count', target: 20 }, [{ day, value: 15 }], day)).toBe(false)
    expect(doneToday({ type: 'count', target: 20 }, [{ day, value: 15 }, { day, value: 5 }], day)).toBe(true)
    expect(doneToday({ type: 'daily' }, [{ day: '2026-12-08', value: 1 }], day)).toBe(false)
  })

  it('semanal para quando bate a meta da semana', () => {
    expect(weekDays(day)[0]).toBe('2026-12-07')
    const g = { type: 'weekly', target: 2 }
    expect(doneToday(g, [{ day: '2026-12-07', value: 1 }], day)).toBe(false)
    expect(doneToday(g, [{ day: '2026-12-07', value: 1 }, { day: '2026-12-08', value: 1 }], day)).toBe(true)
  })

  it('texto do aviso', () => {
    expect(messageFor({ type: 'count', target: 2000, unit: 'ml' }, [{ day, value: 500 }], day)).toBe('Faltam 1500 ml hoje.')
    expect(messageFor({ type: 'count', target: 20, unit: 'páginas' }, [], day)).toBe('Meta de hoje: 20 páginas.')
    expect(messageFor({ type: 'daily' }, [], day)).toBe('Ainda dá tempo de marcar hoje.')
  })
})

describe('função completa (com Supabase e serviço de push simulados)', () => {
  it('envia só para a meta pendente, grava o envio e remove aparelho que saiu', async () => {
    const { run } = await import('../../supabase/functions/lembretes/index.ts')
    const ua = nodeCrypto.createECDH('prime256v1')
    ua.generateKeys()
    const auth = nodeCrypto.randomBytes(16)
    const sub = { endpoint: 'https://push.example/ok', user_id: 'u1', p256dh: b64u(ua.getPublicKey()), auth: b64u(auth) }
    const gone = { endpoint: 'https://push.example/gone', user_id: 'u1', p256dh: sub.p256dh, auth: sub.auth }
    const keys = await makeVapidKeys()
    const now = new Date()
    const local = localParts(now, TZ)
    const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
    const atTime = hhmm(Math.max(0, local.minutes - 1))
    const reminders = [
      { goal_id: 'g1', user_id: 'u1', at: atTime, tz: TZ, goals: { id: 'g1', title: 'Ler', type: 'count', target: 20, unit: 'páginas' } },
      { goal_id: 'g2', user_id: 'u1', at: atTime, tz: TZ, goals: { id: 'g2', title: 'Treino', type: 'daily', target: 1 } },
    ]
    const calls = []
    process.env.SUPABASE_URL = 'https://db.example'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service'
    const realFetch = globalThis.fetch
    globalThis.fetch = async (url, init = {}) => {
      url = String(url)
      calls.push({ url, method: init.method || 'GET', body: init.body, headers: init.headers })
      const json = (v) => new Response(JSON.stringify(v), { status: 200 })
      if (url.includes('/rest/v1/push_keys')) return json([keys])
      if (url.includes('/rest/v1/goal_reminders?select')) return json(reminders)
      if (url.includes('/rest/v1/checkins')) return json([{ goal_id: 'g2', day: local.day, value: 1 }])
      if (url.includes('/rest/v1/push_subscriptions?select')) return json([sub, gone])
      if (url.includes('/rest/v1/')) return new Response(null, { status: 204 })
      if (url === gone.endpoint) return new Response('', { status: 410 })
      return new Response('', { status: 201 })
    }
    try {
      const res = await run(new Request('https://fn.example', { method: 'POST', body: '{}' }))
      expect(await res.json()).toEqual({ sent: 1 })
    } finally {
      globalThis.fetch = realFetch
    }
    const pushed = calls.find((c) => c.url === sub.endpoint)
    expect(pushed.headers['Content-Encoding']).toBe('aes128gcm')
    expect(pushed.headers.Authorization).toMatch(/^vapid t=/)
    const msg = JSON.parse(ece.decrypt(Buffer.from(pushed.body), { version: 'aes128gcm', privateKey: ua, authSecret: auth }).toString())
    expect(msg).toEqual({ title: 'Ler', body: 'Meta de hoje: 20 páginas.', url: '/meta/g1', tag: 'g1' })
    expect(calls.some((c) => c.url === sub.endpoint.replace('ok', 'x'))).toBe(false)
    expect(calls.filter((c) => c.method === 'PATCH').map((c) => c.url)).toEqual(['https://db.example/rest/v1/goal_reminders?goal_id=eq.g1'])
    expect(calls.some((c) => c.method === 'DELETE' && c.url.includes(encodeURIComponent(gone.endpoint)))).toBe(true)
  })
})

describe('aviso de quem foi marcado', () => {
  const A = '11111111-1111-1111-1111-111111111111'
  const B = '22222222-2222-2222-2222-222222222222'
  const C = '33333333-3333-3333-3333-333333333333'

  it('só avisa quem é amigo ou do mesmo grupo, nunca o próprio autor', async () => {
    const { linkedTo, mentionTargets } = await import('../../supabase/functions/lembretes/index.ts')
    const ids = mentionTargets(`oi @[B](${B}) @[C](${C}) @[eu](${A}) @[B](${B})`, A)
    expect(ids).toEqual([B, C])
    expect(linkedTo(A, ids, [{ follower_id: B, followee_id: A }], [])).toEqual([B])
    expect(linkedTo(A, ids, [], [{ group_id: 'g', user_id: A }, { group_id: 'g', user_id: C }])).toEqual([C])
    expect(linkedTo(A, ids, [], [{ group_id: 'g', user_id: C }])).toEqual([])
  })

  it('manda o push para o marcado com o nome de quem marcou', async () => {
    const { run } = await import('../../supabase/functions/lembretes/index.ts')
    const ua = nodeCrypto.createECDH('prime256v1')
    ua.generateKeys()
    const auth = nodeCrypto.randomBytes(16)
    const sub = { endpoint: 'https://push.example/b', user_id: B, p256dh: b64u(ua.getPublicKey()), auth: b64u(auth) }
    const keys = await makeVapidKeys()
    const post = { id: C, user_id: A, text: `valeu @[Beto](${B}) pelo treino`, created_at: new Date().toISOString() }
    process.env.SUPABASE_URL = 'https://db.example'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service'
    const calls = []
    const realFetch = globalThis.fetch
    globalThis.fetch = async (url, init = {}) => {
      url = String(url)
      calls.push({ url, body: init.body })
      const json = (v) => new Response(JSON.stringify(v), { status: 200 })
      if (url.includes('/push_keys')) return json([keys])
      if (url.includes('/posts?')) return json([post])
      if (url.includes('/follows?')) return json([{ follower_id: A, followee_id: B }])
      if (url.includes('/group_members?')) return json([])
      if (url.includes('/profiles?')) return json([{ name: 'Ana' }])
      if (url.includes('/push_subscriptions?')) return json([sub])
      return new Response('', { status: 201 })
    }
    try {
      const res = await run(new Request('https://fn.example', { method: 'POST', body: JSON.stringify({ mention: { kind: 'post', id: C } }) }))
      expect(await res.json()).toEqual({ sent: 1 })
    } finally {
      globalThis.fetch = realFetch
    }
    const pushed = calls.find((c) => c.url === sub.endpoint)
    const msg = JSON.parse(ece.decrypt(Buffer.from(pushed.body), { version: 'aes128gcm', privateKey: ua, authSecret: auth }).toString())
    expect(msg).toEqual({ title: 'Ana marcou você num post', body: 'valeu @Beto pelo treino', url: '/feed', tag: `marcou-${C}` })
  })
})

describe('lembrete em dias da semana', () => {
  it('só toca nos dias marcados', () => {
    expect(onDay({ type: 'weekly', weekdays: [0, 6] }, '2026-12-12')).toBe(true)
    expect(onDay({ type: 'weekly', weekdays: [0, 6] }, '2026-12-09')).toBe(false)
    expect(onDay({ type: 'daily', weekdays: null }, '2026-12-09')).toBe(true)
  })
})
