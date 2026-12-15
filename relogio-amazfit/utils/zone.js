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
import { prefs } from './store'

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
const SCRUB_MS = 400
const SCRUB_STEP = px(55)

// Uma arrastada pode chegar duas vezes (pela área de toque e pelo gesto do sistema): só a primeira vale.
let lastFire = 0
const fire = (fn) => {
  const now = Date.now()
  if (!fn || now - lastFire < GAP_MS) return
  lastFire = now
  fn()
}

// A área troca de meta no meio da arrastada (aos 40 px) e a tela é redesenhada, então o CLICK_UP dela se perde.
// O gesto do sistema só chega quando o dedo sai, às vezes bem depois de GAP_MS: sem esta trava, passava duas metas.
// Vale até o próximo toque na área ou por SWIPE_LOCK_MS.
const SWIPE_LOCK_MS = 1500
let swipeLock = 0
const swipeFire = (fn) => {
  swipeLock = Date.now()
  fire(fn)
}
const gestureFire = (fn) => {
  if (Date.now() - swipeLock < SWIPE_LOCK_MS) return
  fire(fn)
}

export function lockScroll() {
  try {
    setScrollLock({ lock: true })
  } catch (e) {}
}

let vibrator = null
export function buzz() {
  if (!prefs().vibrate) return
  try {
    if (!vibrator) vibrator = new Vibrator()
    vibrator.setMode(VIBRATOR_SCENE_SHORT_LIGHT)
    vibrator.start()
  } catch (e) {}
}

const shade = (c) => (((c >> 16) & 255) * 0.55) << 16 | (((c >> 8) & 255) * 0.55) << 8 | ((c & 255) * 0.55)
let holdTimer = null
const stopHoldTimer = () => {
  if (holdTimer) {
    clearInterval(holdTimer)
    clearTimeout(holdTimer)
  }
  holdTimer = null
}

// Desenha a zona (‹ pílula ›) e cria a área de toque por cima.
// esquerda 30% = onLeft (padrão: anterior), meio = onMain, direita 30% = onRight (padrão: próxima).
// Arrastar 40 px troca (onPrev/onNext). onHold: segurar o meio enche a pílula e dispara ao completar.
// left/right: texto dos lados no lugar de ‹ ›; leftIcon/rightIcon: imagem. noLeft/noRight: lado vazio.
export function createZone(ui, opts) {
  const { label, color = COLORS.primary, textColor = 0x000000, hint = '', onPrev, onNext, onMain, onHold, holdMs = 900, arrows = true } = opts
  // onHold2: segurar em dois tempos. Enche uma vez (vibra, "solte: pausa"); soltar aí = onHold.
  // Continuar segurando enche de novo (vermelho) e dispara onHold2. hold2Label: texto da pílula no segundo tempo.
  const onHold2 = opts.onHold2 || null
  const hold2Ms = opts.hold2Ms || holdMs
  const onLeft = opts.onLeft || onPrev
  const onRight = opts.onRight || onNext
  stopHoldTimer()
  const y0 = SAFE_TOP
  ui.rect({ x: M, y: y0, w: W - M * 2, h: px(2), radius: 0, color: 0x2c2c2e })

  const pw = Math.round(W * 0.42)
  const ph = px(84)
  const pxl = Math.round((W - pw) / 2)
  const py = y0 + px(22)
  ui.rect({ x: pxl, y: py, w: pw, h: ph, radius: Math.round(ph / 2), color })
  let fill = null
  if (onHold) {
    fill = ui.rect({ x: pxl, y: py, w: ph, h: ph, radius: Math.round(ph / 2), color: shade(color) })
    fill.setProperty(hmUI.prop.VISIBLE, false)
  }
  const labelSize = (t) => px(t.length > 9 ? 24 : 30)
  // icon: imagem na pílula (sozinha no meio, ou à esquerda do texto).
  const icon = opts.icon
  if (icon) ui.img({ x: label ? pxl + px(24) : pxl + Math.round((pw - 56) / 2), y: py + Math.round((ph - (label ? 30 : 56)) / 2), w: label ? 30 : 56, h: label ? 30 : 56, src: label ? icon.small : icon.big })
  const lx = icon && label ? pxl + px(58) : pxl
  const labelW = ui.text({ x: lx, y: py, w: pw - (lx - pxl) - (icon && label ? px(14) : 0), h: ph, align_h: CENTER, text_size: labelSize(label), color: textColor, text: label })
  let baseLabel = label
  let armedLabel = null
  const paintLabel = (t) => labelW.setProperty(hmUI.prop.MORE, { text: t, text_size: labelSize(t) })

  const sw = Math.round(W * 0.28)
  const bw = sw - px(16)
  const chip = (x, text, src) => [
    ui.rect({ x: x + px(8), y: py + px(10), w: bw, h: ph - px(20), radius: Math.round((ph - px(20)) / 2), color: COLORS.card }),
    src
      ? ui.img({ x: x + px(8) + Math.round((bw - 44) / 2), y: py + Math.round((ph - 44) / 2), w: 44, h: 44, src })
      : ui.text({ x: x + px(8), y: py + px(10), w: bw, h: ph - px(20), align_h: CENTER, text_size: px(text.length > 5 ? 22 : 26), color: COLORS.text, text })
  ]
  const arrowWs = []
  if (arrows) {
    const side = (x, text, src) => {
      if (src) return arrowWs.push(...chip(x, '', src))
      if (!text && (x ? opts.noRight : opts.noLeft)) return
      if (!text) return arrowWs.push(ui.text({ x, y: py, w: sw, h: ph, align_h: CENTER, text_size: px(52), color: COLORS.muted, text: x ? '›' : '‹' }))
      // Os chips fixos dos lados somem enquanto se arrasta escolhendo valor (scrub), como as setas.
      arrowWs.push(...chip(x, text))
    }
    side(0, opts.left, opts.leftIcon)
    side(Math.round(W * 0.72), opts.right, opts.rightIcon)
  }

  // scrub: segurar o meio mostra os outros valores nos lados; arrastar com o dedo apertado troca, soltar escolhe.
  const scrub = opts.scrub
  let chips = null
  const show = (ws, on) => ws.forEach((w) => w.setProperty(hmUI.prop.VISIBLE, on))
  const paintScrub = (i) => {
    const n = scrub.labels.length
    labelW.setProperty(hmUI.prop.MORE, { text: scrub.labels[i], text_size: labelSize(scrub.labels[i]) })
    chips.left[1].setProperty(hmUI.prop.TEXT, i > 0 ? scrub.short[i - 1] : '')
    chips.right[1].setProperty(hmUI.prop.TEXT, i < n - 1 ? scrub.short[i + 1] : '')
    show(chips.left, i > 0)
    show(chips.right, i < n - 1)
  }
  if (scrub) {
    chips = { left: chip(0, ''), right: chip(Math.round(W * 0.72), '') }
    show(chips.left, false)
    show(chips.right, false)
  }
  const hintW = hint || onHold2 ? ui.text({ x: M, y: py + ph + px(10), w: W - M * 2, h: px(30), align_h: CENTER, text_size: px(20), color: COLORS.muted, text: hint }) : null
  const paintHint = (t) => hintW && hintW.setProperty(hmUI.prop.TEXT, t)

  const top = Math.min(touchTop(), SAFE_TOP)
  const area = ui.add(hmUI.widget.CANVAS, { x: 0, y: top, w: W, h: H - top })

  let down = null
  const region = (x) => (!arrows ? 'main' : x < W * 0.3 ? 'left' : x > W * 0.7 ? 'right' : 'main')
  const tapFn = (r) => (r === 'left' ? onLeft : r === 'right' ? onRight : onMain)
  const cancelHold = () => {
    stopHoldTimer()
    if (fill) fill.setProperty(hmUI.prop.VISIBLE, false)
    if (armedLabel != null) {
      armedLabel = null
      paintLabel(baseLabel)
      paintHint(hint)
    }
  }
  const drawFill = (k, c) => fill.setProperty(hmUI.prop.MORE, { x: pxl, y: py, w: Math.round(ph + (pw - ph) * k), h: ph, color: c })

  area.addEventListener(hmUI.event.CLICK_DOWN, (e) => {
    const d = { x: e.x, y: e.y, lx: e.x, t: Date.now(), done: false }
    down = d
    swipeLock = 0
    if (scrub && region(e.x) === 'main') {
      holdTimer = setTimeout(() => {
        holdTimer = null
        if (down !== d || d.done) return
        d.scrub = { start: scrub.index, i: scrub.index, x0: d.lx }
        show(arrowWs, false)
        paintScrub(scrub.index)
        buzz()
      }, SCRUB_MS)
      return
    }
    if (!onHold || region(e.x) !== 'main') return
    drawFill(0, shade(color))
    fill.setProperty(hmUI.prop.VISIBLE, true)
    holdTimer = setInterval(() => {
      const el = Date.now() - d.t
      if (d.armed) {
        const k2 = Math.min(1, (el - holdMs) / hold2Ms)
        drawFill(k2, COLORS.danger)
        if (k2 < 1) return
        stopHoldTimer()
        d.done = true
        buzz()
        fire(onHold2)
        return
      }
      const k = Math.min(1, el / holdMs)
      drawFill(k, shade(color))
      if (k < 1) return
      buzz()
      if (onHold2) {
        // Primeiro tempo cheio: soltar agora pausa; seguir segurando para.
        d.armed = true
        armedLabel = opts.hold2Label || 'Parar'
        paintLabel('Solte: pausa')
        paintHint(`continue segurando: ${armedLabel.toLowerCase()}`)
        return
      }
      stopHoldTimer()
      d.done = true
      fire(onHold)
    }, 40)
  })
  area.addEventListener(hmUI.event.MOVE, (e) => {
    if (!down || down.done || down.armed) return
    down.lx = e.x
    const sc = down.scrub
    if (sc) {
      const i = Math.max(0, Math.min(scrub.labels.length - 1, sc.start + Math.round((e.x - sc.x0) / SCRUB_STEP)))
      if (i !== sc.i) {
        sc.i = i
        paintScrub(i)
        buzz()
      }
      return
    }
    const dx = e.x - down.x
    if (Math.abs(dx) > TAP_MOVE || Math.abs(e.y - down.y) > TAP_MOVE) cancelHold()
    if (!arrows) return
    if (Math.abs(dx) >= SWIPE) {
      down.done = true
      swipeFire(dx < 0 ? onNext : onPrev)
    }
  })
  area.addEventListener(hmUI.event.CLICK_UP, (e) => {
    const d = down
    down = null
    if (d && d.scrub) {
      show(chips.left, false)
      show(chips.right, false)
      show(arrowWs, true)
      return scrub.onPick(d.scrub.i)
    }
    if (!d || d.done) return
    cancelHold()
    if (d.armed) return fire(onHold)
    const dx = (e && e.x != null ? e.x : d.x) - d.x
    const dy = (e && e.y != null ? e.y : d.y) - d.y
    if (Math.abs(dx) >= SWIPE && arrows) return swipeFire(dx < 0 ? onNext : onPrev)
    if (Math.abs(dx) > TAP_MOVE || Math.abs(dy) > TAP_MOVE || Date.now() - d.t > TAP_MS) return
    fire(tapFn(region(d.x)))
  })
  // Troca o texto da pílula sem redesenhar (o cronômetro que corre no meio usa isso a cada segundo).
  const setLabel = (t) => {
    baseLabel = t
    if (armedLabel == null) paintLabel(t)
  }
  return { area, setLabel }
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
        if (ev === GESTURE_LEFT && onNext) return gestureFire(onNext), true
        if (ev === GESTURE_RIGHT && onPrev) return gestureFire(onPrev), true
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
