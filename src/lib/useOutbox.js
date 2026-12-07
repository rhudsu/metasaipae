import { useEffect, useRef, useState } from 'react'
import { status, subscribe } from './outbox'

export function useOutbox(onSynced) {
  const [s, setS] = useState(status)
  const prev = useRef(s.pending)
  const cb = useRef(onSynced)
  cb.current = onSynced
  useEffect(
    () =>
      subscribe((st) => {
        if (prev.current > 0 && st.pending === 0) cb.current?.()
        prev.current = st.pending
        setS(st)
      }),
    []
  )
  return s
}
