import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { fail } from '../lib/notice'

export default function Welcome() {
  const { user, profile, finishSignup, signOut } = useAuth()
  const meta = user?.user_metadata || {}
  const [name, setName] = useState(meta.full_name || meta.name || profile?.name || '')
  const [saving, setSaving] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const avatar = profile?.avatar_url || meta.avatar_url || meta.picture
  const email = user?.email

  async function submit(e) {
    e.preventDefault()
    const n = name.trim().slice(0, 60)
    if (!n) return
    setSaving(true)
    setError('')
    try {
      await finishSignup(n)
      if (location.pathname === '/boas-vindas') navigate('/', { replace: true })
    } catch (err) {
      fail(err, setError)
      setSaving(false)
    }
  }

  return (
    <div className="login welcome">
      {avatar ? <img src={avatar} alt="" width="88" height="88" className="welcome-avatar" referrerPolicy="no-referrer" /> : <img src="/icon-192.png" alt="" width="88" height="88" />}
      <h1>Quase lá!</h1>
      <p className="muted">
        Entrando com o Google{email ? <> como <b className="text">{email}</b></> : null}. Só falta dizer como seus amigos te chamam.
      </p>
      <form className="form login-form" onSubmit={submit}>
        <label>
          Seu nome
          <input required autoFocus autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Como seus amigos te chamam" />
        </label>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <button className="btn primary big" disabled={saving || !name.trim()}>
          {saving ? 'Criando…' : 'Criar conta'}
        </button>
      </form>
      <p className="muted small">
        Não é você?{' '}
        <button type="button" className="link-btn" onClick={signOut}>
          Usar outra conta
        </button>
      </p>
    </div>
  )
}
