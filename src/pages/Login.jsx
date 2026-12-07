import InstallApp from '../components/InstallApp'
import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../auth'

const GOOGLE = import.meta.env.VITE_GOOGLE_LOGIN === 'true'

const ERRORS = {
  'Invalid login credentials': 'E-mail ou senha incorretos.',
  'User already registered': 'Já existe uma conta com esse e-mail. Use "Entrar".',
  'Email not confirmed': 'Confirme seu e-mail pelo link que enviamos antes de entrar.',
}

function translate(msg) {
  if (ERRORS[msg]) return ERRORS[msg]
  if (/at least 6/i.test(msg)) return 'A senha precisa ter pelo menos 6 caracteres.'
  if (/rate limit/i.test(msg)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.'
  return msg
}

export default function Login({ invited }) {
  const { signInEmail, signUpEmail, signInGoogle } = useAuth()
  const [mode, setMode] = useState('entrar')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [loading, setLoading] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const signup = mode === 'criar'
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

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
    if (error) return setError(translate(error.message))
    if (signup && !data.session) setInfo('Conta criada! Abra o link que enviamos para o seu e-mail para confirmar e depois entre.')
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
        <button type="button" aria-pressed={!signup} className={!signup ? 'on' : ''} onClick={() => setMode('entrar')}>
          Entrar
        </button>
        <button type="button" aria-pressed={signup} className={signup ? 'on' : ''} onClick={() => setMode('criar')}>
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
          <span className="pass-field">
            <input
              required
              type={showPass ? 'text' : 'password'}
              minLength={6}
              autoComplete={signup ? 'new-password' : 'current-password'}
              value={form.password}
              onChange={set('password')}
            />
            <button type="button" className="icon-btn" aria-label={showPass ? 'Esconder senha' : 'Mostrar senha'} onClick={() => setShowPass(!showPass)}>
              {showPass ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </span>
          {signup && <span className="muted small">Mínimo de 6 caracteres.</span>}
        </label>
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
