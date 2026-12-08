export const CUSTOM_SLOTS = [
  { key: 'nav', label: 'Navegação', hint: 'Barra de baixo e fundos' },
  { key: 'selected', label: 'Itens selecionados', hint: 'Botões e o que está escolhido' },
  { key: 'done', label: 'Feito', hint: 'Metas cumpridas e progresso' },
  { key: 'notice', label: 'Avisos', hint: 'Mensagens no topo da tela' },
]

export const CUSTOM_DEFAULT = { nav: '#b3a6ed', selected: '#71d18f', done: '#00ff50', notice: '#cdc8e8' }
export const ALICE_COLORS = { nav: '#f0f8ff', selected: '#3f75a6', done: '#16a34a', notice: '#0b2540' }

const DARK = '#0b2540'
const WHITE = '#ffffff'

export const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v || '')

export function rgb(hex) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const toHex = (c) => '#' + c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('')

export function mix(a, b, amountOfA) {
  const x = rgb(a), y = rgb(b)
  return toHex(x.map((v, i) => v * amountOfA + y[i] * (1 - amountOfA)))
}

export function luminance(hex) {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

export function darkEnough(color, bg, min = 4.5) {
  let c = color
  for (let i = 0; i < 40 && contrast(c, bg) < min; i++) c = mix(c, DARK, 0.9)
  return c
}

export function tint(color, target) {
  const toward = luminance(color) < target ? WHITE : DARK
  let lo = 0, hi = 1
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2
    if ((luminance(mix(color, toward, mid)) < target) === (toward === WHITE)) hi = mid
    else lo = mid
  }
  return mix(color, toward, (lo + hi) / 2)
}

const L = (hex) => luminance(hex)

export const textOn = (bg) => (contrast(DARK, bg) >= contrast(WHITE, bg) ? DARK : WHITE)

export function customVars(colors) {
  const c = { ...CUSTOM_DEFAULT, ...colors }
  for (const k of Object.keys(CUSTOM_DEFAULT)) if (!isHex(c[k])) c[k] = CUSTOM_DEFAULT[k]
  const bg = tint(c.nav, L('#f0f8ff'))
  const surface = WHITE
  const rgbOf = (h) => rgb(h).join(' ')
  return {
    '--bg': bg,
    '--surface': surface,
    '--surface-2': tint(c.nav, L('#e2effb')),
    '--border': tint(c.nav, L('#c3d7eb')),
    '--heat-empty': tint(c.nav, L('#d9e7f4')),
    '--muted-bar': tint(c.nav, L('#d9e7f4')),
    '--shimmer': tint(c.nav, L('#f7fbff')),
    '--tabbar-bg': c.nav,
    '--tabbar-text': darkEnough(mix(textOn(c.nav), c.nav, 0.75), c.nav, 4.5),
    '--tabbar-active': darkEnough(c.selected, c.nav, 3),
    '--primary': c.selected,
    '--primary-rgb': rgbOf(c.selected),
    '--primary-text': darkEnough(c.selected, bg),
    '--on-primary': textOn(c.selected),
    '--ring': c.selected,
    '--success': c.done,
    '--success-rgb': rgbOf(c.done),
    '--success-text': darkEnough(c.done, surface),
    '--on-success': textOn(c.done),
    '--toast-bg': c.notice,
    '--toast-text': textOn(c.notice),
  }
}
