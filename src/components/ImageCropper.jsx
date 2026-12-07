import { useEffect, useRef, useState } from 'react'
import { ZoomIn, ZoomOut } from 'lucide-react'
import BottomSheet from './BottomSheet'

const MAX_ZOOM = 4

export default function ImageCropper({ file, aspect = 1, round, title, outWidth = 1280, onCancel, onDone }) {
  const frameRef = useRef(null)
  const [img, setImg] = useState(null)
  const [frameW, setFrameW] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const [busy, setBusy] = useState(false)
  const pointers = useRef(new Map())
  const gesture = useRef(null)

  useEffect(() => {
    if (!file) return setImg(null)
    const url = URL.createObjectURL(file)
    const i = new Image()
    i.onload = () => {
      setImg(i)
      setZoom(1)
      setPos({ x: 0, y: 0 })
    }
    i.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  useEffect(() => {
    if (!frameRef.current) return
    const ro = new ResizeObserver(([e]) => setFrameW(e.contentRect.width))
    ro.observe(frameRef.current)
    return () => ro.disconnect()
  }, [img])

  const frameH = frameW / aspect
  const base = img && frameW ? Math.max(frameW / img.width, frameH / img.height) : 1
  const scale = base * zoom
  const w = img ? img.width * scale : 0
  const h = img ? img.height * scale : 0

  function clamp(p, z = zoom) {
    if (!img) return p
    const s = base * z
    const mx = Math.max(0, (img.width * s - frameW) / 2)
    const my = Math.max(0, (img.height * s - frameH) / 2)
    return { x: Math.min(mx, Math.max(-mx, p.x)), y: Math.min(my, Math.max(-my, p.y)) }
  }

  function setZoomClamped(z) {
    const nz = Math.min(MAX_ZOOM, Math.max(1, z))
    setZoom(nz)
    setPos((p) => clamp({ x: (p.x * nz) / zoom, y: (p.y * nz) / zoom }, nz))
  }

  function down(e) {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    gesture.current = null
  }

  function move(e) {
    if (!pointers.current.has(e.pointerId)) return
    const prev = pointers.current.get(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pts = [...pointers.current.values()]
    if (pts.length >= 2) {
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
      if (gesture.current) setZoomClamped((zoom * dist) / gesture.current)
      gesture.current = dist
      return
    }
    setPos((p) => clamp({ x: p.x + e.clientX - prev.x, y: p.y + e.clientY - prev.y }))
  }

  function up(e) {
    pointers.current.delete(e.pointerId)
    gesture.current = null
  }

  async function done() {
    setBusy(true)
    const sx = (w / 2 - frameW / 2 - pos.x) / scale
    const sy = (h / 2 - frameH / 2 - pos.y) / scale
    const sw = frameW / scale
    const sh = frameH / scale
    const c = document.createElement('canvas')
    c.width = Math.round(Math.min(outWidth, sw * 2))
    c.height = Math.round(c.width / aspect)
    c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height)
    try {
      await onDone(c)
    } finally {
      setBusy(false)
    }
  }

  return (
    <BottomSheet open={!!file} onClose={() => !busy && onCancel()} title={title}>
      <div className="sheet-stack cropper">
        <div
          ref={frameRef}
          className={`crop-frame${round ? ' round' : ''}`}
          style={{ aspectRatio: aspect }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onWheel={(e) => setZoomClamped(zoom * (e.deltaY < 0 ? 1.08 : 0.92))}
        >
          {img && (
            <img
              src={img.src}
              alt=""
              draggable={false}
              style={{ width: w, height: h, transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))` }}
            />
          )}
        </div>
        <p className="muted small crop-tip">Arraste para escolher a parte e use dois dedos ou a barra para dar zoom.</p>
        <div className="crop-zoom">
          <button type="button" className="icon-btn" aria-label="Diminuir zoom" onClick={() => setZoomClamped(zoom - 0.25)}>
            <ZoomOut size={20} />
          </button>
          <input type="range" min="1" max={MAX_ZOOM} step="0.01" value={zoom} onChange={(e) => setZoomClamped(Number(e.target.value))} aria-label="Zoom" />
          <button type="button" className="icon-btn" aria-label="Aumentar zoom" onClick={() => setZoomClamped(zoom + 0.25)}>
            <ZoomIn size={20} />
          </button>
        </div>
        <button type="button" className="btn primary big" disabled={!img || busy} onClick={done}>
          {busy ? 'Salvando…' : 'Usar esta parte'}
        </button>
      </div>
    </BottomSheet>
  )
}
