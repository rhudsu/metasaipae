// Roda dentro do app Zepp no celular. É a ponte: relógio (Bluetooth) ↔ Supabase (internet).
// Guarda o token do relógio nas configurações do app Zepp; o relógio nunca vê o token.
import { BaseSideService, settingsLib } from '@zeppos/zml/base-side'

const SUPABASE_URL = 'https://wfzxuwsvzcrmsaqokbix.supabase.co'
const SUPABASE_KEY = 'sb_publishable_mp_8iWa9tXrRGVg42jq-Rw_JO1pKtUT'
const DEVICE_NAME = 'Amazfit Bip 6'

class NetError extends Error {}

async function rpc(fn, args) {
  let res
  try {
    res = await fetch({
      url: `${SUPABASE_URL}/rest/v1/rpc/${fn}`,
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {})
    })
  } catch (e) {
    throw new NetError('Sem internet no celular')
  }
  let body = res.body
  if (typeof body === 'string') {
    try {
      body = body ? JSON.parse(body) : null
    } catch (e) {}
  }
  if (res.status >= 500 || !res.status) throw new NetError('Servidor fora do ar')
  if (res.status >= 400) {
    const err = new Error((body && body.message) || `Erro ${res.status}`)
    err.code = body && body.code
    throw err
  }
  return body
}

const token = () => settingsLib.getItem('token')
const disconnected = (e) => e && (e.code === '28000' || /relogio_desconectado/.test(e.message))

function saveStatus(extra) {
  settingsLib.setItem('status', JSON.stringify({ paired: !!token(), name: settingsLib.getItem('name') || '', at: Date.now(), ...extra }))
}

function logout() {
  settingsLib.removeItem('token')
  settingsLib.removeItem('name')
  saveStatus({ paired: false })
}

async function sync({ ops = [], day }) {
  if (!token()) return { paired: false, done: ops.length }
  let done = 0
  const errors = []
  try {
    for (const op of ops) {
      try {
        await rpc('watch_checkin', { p_token: token(), p_goal: op.goal, p_day: op.day, p_value: op.value, p_add: !!op.add })
      } catch (e) {
        if (e instanceof NetError || disconnected(e)) throw e
        errors.push(e.message) // regra do banco recusou (ex.: meta pede foto): descarta e segue
      }
      done++
    }
    const today = await rpc('watch_today', { p_token: token(), p_day: day })
    if (today && today.name) settingsLib.setItem('name', today.name)
    if (today && Array.isArray(today.goals)) {
      const list = JSON.stringify(today.goals.map((g) => ({ id: g.id, title: g.title, color: g.color })))
      if (settingsLib.getItem('goals') !== list) settingsLib.setItem('goals', list)
      const hidden = readJson('hidden', [])
      today.goals = today.goals.filter((g) => !hidden.includes(g.id))
    }
    saveStatus({ lastSync: Date.now() })
    return { done, errors, today }
  } catch (e) {
    if (disconnected(e)) {
      logout()
      return { paired: false, done: ops.length }
    }
    return { done, errors, offline: true, message: e.message }
  }
}

async function pairStart() {
  const res = await rpc('watch_pair_start', { p_device: DEVICE_NAME })
  settingsLib.setItem('pending', res.secret)
  return { code: res.code, expiresIn: res.expires_in }
}

async function pairCheck() {
  const secret = settingsLib.getItem('pending')
  if (!secret) return { status: 'expired' }
  const res = await rpc('watch_pair_claim', { p_secret: secret })
  if (res.status === 'ok') {
    settingsLib.setItem('token', secret)
    settingsLib.setItem('name', res.name || '')
    settingsLib.removeItem('pending')
    saveStatus({ lastSync: Date.now() })
  } else if (res.status === 'expired') {
    settingsLib.removeItem('pending')
  }
  return { status: res.status, name: res.name }
}

async function disconnect() {
  const t = token()
  logout()
  if (t) await rpc('watch_disconnect', { p_token: t }).catch(() => {})
}

function readJson(key, fallback) {
  try {
    const v = settingsLib.getItem(key)
    return v ? JSON.parse(v) : fallback
  } catch (e) {
    return fallback
  }
}

// Ajustes do relógio escolhidos no app Zepp (tela de ajustes grava "prefs").
const prefs = () => readJson('prefs', {})

// Linha a partir da qual o toque funciona no relógio (ajuste no app Zepp): 279 por padrão, 0 = tela inteira.
const touchTop = () => {
  const v = settingsLib.getItem('touchTop')
  return v === '0' ? 0 : 279
}

const handlers = {
  SYNC: (params) => sync(params).then((r) => ({ ...r, touchTop: touchTop(), prefs: prefs() })),
  PAIR_START: pairStart,
  PAIR_CHECK: pairCheck,
  DISCONNECT: disconnect
}

AppSideService(
  BaseSideService({
    onInit() {
      saveStatus()
    },

    onRequest(req, res) {
      const handler = handlers[req.method]
      if (!handler) return // deixa os plugins da ZML responderem o que é deles
      Promise.resolve(handler(req.params || {}))
        .then((data) => res(null, data || {}))
        .catch((e) => res({ message: e.message || 'Erro', offline: e instanceof NetError }))
    },

    // A tela de ajustes (no app Zepp) pede para desconectar gravando "action".
    onSettingsChange({ key, newValue }) {
      if (key === 'touchTop') this.call({ method: 'SCREEN', touchTop: touchTop() })
      if (key === 'prefs' || key === 'hidden') this.call({ method: 'PREFS', prefs: prefs() })
      if (key === 'action' && newValue === 'disconnect') {
        settingsLib.removeItem('action')
        disconnect().then(() => this.call({ method: 'DISCONNECTED' }))
      }
    },

    onRun() {},
    onDestroy() {}
  })
)
