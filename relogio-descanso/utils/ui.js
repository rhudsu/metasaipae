// Peças de tela reaproveitadas. Tela do Bip 6: 390 x 450, quadrada.
import * as hmUI from '@zos/ui'
import { getDeviceInfo } from '@zos/device'
import { px } from '@zos/utils'

export const { width: W, height: H } = getDeviceInfo()
export const M = px(18)
export const COLORS = {
  bg: 0x000000,
  card: 0x1c1c1e,
  text: 0xffffff,
  muted: 0x9a9aa0,
  primary: 0xf97316,
  success: 0x39d353,
  danger: 0xff5a52
}

// Guarda os widgets de uma tela para poder redesenhar tudo do zero.
export function canvas() {
  const list = []
  const add = (type, opts) => {
    const w = hmUI.createWidget(type, opts)
    list.push(w)
    return w
  }
  return {
    add,
    clear() {
      while (list.length) hmUI.deleteWidget(list.pop())
    },
    text(opts) {
      return add(hmUI.widget.TEXT, {
        color: COLORS.text,
        text_size: px(26),
        align_h: hmUI.align.LEFT,
        align_v: hmUI.align.CENTER_V,
        text_style: hmUI.text_style.ELLIPSIS,
        ...opts
      })
    },
    img(opts) {
      return add(hmUI.widget.IMG, opts)
    },
    rect(opts) {
      return add(hmUI.widget.FILL_RECT, { color: COLORS.card, radius: px(16), ...opts })
    },
    button(opts) {
      return add(hmUI.widget.BUTTON, {
        h: px(72),
        radius: px(36),
        text_size: px(28),
        color: COLORS.text,
        normal_color: COLORS.card,
        press_color: 0x3a3a3c,
        ...opts
      })
    },
    // Área tocável feita de retângulo + textos: o toque vale em qualquer parte.
    tappable(widgets, onTap) {
      for (const w of widgets) w.addEventListener(hmUI.event.CLICK_UP, onTap)
    }
  }
}

// Nome da meta grande, diminuindo para nomes longos.
export function nameSize(text) {
  const n = String(text || '').length
  return px(n <= 12 ? 40 : n <= 18 ? 34 : 28)
}

export const CENTER = hmUI.align.CENTER_H
export const RIGHT = hmUI.align.RIGHT
export const WRAP = hmUI.text_style.WRAP

export { px }
