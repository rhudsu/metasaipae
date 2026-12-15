import { useEffect, useState } from 'react'
import { displayUrl, isLocal } from '../lib/blobs'
import Img from './Img'

export function Video({ src, className = '', ...rest }) {
  const [url, setUrl] = useState(isLocal(src) ? null : src)

  useEffect(() => {
    if (!isLocal(src)) return setUrl(src)
    let alive = true, made = null
    displayUrl(src).then((u) => {
      if (!alive) return
      if (u?.startsWith('blob:')) made = u
      setUrl(u)
    })
    return () => {
      alive = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [src])

  return url ? <video {...rest} className={className} src={url} /> : <div className={`${className} img-loading`} />
}

export default function PostMedia({ media, alt, onOpen }) {
  if (!media.length) return null
  return (
    <div className={`post-media n${media.length}`}>
      {media.map((m, i) =>
        m.kind === 'video' ? (
          <Video key={m.url} className="post-img post-video" src={m.url} controls playsInline preload="metadata" aria-label={`Vídeo ${i + 1} do post`} />
        ) : (
          <button key={m.url} type="button" className="post-img-btn" onClick={() => onOpen(i)} aria-label={media.length > 1 ? `Abrir foto ${i + 1} em tela cheia` : 'Abrir foto em tela cheia'}>
            <Img className="post-img" src={m.url} alt={alt} loading="lazy" />
          </button>
        )
      )}
    </div>
  )
}
