import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export default function PasswordField({ value, onChange, autoComplete = 'current-password', autoFocus, invalid }) {
  const [show, setShow] = useState(false)
  return (
    <span className="pass-field">
      <input
        required
        type={show ? 'text' : 'password'}
        minLength={6}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        aria-invalid={invalid || undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button type="button" className="icon-btn" aria-label={show ? 'Esconder senha' : 'Mostrar senha'} onClick={() => setShow(!show)}>
        {show ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </span>
  )
}
