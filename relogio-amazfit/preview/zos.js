// Imitação no navegador das APIs @zos/* que o app usa. Só serve para a prévia (preview/build.mjs).
// Os widgets viram <div> posicionados dentro da tela de 390 x 450 que o harness.html desenha.
const S = () => window.__sim
const hex = (c) => (typeof c === 'string' ? c : '#' + ((c >>> 0) & 0xffffff).toString(16).padStart(6, '0'))

export const widget = { TEXT: 'TEXT', FILL_RECT: 'FILL_RECT', STROKE_RECT: 'STROKE_RECT', BUTTON: 'BUTTON', CANVAS: 'CANVAS', IMG: 'IMG' }
export const align = { LEFT: 0, CENTER_H: 1, RIGHT: 2, CENTER_V: 3, TOP: 4 }
export const text_style = { ELLIPSIS: 0, WRAP: 1, NONE: 2 }
export const event = { CLICK_DOWN: 'down', CLICK_UP: 'up', MOVE: 'move' }
export const prop = { TEXT: 'text', MORE: 'more', VISIBLE: 'visible' }

function paint(w) {
  const o = w.opts
  const el = w.el
  Object.assign(el.style, { left: o.x + 'px', top: o.y + 'px', width: o.w + 'px', height: o.h + 'px', display: w.visible ? '' : 'none' })
  if (w.type === 'FILL_RECT') Object.assign(el.style, { background: hex(o.color), borderRadius: (o.radius || 0) + 'px' })
  if (w.type === 'STROKE_RECT') Object.assign(el.style, { border: `${o.line_width || 1}px solid ${hex(o.color)}`, borderRadius: (o.radius || 0) + 'px', boxSizing: 'border-box' })
  if (w.type === 'TEXT') {
    Object.assign(el.style, {
      color: hex(o.color ?? 0xffffff),
      fontSize: (o.text_size || 24) + 'px',
      display: w.visible ? 'flex' : 'none',
      justifyContent: o.align_h === 1 ? 'center' : o.align_h === 2 ? 'flex-end' : 'flex-start',
      alignItems: o.align_v === 3 ? 'center' : 'flex-start',
      textAlign: o.align_h === 1 ? 'center' : o.align_h === 2 ? 'right' : 'left'
    })
    el.firstChild.className = o.text_style === 1 ? 'wrap' : 'one'
    el.firstChild.textContent = o.text ?? ''
  }
  if (w.type === 'IMG') {
    el.firstChild.src = (S().assets || {})[o.src] || ''
    Object.assign(el.firstChild.style, { width: '100%', height: '100%', display: 'block' })
  }
  if (w.type === 'BUTTON') {
    Object.assign(el.style, {
      background: hex(w.pressed ? o.press_color ?? o.normal_color : o.normal_color),
      borderRadius: (o.radius || 0) + 'px',
      color: hex(o.color ?? 0xffffff),
      fontSize: (o.text_size || 24) + 'px',
      display: w.visible ? 'flex' : 'none'
    })
    el.textContent = o.text ?? ''
  }
}

export function createWidget(type, opts) {
  const el = document.createElement('div')
  el.className = 'w w-' + type
  if (type === 'TEXT') el.appendChild(document.createElement('span'))
  if (type === 'IMG') el.appendChild(document.createElement('img'))
  const w = {
    type,
    opts: { ...opts },
    el,
    visible: true,
    ev: {},
    pressed: false,
    setProperty(p, v) {
      if (p === 'text') this.opts.text = v
      else if (p === 'more') Object.assign(this.opts, v)
      else if (p === 'visible') this.visible = !!v
      paint(this)
    },
    getProperty(p) {
      return p === 'more' ? { ...this.opts } : this.opts[p]
    },
    addEventListener(e, f) {
      this.ev[e] = f
    }
  }
  const owner = S().active
  const fire = (name, e) => w.ev[name] && S().run(owner, () => w.ev[name](S().point(e)))
  if (type === 'CANVAS') {
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation()
      try {
        el.setPointerCapture(e.pointerId)
      } catch (x) {}
      fire('down', e)
    })
    el.addEventListener('pointermove', (e) => {
      if (e.buttons) fire('move', e)
    })
    el.addEventListener('pointerup', (e) => {
      e.stopPropagation()
      fire('up', e)
    })
  } else if (type === 'BUTTON') {
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation()
      w.pressed = true
      paint(w)
    })
    el.addEventListener('pointerup', (e) => {
      e.stopPropagation()
      w.pressed = false
      paint(w)
      w.opts.click_func && S().run(owner, () => w.opts.click_func(w))
    })
  } else {
    el.addEventListener('pointerup', (e) => {
      if (w.ev.up) {
        e.stopPropagation()
        fire('up', e)
      }
    })
  }
  S().layerOf(owner).appendChild(el)
  paint(w)
  return w
}
export const deleteWidget = (w) => w && w.el && w.el.remove()

export const getDeviceInfo = () => ({ width: 390, height: 450 })
export const px = (n) => n
export const localStorage = {
  getItem: (k, d) => (S().store.has(k) ? S().store.get(k) : d),
  setItem: (k, v) => S().store.set(k, String(v)),
  removeItem: (k) => S().store.delete(k)
}
export class Time {
  constructor() {
    this.d = new Date()
  }
  getFullYear() {
    return this.d.getFullYear()
  }
  getMonth() {
    return this.d.getMonth() + 1
  }
  getDate() {
    return this.d.getDate()
  }
  getDay() {
    return this.d.getDay() || 7
  }
}
export class Vibrator {
  setMode() {}
  start() {
    S().buzz()
  }
  stop() {}
}
export const VIBRATOR_SCENE_SHORT_LIGHT = 1
export const onKey = (o) => {
  S().keyFn = S().bind(o.callback)
}
export const offKey = () => {
  S().keyFn = null
}
export const onGesture = (o) => {
  S().gestureFn = S().bind(o.callback)
}
export const offGesture = () => {
  S().gestureFn = null
}
export const KEY_UP = 1
export const KEY_DOWN = 2
export const KEY_SELECT = 3
export const KEY_SHORTCUT = 4
export const KEY_EVENT_CLICK = 10
export const KEY_EVENT_DOUBLE_CLICK = 11
export const KEY_EVENT_LONG_PRESS = 12
export const GESTURE_LEFT = 20
export const GESTURE_RIGHT = 21
export const setScrollLock = () => {}
export const setPageBrightTime = () => {}
export const showToast = (o) => S().toast(o.content)
export const push = (o) => S().push(o.url, o.params)
export const back = () => S().back()
