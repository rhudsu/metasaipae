import { useEffect, useRef, useState } from 'react'
import { Maximize2, Play } from 'lucide-react'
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

export function VideoPlayer({ src, className = '', label, autoPlay = false, fit = false, onExpand }) {
  const ref = useRef()
  const [playing, setPlaying] = useState(false)
  const [ratio, setRatio] = useState(null)

  function toggle() {
    const v = ref.current
    if (!v) return
    if (v.paused) v.play().catch(() => setPlaying(false))
    else v.pause()
  }

  function expand() {
    ref.current?.pause()
    onExpand()
  }

  return (
    <div className={`video-player${playing ? ' playing' : ''}${ratio ? ' fitted' : ''} ${className}`} style={ratio ? { aspectRatio: ratio } : undefined}>
      <Video
        ref={ref}
        src={src}
        playsInline
        preload="metadata"
        autoPlay={autoPlay}
        aria-label={label}
        onClick={toggle}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onLoadedMetadata={(e) => {
          const { videoWidth: w, videoHeight: h } = e.currentTarget
          if (fit && w && h && h > w) setRatio(`${w} / ${h}`)
        }}
      />
      {!playing && (
        <button type="button" className="video-play" aria-label={`Tocar ${label?.toLowerCase() || 'vídeo'}`} onClick={toggle}>
          <Play size={26} fill="currentColor" aria-hidden="true" />
        </button>
      )}
      {playing && <button type="button" className="sr-only" onClick={toggle}>Pausar vídeo</button>}
      {onExpand && (
        <button type="button" className="video-expand" aria-label="Ver vídeo em tela cheia" onClick={expand}>
          <Maximize2 size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

export default function PostMedia({ media, alt, onOpen }) {
  if (!media.length) return null
  return (
    <div className={`post-media n${media.length}`}>
      {media.map((m, i) =>
        m.kind === 'video' ? (
          <VideoPlayer key={m.url} className="post-img post-video" src={m.url} label={`Vídeo ${i + 1} do post`} fit={media.length === 1} onExpand={() => onOpen(i)} />
        ) : (
          <button key={m.url} type="button" className="post-img-btn" onClick={() => onOpen(i)} aria-label={media.length > 1 ? `Abrir foto ${i + 1} em tela cheia` : 'Abrir foto em tela cheia'}>
            <Img className="post-img" src={m.url} alt={alt} loading="lazy" />
          </button>
        )
      )}
    </div>
  )
}
