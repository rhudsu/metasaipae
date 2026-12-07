const LIMIT_KEY = 'metas-storage-limit'
export const IMAGE_CACHE = 'metas-img-v1'
export const APP_CACHE = 'metas-v5'
export const DEFAULT_LIMIT = 50 * 1024 * 1024
export const MAX_LIMIT = 50 * 1024 * 1024
const MB = 1024 * 1024

export const isGoalKey = (k) => /^mc1:(today|goal|project|outbox|up:|me:)/.test(k)
const isCacheKey = (k) => k.startsWith('mc1:')

export function getLimit() {
  return Math.min(MAX_LIMIT, Number(localStorage.getItem(LIMIT_KEY)) || DEFAULT_LIMIT)
}

export function setLimit(bytes) {
  localStorage.setItem(LIMIT_KEY, String(Math.round(bytes)))
}

function localSizes() {
  let goals = 0, other = 0
  for (const k of Object.keys(localStorage)) {
    if (!isCacheKey(k)) continue
    const n = (k.length + (localStorage.getItem(k) || '').length) * 2
    if (isGoalKey(k)) goals += n
    else other += n
  }
  return { goals, other }
}

async function cacheEntries(name) {
  if (typeof caches === 'undefined' || !(await caches.has(name))) return []
  const cache = await caches.open(name)
  const keys = await cache.keys()
  return Promise.all(
    keys.map(async (req) => {
      const res = await cache.match(req)
      const len = Number(res?.headers.get('content-length'))
      return { req, size: len || (res && res.type !== 'opaque' ? (await res.clone().blob()).size : 0) }
    })
  )
}

function pendingPhotosSize() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(0)
  return new Promise((resolve) => {
    const r = indexedDB.open('metas-fotos', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('fotos')
    r.onerror = () => resolve(0)
    r.onsuccess = () => {
      let size = 0
      const cur = r.result.transaction('fotos').objectStore('fotos').openCursor()
      cur.onsuccess = () => {
        const c = cur.result
        if (!c) return resolve(size)
        size += c.value?.size || 0
        c.continue()
      }
      cur.onerror = () => resolve(size)
    }
  })
}

export async function measure() {
  const [images, app, pending, est] = await Promise.all([
    cacheEntries(IMAGE_CACHE),
    cacheEntries(APP_CACHE),
    pendingPhotosSize(),
    navigator.storage?.estimate?.().catch(() => null),
  ])
  const local = localSizes()
  const parts = {
    goals: local.goals,
    pending,
    other: local.other,
    images: images.reduce((n, e) => n + e.size, 0),
    app: app.reduce((n, e) => n + e.size, 0),
  }
  const counted = parts.goals + parts.pending + parts.other + parts.images
  return { parts, counted, imagesCount: images.length, usage: est?.usage || null, quota: est?.quota || null }
}

export const minLimit = (parts) => Math.max(MB, Math.ceil((parts.goals + parts.pending) / MB) * MB)

export async function enforceLimit(limit = getLimit()) {
  const { parts } = await measure()
  let over = parts.goals + parts.pending + parts.other + parts.images - limit
  if (over <= 0) return 0
  let freed = 0
  const images = await cacheEntries(IMAGE_CACHE)
  if (images.length) {
    const cache = await caches.open(IMAGE_CACHE)
    for (const e of images) {
      if (over <= 0) break
      await cache.delete(e.req)
      over -= e.size || 0
      freed += e.size || 0
    }
  }
  if (over > 0) {
    for (const k of Object.keys(localStorage)) {
      if (over <= 0) break
      if (!isCacheKey(k) || isGoalKey(k)) continue
      const n = (k.length + (localStorage.getItem(k) || '').length) * 2
      localStorage.removeItem(k)
      over -= n
      freed += n
    }
  }
  return freed
}

export async function freeSpace() {
  if (typeof caches !== 'undefined') await caches.delete(IMAGE_CACHE)
  for (const k of Object.keys(localStorage)) if (isCacheKey(k) && !isGoalKey(k)) localStorage.removeItem(k)
}

export function formatBytes(n) {
  if (n < 1024) return `${n} B`
  if (n < MB) return `${Math.round(n / 1024)} KB`
  return `${(n / MB).toFixed(n < 10 * MB ? 1 : 0).replace('.', ',')} MB`
}

if (typeof window !== 'undefined') {
  setTimeout(() => enforceLimit().catch(() => {}), 5000)
  setInterval(() => enforceLimit().catch(() => {}), 120000)
}
