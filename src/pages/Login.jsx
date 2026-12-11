import InstallApp from '../components/InstallApp'
import PasswordField from '../components/PasswordField'
import { ArrowLeft, KeyRound, Mail } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '../auth'
import { authError } from '../lib/authErrors'
import Signup from './Signup'

const WAIT = 60

export default function Login({ invited }) {
  const { signInEmail, signInGoogle, sendReset, emailTaken } = useAuth()
  const [mode, setMode] = useState('entrar')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [wait, setWait] = useState(0)
  const [step2, setStep2] = useState(false)
  const signup = mode === 'criar'
  const set = (k) => (e) => {
    setForm({ ...form, [k]: e.target.value })
    if (error) setError('')
  }
  const go = (m) => {
    setMode(m)
    setError('')
    setInfo('')
  }

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  async function google() {
    setError('')
    setLoading(true)
    const { error } = await signInGoogle()
    if (error) {
      setError(authError(error.message))
      setLoading(false)
    }
  }

  async function submit(e) {
    e.preventDefault()
    if (signup) {
      if (!/\S+@\S+\.\S+/.test(form.email.trim())) return setError('Confira o e-mail.')
      if (!form.name.trim()) return
      setError('')
      setLoading(true)
      const taken = await emailTaken(form.email.trim())
      setLoading(false)
      if (taken) return setError('taken')
      return setStep2(true)
    }
    setLoading(true)
    setError('')
    setInfo('')
    const email = form.email.trim()
    const { error } = await signInEmail(email, form.password)
    setLoading(false)
    if (error) return setError(authError(error.message))
  }

  async function reset(e) {
    e?.preventDefault()
    setLoading(true)
    setError('')
    const { error } = await sendReset(form.email.trim())
    setLoading(false)
    if (error) return setError(authError(error.message))
    setWait(WAIT)
    setMode('enviado')
  }

  if (mode === 'esqueci' || mode === 'enviado') {
    const sent = mode === 'enviado'
    return (
      <div className="login recover">
        <button type="button" className="back-btn" aria-label="Voltar" onClick={() => go(sent ? 'esqueci' : 'entrar')}>
          <ArrowLeft size={24} aria-hidden="true" />
        </button>
        <span className={`recover-icon${sent ? ' sent' : ''}`} aria-hidden="true">
          {sent ? <Mail size={32} /> : <KeyRound size={30} />}
        </span>
        <h1>{sent ? 'Confira seu e-mail' : 'Esqueceu a senha?'}</h1>
        {sent ? (
          <>
            <p className="muted">
              Mandamos um link para <b className="text">{form.email.trim()}</b>. Abra pelo celular para criar a senha nova. O link vale por 1 hora.
            </p>
            <div className="card recover-hint muted small">Não chegou? Olhe a caixa de spam ou Promoções. Pode levar uns minutos.</div>
            {error && <div className="error" role="alert">{error}</div>}
            <div className="recover-actions">
              <button type="button" className="btn big" disabled={wait > 0 || loading} onClick={reset}>
                {wait > 0 ? `Reenviar em ${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, '0')}` : loading ? 'Enviando…' : 'Reenviar link'}
              </button>
              <button type="button" className="btn primary big" onClick={() => go('entrar')}>
                Voltar para entrar
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="muted">Sem problema. Digite o e-mail da sua conta e mandamos um link para você criar uma senha nova.</p>
            <form className="form login-form" onSubmit={reset}>
              <label>
                E-mail
                <input required autoFocus type="email" autoComplete="email" inputMode="email" value={form.email} onChange={set('email')} />
              </label>
              {error && <div className="error" role="alert">{error}</div>}
              <button className="btn primary big" disabled={loading}>
                {loading ? 'Enviando…' : 'Enviar link'}
              </button>
            </form>
            <p className="muted small">
              Lembrou?{' '}
              <button type="button" className="link-btn" onClick={() => go('entrar')}>
                Voltar para entrar
              </button>
            </p>
          </>
        )}
      </div>
    )
  }

  if (signup && step2) return <Signup name={form.name} email={form.email} onBack={() => setStep2(false)} />

  return (
    <div className="login">
      <img src="/icon-192.png" alt="" width="88" height="88" />
      <h1>Metas com Amigos</h1>
      <p className="muted">
        Defina metas, marque seus dias e acompanhe a evolução da galera.
        {invited && ' Entre para aceitar o convite do seu grupo.'}
      </p>

      <button type="button" className="btn big google-btn" onClick={google} disabled={loading}>
        <GoogleMark />
        Continuar com Google
      </button>
      <div className="login-or" aria-hidden="true">
        <span>ou com seu e-mail</span>
      </div>

      <div className="segmented login-tabs" role="group" aria-label="Entrar ou criar conta">
        <button type="button" aria-pressed={!signup} className={!signup ? 'on' : ''} onClick={() => go('entrar')}>
          Entrar
        </button>
        <button type="button" aria-pressed={signup} className={signup ? 'on' : ''} onClick={() => go('criar')}>
          Criar conta
        </button>
      </div>

      <form className="form login-form" onSubmit={submit}>
        {signup ? (
          <>
            <label>
              Como seus amigos te chamam?
              <input autoFocus autoComplete="name" maxLength={60} value={form.name} onChange={set('name')} placeholder="Seu nome" />
            </label>
            <label>
              E-mail
              <input type="email" autoComplete="email" inputMode="email" value={form.email} onChange={set('email')} placeholder="voce@exemplo.com" />
            </label>
            {error === 'taken' ? (
              <div className="error" role="alert">
                Já existe uma conta com esse e-mail.{' '}
                <button type="button" className="link-btn inline-link" onClick={() => go('entrar')}>
                  Entrar com ele
                </button>
              </div>
            ) : (
              error && (
                <div className="error" role="alert">
                  {error}
                </div>
              )
            )}
            <button className="btn primary big" disabled={loading || !form.name.trim() || !form.email.trim()}>
              {loading ? 'Conferindo…' : 'Continuar'}
            </button>
          </>
        ) : (
          <>
            <label>
              E-mail
              <input required type="email" autoComplete="email" inputMode="email" value={form.email} onChange={set('email')} />
            </label>
            <label>
              Senha
              <PasswordField value={form.password} onChange={(v) => setForm({ ...form, password: v })} autoComplete="current-password" />
            </label>
            <button type="button" className="link-btn forgot-link" onClick={() => go('esqueci')}>
              Esqueci minha senha
            </button>
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
            {info && <div className="notice" role="status">{info}</div>}
            <button className="btn primary big" disabled={loading}>
              {loading ? 'Aguarde…' : 'Entrar'}
            </button>
          </>
        )}
      </form>

      <InstallApp />
      <p className="muted small legal-links">
        <a href="/termos">Termos de Uso</a> · <a href="/privacidade">Privacidade</a>
      </p>
    </div>
  )
}

function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

