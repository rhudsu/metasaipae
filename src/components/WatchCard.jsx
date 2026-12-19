import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Watch } from 'lucide-react'
import { confirmWatch, disconnectWatch, getWatches } from '../lib/api'
import { timeAgo } from '../lib/dates'
import { fail, notify } from '../lib/notice'
import { BAND_SCREEN, inAndroidApp } from '../lib/install'
import { useConfirm } from './Confirm'
import WatchPrefs from './WatchPrefs'

const lastUse = (w) => {
  if (!w.last_used_at) return 'Ainda não sincronizou'
  const t = timeAgo(w.last_used_at)
  return t === 'agora' ? 'Sincronizou agora' : `Sincronizou há ${t}`
}

// Conecta um relógio Amazfit (Zepp OS): o relógio mostra 6 dígitos e a pessoa digita aqui.
export default function WatchCard({ userId }) {
  const confirm = useConfirm()
  // Os widgets do app Android abrem esta tela com o código pronto: falta só a pessoa confirmar.
  const [params, setParams] = useSearchParams()
  const [fromWidget] = useState(() => (params.get('widget') || '').replace(/\D/g, '').slice(0, 6))
  const [code, setCode] = useState(fromWidget)
  const card = useRef(null)
  const [busy, setBusy] = useState(false)
  const [watches, setWatches] = useState([])

  const load = () => getWatches(userId).then((w) => setWatches(w || [])).catch(() => {})
  useEffect(() => {
    load()
  }, [userId])
  useEffect(() => {
    if (fromWidget) card.current?.scrollIntoView({ block: 'center' })
  }, [])

  async function submit(e) {
    e.preventDefault()
    const digits = code.replace(/\D/g, '')
    if (digits.length !== 6) return notify('Digite os 6 números que aparecem no relógio.', 'error')
    setBusy(true)
    try {
      const res = await confirmWatch(digits)
      setCode('')
      if (fromWidget) setParams({}, { replace: true })
      notify(`${res?.device_name || 'Relógio'} conectado. Em alguns segundos as metas aparecem nele.`, 'info')
      setTimeout(load, 4000)
    } catch (err) {
      fail(err)
    } finally {
      setBusy(false)
    }
  }

  async function remove(w) {
    if (!(await confirm({ title: 'Desconectar relógio?', message: 'Ele para de ver e marcar suas metas até ser conectado de novo.', confirmLabel: 'Desconectar', danger: true }))) return
    try {
      await disconnectWatch(w.id)
      setWatches((list) => list.filter((x) => x.id !== w.id))
    } catch (err) {
      fail(err)
    }
  }

  return (
    <section ref={card} className="card settings-card">
      <h2 className="card-title">Relógio</h2>
      <small className="muted">
        No Amazfit ou na Mi Band, abra o app Metas e toque em Conectar. Digite aqui o código que aparecer na tela do relógio.
      </small>
      {fromWidget && code === fromWidget && <p className="small">Confira se o código é o mesmo da tela anterior e toque em Conectar para ligar os widgets.</p>}
      {inAndroidApp() && (
        <div className="push-row">
          <span>
            Mi Band
            <small className="muted">Ligue a pulseira a este celular.</small>
          </span>
          <a className="btn small" href={BAND_SCREEN}>
            Abrir
          </a>
        </div>
      )}
      <form className="watch-pair" onSubmit={submit}>
        <input
          aria-label="Código do relógio"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          placeholder="000 000"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <button type="submit" className="btn primary" disabled={busy}>
          Conectar
        </button>
      </form>
      {watches.map((w) => (
        <div key={w.id} className="push-row">
          <span>
            <span className="watch-name">
              <Watch size={16} aria-hidden="true" /> {w.device_name || 'Relógio'}
            </span>
            <small className="muted">{lastUse(w)}</small>
          </span>
          <button type="button" className="btn small" onClick={() => remove(w)}>
            Desconectar
          </button>
        </div>
      ))}
      {watches.length > 0 && <WatchPrefs userId={userId} />}
    </section>
  )
}
