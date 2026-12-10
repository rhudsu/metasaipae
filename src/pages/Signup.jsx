import { useState } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { useAuth } from '../auth'
import { authError } from '../lib/authErrors'
import PasswordField from '../components/PasswordField'

const STEPS = 2

export default function Signup({ onBack }) {
  const { signUpEmail } = useAuth()
  const [step, setStep] = useState(1)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [again, setAgain] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const long = pass.length >= 6
  const same = !!again && pass === again

  const back = () => {
    setError('')
    if (step === 1) onBack()
    else setStep(step - 1)
  }

  async function next(e) {
    e.preventDefault()
    setError('')
    if (step === 1) return name.trim() && setStep(2)
    if (!/\S+@\S+\.\S+/.test(email.trim())) return setError('Confira o e-mail.')
    if (!long) return setError('A senha precisa ter pelo menos 6 caracteres.')
    if (!same) return setError('As duas senhas não são iguais.')
    setLoading(true)
    const { data, error } = await signUpEmail(name.trim(), email.trim(), pass)
    setLoading(false)
    if (error) {
      const msg = authError(error.message)
      return setError(msg)
    }
    if (!data.session) setInfo('Conta criada! Abra o link que enviamos para o seu e-mail para confirmar e depois entre.')
  }

  const titles = ['Como seus amigos te chamam?', `Prazer, ${name.trim().split(' ')[0]}! Agora seu e-mail e uma senha`]

  return (
    <div className="login recover signup">
      <button type="button" className="back-btn" aria-label="Voltar" onClick={back}>
        <ArrowLeft size={24} aria-hidden="true" />
      </button>
      <div className="signup-steps" aria-label={`Passo ${step} de ${STEPS}`}>
        {Array.from({ length: STEPS }, (_, i) => (
          <span key={i} className={i < step ? 'on' : ''} />
        ))}
      </div>
      <p className="muted small signup-count">Passo {step} de {STEPS}</p>
      <h1>{titles[step - 1]}</h1>

      <form className="form login-form" onSubmit={next} noValidate>
        {step === 1 && (
          <label>
            Seu nome
            <input autoFocus autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Ana Souza" />
          </label>
        )}
        {step === 2 && (
          <>
            <label>
              E-mail
              <input autoFocus type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@exemplo.com" />
            </label>
            <label>
              Senha
              <PasswordField value={pass} onChange={setPass} autoComplete="new-password" />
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
          </>
        )}
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        {info && <div className="notice" role="status">{info}</div>}
        <button className="btn primary big" disabled={loading || (step === 1 && !name.trim())}>
          {loading ? 'Criando…' : step === STEPS ? 'Criar conta' : 'Continuar'}
        </button>
      </form>

      {step === 1 && (
        <p className="muted small center-text">
          Já tem conta?{' '}
          <button type="button" className="link-btn" onClick={onBack}>
            Entrar
          </button>
        </p>
      )}
    </div>
  )
}
