import { useState } from 'react'
import { ChevronRight, Lock } from 'lucide-react'
import { useAuth } from '../auth'
import { authError } from '../lib/authErrors'
import { notify } from '../lib/notice'
import BottomSheet from './BottomSheet'
import PasswordField from './PasswordField'

const BLANK = { current: '', next: '', again: '' }

export default function AccountCard() {
  const { user, checkPassword, setPassword, sendReset } = useAuth()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(BLANK)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const providers = user?.app_metadata?.providers || [user?.app_metadata?.provider || 'email']
  const hasPassword = providers.includes('email')
  const set = (k) => (v) => setForm({ ...form, [k]: v })
  const close = () => {
    setOpen(false)
    setForm(BLANK)
    setError('')
  }

  async function submit(e) {
    e.preventDefault()
    if (form.next.length < 6) return setError('A senha precisa ter pelo menos 6 caracteres.')
    if (form.next !== form.again) return setError('As duas senhas novas não são iguais.')
    setSaving(true)
    setError('')
    if (hasPassword) {
      const { error } = await checkPassword(form.current)
      if (error) {
        setSaving(false)
        return setError(error.message === 'Invalid login credentials' ? 'A senha atual não confere.' : authError(error.message))
      }
    }
    const { error } = await setPassword(form.next)
    setSaving(false)
    if (error) return setError(authError(error.message))
    close()
    notify(hasPassword ? 'Senha trocada.' : 'Senha criada. Agora você também entra com e-mail e senha.')
  }

  async function mailLink() {
    const { error } = await sendReset(user.email)
    if (error) return setError(authError(error.message))
    close()
    notify(`Mandamos um link para ${user.email}.`)
  }

  return (
    <section className="card settings-card">
      <h2 className="card-title">Conta</h2>
      {user?.email && (
        <div className="account-email">
          <span className="muted small">E-mail</span>
          <b>{user.email}</b>
        </div>
      )}
      <button type="button" className="account-row" onClick={() => setOpen(true)}>
        <span className="account-icon" aria-hidden="true">
          <Lock size={18} />
        </span>
        <span className="grow">
          <b>{hasPassword ? 'Trocar senha' : 'Criar senha'}</b>
          <small className="muted">{hasPassword ? 'Pede a senha atual antes' : 'Para entrar também com e-mail e senha'}</small>
        </span>
        <ChevronRight size={20} aria-hidden="true" className="muted" />
      </button>
      <BottomSheet open={open} onClose={close} title={hasPassword ? 'Trocar senha' : 'Criar senha'}>
        <form className="sheet-form" onSubmit={submit}>
          {hasPassword && (
            <label>
              Senha atual
              <PasswordField value={form.current} onChange={set('current')} />
            </label>
          )}
          <label>
            Nova senha
            <PasswordField value={form.next} onChange={set('next')} autoComplete="new-password" />
            <span className="muted small">Mínimo de 6 caracteres.</span>
          </label>
          <label>
            Repita a nova senha
            <PasswordField value={form.again} onChange={set('again')} autoComplete="new-password" invalid={form.again && form.again !== form.next} />
          </label>
          {error && <div className="error" role="alert">{error}</div>}
          <button className="btn primary big" disabled={saving}>
            {saving ? 'Salvando…' : 'Salvar nova senha'}
          </button>
          {hasPassword && user?.email && (
            <p className="muted small center-text">
              Não lembra a atual?{' '}
              <button type="button" className="link-btn inline-link" onClick={mailLink}>
                Receber link por e-mail
              </button>
            </p>
          )}
        </form>
      </BottomSheet>
    </section>
  )
}
