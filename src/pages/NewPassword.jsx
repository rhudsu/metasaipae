import { useState } from 'react'
import { Check } from 'lucide-react'
import { useAuth } from '../auth'
import PasswordField from '../components/PasswordField'
import { authError } from '../lib/authErrors'

function linkProblem() {
  const p = new URLSearchParams(window.location.hash.slice(1) || window.location.search.slice(1))
  return p.get('error_code') || p.get('error') ? authError(p.get('error_description') || 'expired') : ''
}

export default function NewPassword() {
  const { user, setPassword, finishRecovery } = useAuth()
  const [pass, setPass] = useState('')
  const [again, setAgain] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(linkProblem)
  const long = pass.length >= 6
  const same = long && pass === again
  const expired = !!linkProblem()

  async function submit(e) {
    e.preventDefault()
    if (!same) return setError(long ? 'As duas senhas não são iguais.' : 'A senha precisa ter pelo menos 6 caracteres.')
    setSaving(true)
    setError('')
    const { error } = await setPassword(pass)
    setSaving(false)
    if (error) return setError(authError(error.message))
    finishRecovery()
  }

  return (
    <div className="login recover">
      <img src="/icon-192.png" alt="" width="56" height="56" />
      <h1>{expired ? 'Esse link venceu' : 'Crie uma senha nova'}</h1>
      {expired ? (
        <>
          <p className="muted">Os links valem por 1 hora e só funcionam uma vez. Peça outro na tela de entrar.</p>
          <button type="button" className="btn primary big" onClick={finishRecovery}>
            Pedir outro link
          </button>
        </>
      ) : (
        <>
          {user?.email && (
            <p className="muted">
              Para a conta <b className="text">{user.email}</b>. Depois de salvar, você já entra no app.
            </p>
          )}
          <form className="form login-form" onSubmit={submit}>
            <label>
              Nova senha
              <PasswordField value={pass} onChange={setPass} autoComplete="new-password" autoFocus />
            </label>
            <ul className="pass-rules">
              <li className={long ? 'ok' : ''}>
                <Check size={16} aria-hidden="true" /> Pelo menos 6 caracteres
              </li>
            </ul>
            <label>
              Repita a nova senha
              <PasswordField value={again} onChange={setAgain} autoComplete="new-password" invalid={again && !same} />
            </label>
            {again && (
              <ul className="pass-rules">
                <li className={same ? 'ok' : ''}>
                  <Check size={16} aria-hidden="true" /> {same ? 'As duas são iguais' : 'Ainda diferentes'}
                </li>
              </ul>
            )}
            {error && <div className="error" role="alert">{error}</div>}
            <button className="btn primary big" disabled={saving || !user}>
              {saving ? 'Salvando…' : user ? 'Salvar e entrar' : 'Abrindo o link…'}
            </button>
          </form>
        </>
      )}
    </div>
  )
}
