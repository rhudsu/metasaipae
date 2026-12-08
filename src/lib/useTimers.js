import { useEffect, useState } from 'react'
import { onTimers, runningTimers } from './timers'

export function useTimers() {
  const [all, setAll] = useState(runningTimers)
  useEffect(() => onTimers((a) => setAll({ ...a })), [])
  return all
}

export function useNow(active) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 1000)
    const wake = () => setNow(Date.now())
    document.addEventListener('visibilitychange', wake)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [active])
  return now
}
