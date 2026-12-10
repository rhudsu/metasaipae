import { useState } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { useAuth } from '../auth'
import { authError } from '../lib/authErrors'
import PasswordField from '../components/PasswordField'

export default function Signup({ name, email, onBack }) {
  const { signUpEmail } = useAuth()
  const [pass, setPass] = useState('')
  const [again, setAgain] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const long = pass.length >= 6
  const same = !!again && pass === again

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!long) return setError('A senha precisa ter pelo menos 6 caracteres.')
    if (!same) return setError('As duas senhas não são iguais.')
    setLoading(true)
    const { data, error } = await signUpEmail(name.trim(), email.trim(), pass)
    setLoading(false)
    if (error) return setError(authError(error.message))
    if (!data.session) setInfo('Conta criada! Abra o link que enviamos para o seu e-mail para confirmar e depois entre.')
  }

  return (
    <div className="login recover signup">
      <button type="button" className="back-btn" aria-label="Voltar" onClick={onBack}>
        <ArrowLeft size={24} aria-hidden="true" />
      </button>
      <div className="signup-steps" aria-label="Passo 2 de 2">
        <span className="on" />
        <span className="on" />
      </div>
      <p className="muted small signup-count">Passo 2 de 2</p>
      <h1>Prazer, {name.trim().split(' ')[0]}! Agora crie uma senha</h1>
      <p className="muted">
        Para entrar com <b className="text">{email.trim()}</b>.
      </p>

      <form className="form login-form" onSubmit={submit} noValidate>
        <label>
          Senha
          <PasswordField value={pass} onChange={setPass} autoComplete="new-password" autoFocus />
        </label>
        <ul className="pass-rules">
          <li className={long ? 'ok' : ''}>
            <Check size={16} aria-hidden="true" /> Pelo menos 6 caracteres
          </li>
        </ul>
        <label>
          Repita a senha
          <PasswordField value={again} onChange={setAgain} autoComplete="new-password" invalid={again && !same} />
        </label>
        {again && (
          <ul className="pass-rules">
            <li className={same ? 'ok' : ''}>
              <Check size={16} aria-hidden="true" /> {same ? 'As duas são iguais' : 'Ainda diferentes'}
            </li>
          </ul>
        )}
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        {info && <div className="notice" role="status">{info}</div>}
        <button className="btn primary big" disabled={loading}>
          {loading ? 'Criando…' : 'Criar conta'}
        </button>
      </form>
    </div>
  )
}
