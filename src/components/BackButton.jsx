import { ChevronLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

export default function BackButton({ to }) {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      className="back-btn"
      aria-label="Voltar"
      onClick={() => (to ? navigate(to) : window.history.length > 1 ? navigate(-1) : navigate('/'))}
    >
      <ChevronLeft size={24} aria-hidden="true" />
    </button>
  )
}
