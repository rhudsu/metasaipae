// Conversa com o app Android "Metas" no celular pelo @system.interconnect da Xiaomi.
// Pedido: { id, method, params }, enviado como { data: { frame: '<json>' } } (texto puro não chega ao celular).
// Resposta: { id, ok, data } ou { id, error, offline }. Respostas grandes chegam em partes: { id, part, total, chunk }.

let mod = null
let conn = null
let seq = 0
const waiting = {}
const parts = {}
const listeners = []

export const state = { open: false, apk: '', error: '' }

export function useModule(m) {
  mod = m
  conn = null
}

function connection() {
  if (conn) return conn
  if (!mod) mod = require('@system.interconnect')
  conn = mod.instance()
  if (!conn) return null
  conn.onmessage = (res) => receive(res && res.data !== undefined ? res.data : res)
  conn.onopen = () => {
    state.open = true
    state.error = ''
    emit()
  }
  conn.onclose = () => {
    state.open = false
    emit()
  }
  conn.onerror = (res) => {
    state.error = String((res && (res.data || res.code)) || 'erro')
    emit()
  }
  return conn
}

// O serviço de interconexão pode ficar pronto depois do app: cada tela chama reopen() no onShow.
export function reopen() {
  conn = null
  connection()
  try {
    if (conn && typeof conn.getApkStatus === 'function') state.apk = String(conn.getApkStatus())
  } catch (e) {}
}

export function onChange(fn) {
  listeners.push(fn)
  return () => listeners.splice(listeners.indexOf(fn), 1)
}

function emit() {
  for (const fn of listeners.slice()) fn(state)
}

export function receive(raw) {
  let msg = raw
  if (typeof raw === 'string') {
    try {
      msg = JSON.parse(raw)
    } catch (e) {
      return
    }
  }
  if (!msg || msg.id == null) return
  state.open = true
  if (msg.total) {
    const buf = parts[msg.id] || (parts[msg.id] = [])
    buf[msg.part] = msg.chunk
    if (buf.filter((c) => c != null).length < msg.total) return
    delete parts[msg.id]
    return receive(buf.join(''))
  }
  const w = waiting[msg.id]
  if (!w) return
  delete waiting[msg.id]
  clearTimeout(w.timer)
  if (msg.error) {
    const e = new Error(msg.error)
    e.offline = !!msg.offline
    w.reject(e)
  } else w.resolve(msg.data || {})
}

export function request(method, params, timeout = 25000) {
  return new Promise((resolve, reject) => {
    const c = connection()
    if (!c) {
      const e = new Error('Sem conexão com o celular')
      e.offline = true
      return reject(e)
    }
    const id = `${Date.now().toString(36)}${(seq++).toString(36)}`
    const fail = (text) => {
      if (!waiting[id]) return
      clearTimeout(waiting[id].timer)
      delete waiting[id]
      delete parts[id]
      const e = new Error(text)
      e.offline = true
      reject(e)
    }
    waiting[id] = { resolve, reject, timer: setTimeout(() => fail('O celular não respondeu'), timeout) }
    c.send({
      data: { frame: JSON.stringify({ id, method, params: params || {} }) },
      fail: () => fail('Sem conexão com o celular')
    })
  })
}
