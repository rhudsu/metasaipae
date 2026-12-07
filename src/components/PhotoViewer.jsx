import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import Img from './Img'

export default function PhotoViewer({ src, alt, onClose }) {
  useEffect(() => {
    if (!src) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [src])

  if (!src) return null
  return createPortal(
    <div className="photo-viewer" role="dialog" aria-modal="true" aria-label="Foto em tela cheia" onClick={onClose}>
      <Img className="viewer-img" src={src} alt={alt} onClick={(e) => e.stopPropagation()} />
      <button type="button" className="icon-btn viewer-close" aria-label="Fechar foto" onClick={onClose} autoFocus>
        <X size={24} />
      </button>
    </div>,
    document.body
  )
}
