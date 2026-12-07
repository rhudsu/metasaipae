import { readCache } from './cache'

const LOCAL = 'local:'
let dbp

function db() {
  return (dbp ||= new Promise((resolve, reject) => {
    const r = indexedDB.open('metas-fotos', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('fotos')
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  }))
}

function run(mode, fn) {
  return db().then(
    (d) =>
      new Promise((resolve, reject) => {
        const t = d.transaction('fotos', mode)
        const req = fn(t.objectStore('fotos'))
        t.oncomplete = () => resolve(req.result)
        t.onerror = () => reject(t.error)
      })
  )
}

export const isLocal = (url) => typeof url === 'string' && url.startsWith(LOCAL)
export const localKey = (url) => url.slice(LOCAL.length)
export const getBlob = (key) => run('readonly', (s) => s.get(key))
export const deleteBlob = (key) => run('readwrite', (s) => s.delete(key))

export async function keepLocal(blob) {
  const key = crypto.randomUUID()
  await run('readwrite', (s) => s.put(blob, key))
  return LOCAL + key
}

export async function displayUrl(url) {
  if (!isLocal(url)) return url
  const key = localKey(url)
  const sent = readCache(`up:${key}`)
  if (sent) return sent
  const blob = await getBlob(key).catch(() => null)
  return blob ? URL.createObjectURL(blob) : null
}
