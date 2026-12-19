import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth'
import { confirmWatch } from '../lib/api'
import { WIDGETS_DONE } from '../lib/install'
import { fail } from '../lib/notice'

// Aberta pelo app Android (ConectarActivity) com o código já no endereço: a pessoa só confirma.
export default function ConnectWidgets() {
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const code = params.get('codigo') || ''
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  async function connect() {
    setBusy(true)
    setError('')
    try {
      await confirmWatch(code)
      setDone(true)
      window.location.href = WIDGETS_DONE
    } catch (e) {
      fail(e, setError)
    } finally {
      setBusy(false)
    }
  }

  if (!/^\d{6}$/.test(code)) return <div className="card empty">Pedido inválido. Toque em Conectar no widget para começar de novo.</div>

  if (done)
    return (
      <div className="card empty" role="status">
        <h2>Widgets conectados</h2>
        <p className="muted">Suas metas aparecem neles em alguns segundos.</p>
        <a className="btn primary big" href={WIDGETS_DONE}>
          Voltar aos widgets
        </a>
      </div>
    )

  return (
    <div className="card empty">
      <h2>Conectar os widgets?</h2>
      <p>
        Eles vão ver e marcar as metas da conta de <strong>{profile?.name || user.email}</strong>.
      </p>
      <p className="muted">Só confirme se você acabou de tocar em Conectar no app Metas deste celular.</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="btn primary big" disabled={busy} onClick={connect}>
        {busy ? 'Conectando…' : 'Conectar'}
      </button>
      <button type="button" className="btn ghost big" onClick={() => navigate('/', { replace: true })}>
        Agora não
      </button>
    </div>
  )
}
