import { CUSTOM_DEFAULT, customVars } from './palette'

export const THEMES = [
  { key: 'dark', label: 'Escuro', bg: '#111722', fg: '#f97316' },
  { key: 'light', label: 'Claro', bg: '#f4f6fa', fg: '#ea580c' },
  { key: 'alice', label: 'Alice Blue', bg: '#f0f8ff', fg: '#3f75a6' },
  { key: 'custom', label: 'Personalizado', bg: 'linear-gradient(135deg, #b3a6ed 50%, #cdc8e8 50%)', fg: '#71d18f' },
  { key: 'system', label: 'Sistema', bg: 'linear-gradient(135deg, #111722 50%, #f4f6fa 50%)', fg: '#f97316' },
]

export const ACCENTS = [
  { key: 'orange', label: 'Laranja', color: '#f97316' },
  { key: 'blue', label: 'Azul', color: '#60a5fa' },
  { key: 'pink', label: 'Rosa', color: '#f472b6' },
  { key: 'purple', label: 'Roxo', color: '#a78bfa' },
  { key: 'teal', label: 'Turquesa', color: '#2dd4bf' },
  { key: 'alice', label: 'Alice Blue', color: '#f0f8ff' },
]

const BG = { dark: '#111722', light: '#f4f6fa', alice: '#f0f8ff' }
const media = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-color-scheme: light)') : null

export const getTheme = () => localStorage.getItem('metas-theme') || 'dark'
export const getAccent = () => localStorage.getItem('metas-accent') || 'orange'

export function resolvedTheme(theme = getTheme()) {
  return theme === 'system' ? (media?.matches ? 'light' : 'dark') : theme
}

export function getCustomColors() {
  try {
    return { ...CUSTOM_DEFAULT, ...JSON.parse(localStorage.getItem('metas-custom-colors') || '{}') }
  } catch {
    return { ...CUSTOM_DEFAULT }
  }
}

export function setCustomColors(colors) {
  localStorage.setItem('metas-custom-colors', JSON.stringify(colors))
  applyTheme()
}

export function applyTheme() {
  const t = resolvedTheme()
  const custom = t === 'custom'
  const root = document.documentElement
  root.dataset.theme = custom ? 'alice' : t
  root.dataset.accent = custom || t === 'alice' ? 'orange' : getAccent()
  const vars = custom ? customVars(getCustomColors()) : {}
  for (const k of Object.keys(customVars({}))) root.style.removeProperty(k)
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v)
  if (custom) localStorage.setItem('metas-custom-vars', JSON.stringify(vars))
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', custom ? vars['--tabbar-bg'] : BG[t])
}

export function setTheme(t) {
  localStorage.setItem('metas-theme', t)
  applyTheme()
}

export function setAccent(a) {
  localStorage.setItem('metas-accent', a)
  applyTheme()
}

if (typeof window !== 'undefined') {
  applyTheme()
  media?.addEventListener?.('change', () => getTheme() === 'system' && applyTheme())
}

export const getTodayRight = () => localStorage.getItem('metas-today-right') === '1'
export const setTodayRight = (on) => localStorage.setItem('metas-today-right', on ? '1' : '0')
