// Zona de ação na parte de baixo da tela e botão físico.
// No Bip 6 com defeito, a parte de cima da tela não responde ao toque: de y 0 a ~270 só mostramos informação.
import * as hmUI from '@zos/ui'
import {
  onKey,
  offKey,
  onGesture,
  offGesture,
  KEY_UP,
  KEY_DOWN,
  KEY_SELECT,
  KEY_SHORTCUT,
  KEY_EVENT_CLICK,
  KEY_EVENT_DOUBLE_CLICK,
  KEY_EVENT_LONG_PRESS,
  GESTURE_LEFT,
  GESTURE_RIGHT
} from '@zos/interaction'
import { Vibrator, VIBRATOR_SCENE_SHORT_LIGHT } from '@zos/sensor'
import { setScrollLock } from '@zos/page'
import { localStorage } from '@zos/storage'
import { CENTER, COLORS, H, M, W, px } from './ui'

// Onde a zona de ação é desenhada. O toque responde a partir de ~y 255; 279 dá margem.
export const SAFE_TOP = px(279)

// A partir de onde o toque vale. Vem dos ajustes do app Zepp: 279 (padrão) ou 0 para tela boa.
export function touchTop() {
  const raw = localStorage.getItem('touchTop')
  const v = Number(raw)
  if (raw == null || raw === '' || !Number.isFinite(v)) return SAFE_TOP
  return Math.max(0, Math.min(SAFE_TOP, px(v)))
}

export function saveTouchTop(v) {
  if (v == null || v === '') return
  localStorage.setItem('touchTop', String(Number(v) || 0))
}

const TAP_MOVE = px(18)
const TAP_MS = 700
const SWIPE = px(40)
const GAP_MS = 350

// Uma arrastada pode chegar duas vezes (pela área de toque e pelo gesto do sistema): só a primeira vale.
let lastFire = 0
const fire = (fn) => {
  const now = Date.now()
  if (!fn || now - lastFire < GAP_MS) return
  lastFire = now
  fn()
}

export function lockScroll() {
  try {
    setScrollLock({ lock: true })
  } catch (e) {}
}

let vibrator = null
export function buzz() {
  try {
    if (!vibrator) vibrator = new Vibrator()
    vibrator.setMode(VIBRATOR_SCENE_SHORT_LIGHT)
    vibrator.start()
  } catch (e) {}
}

// Desenha a zona (‹ pílula ›) e cria a área de toque por cima.
// esquerda 30% = anterior, meio = ação principal, direita 30% = próxima; arrastar 40 px também troca.
export function createZone(ui, { label, color = COLORS.primary, textColor = 0x000000, hint = '', onPrev, onNext, onMain, arrows = true }) {
  const y0 = SAFE_TOP
  ui.rect({ x: M, y: y0, w: W - M * 2, h: px(2), radius: 0, color: 0x2c2c2e })

  const pw = Math.round(W * 0.42)
  const ph = px(84)
  const pxl = Math.round((W - pw) / 2)
  const py = y0 + px(22)
  ui.rect({ x: pxl, y: py, w: pw, h: ph, radius: Math.round(ph / 2), color })
  ui.text({ x: pxl, y: py, w: pw, h: ph, align_h: CENTER, text_size: px(label.length > 9 ? 24 : 30), color: textColor, text: label })

  if (arrows) {
    ui.text({ x: 0, y: py, w: Math.round(W * 0.28), h: ph, align_h: CENTER, text_size: px(52), color: COLORS.muted, text: '‹' })
    ui.text({ x: Math.round(W * 0.72), y: py, w: Math.round(W * 0.28), h: ph, align_h: CENTER, text_size: px(52), color: COLORS.muted, text: '›' })
  }
  if (hint) ui.text({ x: M, y: py + ph + px(10), w: W - M * 2, h: px(30), align_h: CENTER, text_size: px(20), color: COLORS.muted, text: hint })

  const top = Math.min(touchTop(), SAFE_TOP)
  const area = ui.add(hmUI.widget.CANVAS, { x: 0, y: top, w: W, h: H - top })

  let down = null
  const side = (x) => (x < W * 0.3 ? onPrev : x > W * 0.7 ? onNext : onMain)

  area.addEventListener(hmUI.event.CLICK_DOWN, (e) => {
    down = { x: e.x, y: e.y, t: Date.now(), done: false }
  })
  area.addEventListener(hmUI.event.MOVE, (e) => {
    if (!down || down.done || !arrows) return
    const dx = e.x - down.x
    if (Math.abs(dx) >= SWIPE) {
      down.done = true
      fire(dx < 0 ? onNext : onPrev)
    }
  })
  area.addEventListener(hmUI.event.CLICK_UP, (e) => {
    const d = down
    down = null
    if (!d || d.done) return
    const dx = (e && e.x != null ? e.x : d.x) - d.x
    const dy = (e && e.y != null ? e.y : d.y) - d.y
    if (Math.abs(dx) >= SWIPE && arrows) return fire(dx < 0 ? onNext : onPrev)
    if (Math.abs(dx) > TAP_MOVE || Math.abs(dy) > TAP_MOVE || Date.now() - d.t > TAP_MS) return
    fire(arrows ? side(d.x) : onMain)
  })
  return area
}

const MAIN_KEYS = [KEY_SELECT, KEY_SHORTCUT, KEY_DOWN]

// Botão físico: clique = ação principal, clique duplo = próxima, toque longo = opções, KEY_UP = anterior.
// HOME e voltar ficam com o sistema. Deslizar na tela troca de meta em vez de fechar o app.
export function bindKeys({ onClick, onDouble, onLong, onUp, onPrev, onNext }) {
  try {
    onKey({
      callback: (key, ev) => {
        if (MAIN_KEYS.includes(key)) {
          if (ev === KEY_EVENT_CLICK && onClick) return onClick(), true
          if (ev === KEY_EVENT_DOUBLE_CLICK && onDouble) return onDouble(), true
          if (ev === KEY_EVENT_LONG_PRESS && onLong) return onLong(), true
          return false
        }
        if (key === KEY_UP && ev === KEY_EVENT_CLICK && onUp) return onUp(), true
        return false
      }
    })
  } catch (e) {}
  try {
    onGesture({
      callback: (ev) => {
        if (ev === GESTURE_LEFT && onNext) return fire(onNext), true
        if (ev === GESTURE_RIGHT && onPrev) return fire(onPrev), true
        return false
      }
    })
  } catch (e) {}
}

export function unbindKeys() {
  try {
    offKey()
  } catch (e) {}
  try {
    offGesture()
  } catch (e) {}
}
