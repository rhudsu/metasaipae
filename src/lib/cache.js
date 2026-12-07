const PREFIX = 'mc1:'

export function readCache(key) {
  try {
    const v = localStorage.getItem(PREFIX + key)
    return v ? JSON.parse(v) : undefined
  } catch {
    return undefined
  }
}

export function writeCache(key, data) {
  const raw = JSON.stringify(data)
  try {
    localStorage.setItem(PREFIX + key, raw)
  } catch {
    prune()
    try {
      localStorage.setItem(PREFIX + key, raw)
    } catch {}
  }
}

function prune() {
  const keep = ['today:', 'goal:', 'project:', 'outbox', 'up:']
  for (const k of Object.keys(localStorage)) {
    if (k.startsWith(PREFIX) && !keep.some((p) => k.startsWith(PREFIX + p))) localStorage.removeItem(k)
  }
}

export function clearCache() {
  for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX) && k !== PREFIX + 'outbox') localStorage.removeItem(k)
}

export function isNetworkError(e) {
  if (e?.network) return true
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  const m = `${e?.message || ''} ${e?.name || ''}`
  return /failed to fetch|networkerror|load failed|network request failed|fetch failed|AuthRetryableFetchError/i.test(m)
}
