import { useEffect, useState } from 'react'
import { AlertCircle, Check, CloudOff } from 'lucide-react'
import { OFFLINE_QUEUED, notify, onNotice } from '../lib/notice'
import { onQueued } from '../lib/outbox'

export default function Toasts() {
  const [items, setItems] = useState([])

  useEffect(() => {
    const offQueued = onQueued(() => notify(OFFLINE_QUEUED, 'offline'))
    const off = onNotice((n) => {
      setItems((list) => [...list.slice(-1), n])
      setTimeout(() => setItems((list) => list.filter((x) => x.id !== n.id)), 3500)
    })
    return () => {
      off()
      offQueued()
    }
  }, [])

  return (
    <div className="toasts" role="status" aria-live="polite">
      {items.map((n) => (
        <div key={n.id} className={`toast ${n.kind}`}>
          {n.kind === 'error' ? <AlertCircle size={16} aria-hidden="true" /> : n.kind === 'ok' ? <Check size={16} aria-hidden="true" /> : <CloudOff size={16} aria-hidden="true" />}
          <span>{n.text}</span>
        </div>
      ))}
    </div>
  )
}
