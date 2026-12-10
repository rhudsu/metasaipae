import InstallApp from '../components/InstallApp'
import PasswordField from '../components/PasswordField'
import { ArrowLeft, KeyRound, Mail } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '../auth'
import { authError } from '../lib/authErrors'

const GOOGLE = import.meta.env.VITE_GOOGLE_LOGIN === 'true'
const WAIT = 60

export default function Login({ invited }) {
  const { signInEmail, signUpEmail, signInGoogle, sendReset } = useAuth()
  const [mode, setMode] = useState('entrar')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [wait, setWait] = useState(0)
  const signup = mode === 'criar'
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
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

  async function submit(e) {
    e.preventDefault()
    setLoading(true)
    setError('')
    setInfo('')
    const email = form.email.trim()
    const { data, error } = signup
      ? await signUpEmail(form.name.trim(), email, form.password)
      : await signInEmail(email, form.password)
    setLoading(false)
    if (error) return setError(authError(error.message))
    if (signup && !data.session) setInfo('Conta criada! Abra o link que enviamos para o seu e-mail para confirmar e depois entre.')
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
                {wait > 0 ? `Reenviar em 0:${String(wait).padStart(2, '0')}` : loading ? 'Enviando…' : 'Reenviar link'}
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

  return (
    <div className="login">
      <img src="/icon-192.png" alt="" width="88" height="88" />
      <h1>Metas com Amigos</h1>
      <p className="muted">
        Defina metas, marque seus dias e acompanhe a evolução da galera.
        {invited && ' Entre para aceitar o convite do seu grupo.'}
      </p>

      <div className="segmented login-tabs" role="group" aria-label="Entrar ou criar conta">
        <button type="button" aria-pressed={!signup} className={!signup ? 'on' : ''} onClick={() => go('entrar')}>
          Entrar
        </button>
        <button type="button" aria-pressed={signup} className={signup ? 'on' : ''} onClick={() => go('criar')}>
          Criar conta
        </button>
      </div>

      <form className="form login-form" onSubmit={submit}>
        {signup && (
          <label>
            Seu nome
            <input required autoComplete="name" value={form.name} onChange={set('name')} placeholder="Como seus amigos te chamam" />
          </label>
        )}
        <label>
          E-mail
          <input required type="email" autoComplete="email" inputMode="email" value={form.email} onChange={set('email')} />
        </label>
        <label>
          Senha
          <PasswordField value={form.password} onChange={(v) => setForm({ ...form, password: v })} autoComplete={signup ? 'new-password' : 'current-password'} />
          {signup && <span className="muted small">Mínimo de 6 caracteres.</span>}
        </label>
        {!signup && (
          <button type="button" className="link-btn forgot-link" onClick={() => go('esqueci')}>
            Esqueci minha senha
          </button>
        )}
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        {info && <div className="notice" role="status">{info}</div>}
        <button className="btn primary big" disabled={loading}>
          {loading ? 'Aguarde…' : signup ? 'Criar conta' : 'Entrar'}
        </button>
      </form>

      {GOOGLE && (
        <button className="btn big" onClick={signInGoogle}>
          Entrar com Google
        </button>
      )}
      <InstallApp />
    </div>
  )
}
