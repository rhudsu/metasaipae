import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import Img from './Img'
import { VideoPlayer } from './PostMedia'

export default function PhotoViewer({ src, alt, kind = 'image', onClose }) {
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
    <div className="photo-viewer" role="dialog" aria-modal="true" aria-label={kind === 'video' ? 'Vídeo em tela cheia' : 'Foto em tela cheia'} onClick={onClose}>
      {kind === 'video' ? (
        <div className="viewer-video" onClick={(e) => e.stopPropagation()}>
          <VideoPlayer src={src} label="Vídeo" autoPlay />
        </div>
      ) : (
        <Img className="viewer-img" src={src} alt={alt} onClick={(e) => e.stopPropagation()} />
      )}
      <button type="button" className="icon-btn viewer-close" aria-label={kind === 'video' ? 'Fechar vídeo' : 'Fechar foto'} onClick={onClose} autoFocus>
        <X size={24} />
      </button>
    </div>,
    document.body
  )
}
