const CACHE = 'metas-v5'
const IMAGES = 'metas-img-v1'
const IMAGE_LIMIT = 400

self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/manifest.webmanifest', '/icon-192.png'])).catch(() => {}))
})

self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== IMAGES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
)

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))
}

async function networkFirst(req, fallbackKey) {
  const cache = await caches.open(CACHE)
  try {
    const res = await Promise.race([fetch(req), timeout(4000)])
    if (res.ok) cache.put(fallbackKey || req, res.clone())
    return res
  } catch {
    return (await cache.match(fallbackKey || req)) || (await cache.match('/')) || Response.error()
  }
}

async function cacheFirst(req, name, limit, cors) {
  const cache = await caches.open(name)
  const hit = await cache.match(req, { ignoreVary: true })
  if (hit) return hit
  const res = cors ? await fetch(req.url, { mode: 'cors', credentials: 'omit' }).catch(() => fetch(req)) : await fetch(req)
  if (res.ok || res.type === 'opaque') {
    cache.put(req, res.clone())
    if (limit) cache.keys().then((keys) => keys.length > limit && Promise.all(keys.slice(0, keys.length - limit).map((k) => cache.delete(k))))
  }
  return res
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') return e.respondWith(networkFirst(req, '/'))
    if (url.pathname.startsWith('/assets/')) return e.respondWith(cacheFirst(req, CACHE))
    return e.respondWith(networkFirst(req))
  }
  if (url.hostname.endsWith('.supabase.co') && url.pathname.startsWith('/storage/v1/object/public/')) {
    e.respondWith(cacheFirst(req, IMAGES, IMAGE_LIMIT, true).catch(() => Response.error()))
  }
})

self.addEventListener('push', (e) => {
  let msg = {}
  try {
    msg = e.data ? e.data.json() : {}
  } catch {
    msg = { body: e.data?.text() }
  }
  e.waitUntil(
    self.registration.showNotification(msg.title || 'Metas com Amigos', {
      body: msg.body || '',
      tag: msg.tag,
      renotify: !!msg.tag,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: msg.url || '/' },
    })
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.startsWith(self.location.origin))
      if (open) return open.focus().then((c) => c.navigate?.(url) || c)
      return self.clients.openWindow(url)
    })
  )
})
