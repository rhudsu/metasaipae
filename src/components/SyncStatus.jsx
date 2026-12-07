import { useEffect, useRef, useState } from 'react'
import { CloudOff, RefreshCw, CheckCircle2 } from 'lucide-react'
import { flush, subscribe } from '../lib/outbox'

export default function SyncStatus() {
  const [s, setS] = useState({ pending: 0, flushing: false, online: true })
  const [justSynced, setJustSynced] = useState(false)
  const prev = useRef(0)

  useEffect(
    () =>
      subscribe((st) => {
        if (prev.current > 0 && st.pending === 0 && st.online) {
          setJustSynced(true)
          setTimeout(() => setJustSynced(false), 2500)
        }
        prev.current = st.pending
        setS(st)
      }),
    []
  )

  const n = s.pending
  const items = `${n} ${n === 1 ? 'registro' : 'registros'}`
  if (!s.online)
    return (
      <div className="sync-bar offline" role="status">
        <CloudOff size={16} aria-hidden="true" />
        Sem internet · {n ? `${items} para sincronizar` : 'mostrando os dados salvos'}
      </div>
    )
  if (n)
    return (
      <button type="button" className="sync-bar pending" role="status" onClick={flush}>
        <RefreshCw size={16} aria-hidden="true" className={s.flushing ? 'spin' : ''} />
        {s.flushing ? `Sincronizando ${items}…` : `${items} para sincronizar · tocar para tentar`}
      </button>
    )
  if (justSynced)
    return (
      <div className="sync-bar ok" role="status">
        <CheckCircle2 size={16} aria-hidden="true" /> Tudo sincronizado
      </div>
    )
  return null
}
