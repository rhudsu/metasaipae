import { isNetworkError, readCache, writeCache } from './cache'
import { notify } from './notice'

const KEY = 'outbox'
const executors = {}
const listeners = new Set()
const queuedListeners = new Set()
let flushing = false
let lastError = null

const load = () => readCache(KEY) || []
const store = (list) => {
  writeCache(KEY, list)
  emit()
}

function emit() {
  const s = status()
  listeners.forEach((fn) => fn(s))
}

export function status() {
  return { pending: load().length, flushing, online: navigator.onLine !== false, lastError }
}

export function subscribe(fn) {
  listeners.add(fn)
  fn(status())
  return () => listeners.delete(fn)
}

export function onQueued(fn) {
  queuedListeners.add(fn)
  return () => queuedListeners.delete(fn)
}

export function pendingOps(name) {
  return load().filter((op) => !name || op.name === name)
}

export function queueable(name, fn) {
  executors[name] = fn
  return async (...args) => {
    if (navigator.onLine !== false && !load().length) {
      try {
        return await fn(...args)
      } catch (e) {
        if (!isNetworkError(e)) throw e
      }
    }
    store([...load(), { name, args: JSON.parse(JSON.stringify(args)), at: Date.now() }])
    queuedListeners.forEach((fn) => fn(name))
    if (navigator.onLine !== false) setTimeout(flush, 0)
    return null
  }
}

export async function flush() {
  if (flushing || navigator.onLine === false) return
  let list = load()
  if (!list.length) return
  flushing = true
  emit()
  try {
    while (list.length) {
      const op = list[0]
      try {
        await executors[op.name]?.(...op.args)
        lastError = null
      } catch (e) {
        if (isNetworkError(e)) break
        lastError = e.message
        notify(`Um registro feito sem internet não foi aceito: ${e.message}`, 'error')
      }
      list = load().slice(1)
      store(list)
    }
  } finally {
    flushing = false
    emit()
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    emit()
    flush()
  })
  window.addEventListener('offline', emit)
  setTimeout(flush, 1500)
  setInterval(() => load().length && flush(), 30000)
}
