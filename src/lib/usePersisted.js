import { useCallback, useState } from 'react'
import { readCache, writeCache } from './cache'

export function usePersisted(key, fallback) {
  const [state, setState] = useState(() => ({ key, v: readCache(key) ?? fallback }))
  let cur = state
  if (state.key !== key) {
    cur = { key, v: readCache(key) ?? fallback }
    setState(cur)
  }
  const set = useCallback(
    (upd) =>
      setState((st) => {
        const v = typeof upd === 'function' ? upd(st.v) : upd
        if (v != null) writeCache(st.key, v)
        return { key: st.key, v }
      }),
    []
  )
  return [cur.v, set]
}

export const quiet = (setError, hasData) => (e) => (e?.network && hasData ? null : setError(e?.message || String(e)))
