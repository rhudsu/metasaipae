import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, SwitchCamera, X } from 'lucide-react'
import { VIDEO_MAX_SECONDS, clock } from '../lib/media'

const HOLD_MS = 250
const RING = 2 * Math.PI * 44
const TYPES = ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']

async function lockPortrait(el) {
  const o = screen.orientation
  if (!o?.lock) return false
  try {
    await o.lock('portrait')
    return 'lock'
  } catch {}
  if (!el?.requestFullscreen || document.fullscreenElement) return false
  try {
    await el.requestFullscreen({ navigationUI: 'hide' })
    await o.lock('portrait')
    return 'fullscreen'
  } catch {
    if (document.fullscreenElement === el) document.exitFullscreen().catch(() => {})
    return false
  }
}

export const standalone = () => typeof matchMedia !== 'undefined' && matchMedia('(display-mode: standalone)').matches

function unlockPortrait(how) {
  if (!how || (how === 'lock' && standalone())) return
  try {
    screen.orientation.unlock()
  } catch {}
  if (how === 'fullscreen' && document.fullscreenElement) document.exitFullscreen().catch(() => {})
}

export const cameraSupported = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

function recorderType() {
  if (typeof MediaRecorder === 'undefined') return null
  return TYPES.find((t) => MediaRecorder.isTypeSupported?.(t)) ?? ''
}

async function openStream(facing) {
  const video = { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }
  try {
    return await navigator.mediaDevices.getUserMedia({ video, audio: true })
  } catch {
    return navigator.mediaDevices.getUserMedia({ video, audio: false })
  }
}

export default function CameraSheet({ allowVideo = true, onClose, onConfirm, fallback }) {
  const live = useRef()
  const layer = useRef()
  const stream = useRef()
  const recorder = useRef()
  const chunks = useRef([])
  const holdTimer = useRef()
  const stopTimer = useRef()
  const pressed = useRef(false)
  const startedAt = useRef(0)
  const [facing, setFacing] = useState('environment')
  const [status, setStatus] = useState('opening')
  const [elapsed, setElapsed] = useState(0)
  const [shot, setShot] = useState(null)
  const canRecord = allowVideo && recorderType() !== null

  useEffect(() => {
    let alive = true
    setStatus('opening')
    openStream(facing)
      .then((s) => {
        if (!alive) return s.getTracks().forEach((t) => t.stop())
        stream.current = s
        if (live.current) live.current.srcObject = s
        setStatus('ready')
      })
      .catch(() => alive && setStatus('denied'))
    return () => {
      alive = false
      stream.current?.getTracks().forEach((t) => t.stop())
      stream.current = null
    }
  }, [facing])

  useEffect(() => {
    let how = false
    let alive = true
    lockPortrait(layer.current).then((h) => (alive ? (how = h) : unlockPortrait(h)))
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => {
      alive = false
      unlockPortrait(how)
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
      clearTimeout(holdTimer.current)
      clearTimeout(stopTimer.current)
      if (recorder.current?.state === 'recording') {
        recorder.current.onstop = null
        recorder.current.stop()
      }
    }
  }, [])

  useEffect(() => () => shot && URL.revokeObjectURL(shot.url), [shot])

  useEffect(() => {
    if (status !== 'recording') return
    const id = setInterval(() => setElapsed((Date.now() - startedAt.current) / 1000), 100)
    return () => clearInterval(id)
  }, [status])

  function close() {
    onClose()
  }

  function takePhoto() {
    const v = live.current
    if (!v?.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = v.videoWidth
    canvas.height = v.videoHeight
    const ctx = canvas.getContext('2d')
    if (facing === 'user') {
      ctx.translate(canvas.width, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(v, 0, 0)
    canvas.toBlob(
      (blob) => {
        if (!blob) return
        const file = new File([blob], `foto-${Date.now()}.jpg`, { type: 'image/jpeg' })
        setShot({ kind: 'image', file, url: URL.createObjectURL(file) })
        setStatus('review')
      },
      'image/jpeg',
      0.9
    )
  }

  function startRecording() {
    const type = recorderType()
    let rec
    try {
      rec = new MediaRecorder(stream.current, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 2_500_000 })
    } catch {
      return takePhoto()
    }
    chunks.current = []
    rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data)
    rec.onstop = () => {
      const seconds = Math.min(VIDEO_MAX_SECONDS, (Date.now() - startedAt.current) / 1000)
      const base = (rec.mimeType || type || 'video/webm').split(';')[0]
      const file = new File(chunks.current, `video-${Date.now()}.${base === 'video/mp4' ? 'mp4' : 'webm'}`, { type: base })
      setShot({ kind: 'video', file, url: URL.createObjectURL(file), duration: Math.max(1, seconds) })
      setStatus('review')
    }
    recorder.current = rec
    startedAt.current = Date.now()
    setElapsed(0)
    rec.start(250)
    setStatus('recording')
    stopTimer.current = setTimeout(stopRecording, VIDEO_MAX_SECONDS * 1000)
  }

  function stopRecording() {
    clearTimeout(stopTimer.current)
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }

  function onDown(e) {
    if (status !== 'ready' || e.button > 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    pressed.current = true
    if (canRecord) holdTimer.current = setTimeout(startRecording, HOLD_MS)
  }

  function onUp() {
    if (!pressed.current) return
    pressed.current = false
    clearTimeout(holdTimer.current)
    if (status === 'recording') stopRecording()
    else takePhoto()
  }

  function onKey(e) {
    if ((e.key === 'Enter' || e.key === ' ') && status === 'ready') {
      e.preventDefault()
      takePhoto()
    }
  }

  function redo() {
    setShot(null)
    setStatus(stream.current ? 'ready' : 'opening')
  }

  function confirm() {
    const s = shot
    setShot(null)
    onConfirm(s.duration ? { file: s.file, duration: s.duration } : s.file)
  }

  const recording = status === 'recording'
  const progress = Math.min(1, elapsed / VIDEO_MAX_SECONDS)

  return createPortal(
    <div ref={layer} className="camera" role="dialog" aria-modal="true" aria-label="Câmera">
      <video ref={live} className={`camera-live${facing === 'user' ? ' mirror' : ''}`} autoPlay muted playsInline />

      {status === 'review' && shot && (
        <div className="camera-review">
          {shot.kind === 'video' ? <video src={shot.url} autoPlay loop playsInline controls={false} aria-label="Vídeo gravado" /> : <img src={shot.url} alt="Foto tirada" />}
        </div>
      )}

      {status === 'denied' && (
        <div className="camera-denied">
          <p>Não deu para abrir a câmera. Confira se o app tem permissão para usar a câmera.</p>
          {fallback}
        </div>
      )}

      {status !== 'review' ? (
        <>
          <div className="camera-top">
            <button type="button" className="camera-round" aria-label="Fechar a câmera" onClick={close}>
              <X size={22} />
            </button>
            {recording && (
              <span className="camera-clock" role="timer" aria-label={`Gravando ${clock(elapsed)} de ${clock(VIDEO_MAX_SECONDS)}`}>
                <span className="rec-dot" aria-hidden="true" />
                {clock(elapsed)} / {clock(VIDEO_MAX_SECONDS)}
              </span>
            )}
            <span className="camera-spacer" />
          </div>

          {status !== 'denied' && (
            <div className="camera-bottom">
              <p className="camera-hint">{recording ? 'Solte para parar' : canRecord ? 'Toque para foto · segure para vídeo' : 'Toque para tirar a foto'}</p>
              <div className="camera-controls">
                <span className="camera-spacer" />
                <button
                  type="button"
                  className={`shutter${recording ? ' rec' : ''}`}
                  aria-label={canRecord ? 'Toque para foto, segure para gravar vídeo' : 'Tirar foto'}
                  disabled={status !== 'ready' && !recording}
                  onPointerDown={onDown}
                  onPointerUp={onUp}
                  onPointerCancel={onUp}
                  onKeyDown={onKey}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  <svg viewBox="0 0 96 96" aria-hidden="true">
                    <circle cx="48" cy="48" r="44" className="shutter-track" />
                    <circle cx="48" cy="48" r="44" className="shutter-ring" strokeDasharray={RING} strokeDashoffset={RING * (1 - progress)} />
                  </svg>
                  <span className="shutter-dot" />
                </button>
                <button type="button" className="camera-round" aria-label="Virar a câmera" disabled={recording} onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}>
                  <SwitchCamera size={22} />
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="camera-top center">
            <span className="camera-clock">{shot?.kind === 'video' ? `Vídeo · ${clock(shot.duration)}` : 'Foto'}</span>
          </div>
          <div className="camera-actions">
            <button type="button" className="btn camera-redo" onClick={redo}>
              {shot?.kind === 'video' ? 'Gravar de novo' : 'Tirar de novo'}
            </button>
            <button type="button" className="btn primary camera-use" onClick={confirm}>
              <Check size={18} aria-hidden="true" /> Usar no post
            </button>
          </div>
        </>
      )}
    </div>,
    document.body
  )
}
