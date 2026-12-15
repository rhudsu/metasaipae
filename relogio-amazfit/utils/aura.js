// Borda em volta da tela que mostra a sincronização: branco pulsando enquanto sincroniza,
// brilho verde que some quando dá certo e vermelho pulsando quando dá errado.
import * as hmUI from '@zos/ui'
import { H, W, px } from './ui'
import { prefs } from './store'

const WHITE = 0xffffff
const GREEN = 0x39d353
const RED = 0xff5a52
const PERIOD = 1600
const FRAME = 80
const ERROR_MS = 6000
const RINGS = [
  { inset: 0, k: 1 },
  { inset: px(4), k: 0.5 },
  { inset: px(8), k: 0.22 }
]

const dim = (c, a) => {
  const f = Math.max(0, Math.min(1, a))
  return (Math.round(((c >> 16) & 255) * f) << 16) | (Math.round(((c >> 8) & 255) * f) << 8) | Math.round((c & 255) * f)
}

export function createAura() {
  const rings = RINGS.map((r) => {
    const geo = { x: r.inset, y: r.inset, w: W - r.inset * 2, h: H - r.inset * 2, radius: px(48) - r.inset, line_width: px(4) }
    const w = hmUI.createWidget(hmUI.widget.STROKE_RECT, { ...geo, color: 0 })
    w.setProperty(hmUI.prop.VISIBLE, false)
    return { w, geo, k: r.k }
  })
  let timer = null
  let shown = false

  const paint = (color, a) => {
    try {
      for (const r of rings) r.w.setProperty(hmUI.prop.MORE, { ...r.geo, color: dim(color, a * r.k) })
      if (!shown) for (const r of rings) r.w.setProperty(hmUI.prop.VISIBLE, true)
      shown = true
    } catch (e) {}
  }
  const stop = () => {
    if (timer) clearInterval(timer)
    timer = null
    if (shown) for (const r of rings) r.w.setProperty(hmUI.prop.VISIBLE, false)
    shown = false
  }
  const run = (color, curve, until) => {
    stop()
    const t0 = Date.now()
    const tick = () => {
      const t = Date.now() - t0
      if (until && t >= until) return stop()
      paint(color, curve(t))
    }
    tick()
    timer = setInterval(tick, FRAME)
  }
  const pulse = (t) => 0.25 + 0.75 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / PERIOD))
  const flash = (t) => (t < 200 ? t / 200 : 1 - (t - 200) / 700)

  return {
    // prefs().aura: 'always' (padrão), 'error' (só o vermelho) ou 'never'. Muda no app em Configurações → Relógio.
    sync: () => (prefs().aura === 'always' ? run(WHITE, pulse) : stop()),
    ok: () => (prefs().aura === 'always' ? run(GREEN, flash, 900) : stop()),
    error: () => (prefs().aura !== 'never' ? run(RED, pulse, ERROR_MS) : stop()),
    stop,
    destroy() {
      stop()
      for (const r of rings) hmUI.deleteWidget(r.w)
    }
  }
}
