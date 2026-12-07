import { isNetworkError } from './cache'

export const OFFLINE_SEND = 'Sem internet. Tente de novo quando conectar.'
export const OFFLINE_QUEUED = 'Sem internet. Ficou salvo e vai ser enviado quando conectar.'

const listeners = new Set()
let last = { text: '', at: 0 }

export function notify(text, kind = 'info') {
  const now = Date.now()
  if (text === last.text && now - last.at < 4000) return
  last = { text, at: now }
  listeners.forEach((fn) => fn({ id: now, text, kind }))
}

export function onNotice(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function fail(e, setError) {
  if (isNetworkError(e)) {
    setError?.('')
    notify(OFFLINE_SEND, 'offline')
  } else if (setError) setError(e?.message || String(e))
  else notify(e?.message || String(e), 'error')
}

if (typeof window !== 'undefined')
  window.addEventListener('unhandledrejection', (ev) => {
    if (!isNetworkError(ev.reason)) return
    ev.preventDefault()
    notify(OFFLINE_SEND, 'offline')
  })
