export const THEMES = [
  { key: 'dark', label: 'Escuro', bg: '#111722', fg: '#f97316' },
  { key: 'light', label: 'Claro', bg: '#f4f6fa', fg: '#ea580c' },
  { key: 'alice', label: 'Alice Blue', bg: '#f0f8ff', fg: '#3f75a6' },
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

export function getTheme() {
  const t = localStorage.getItem('metas-theme') || 'dark'
  if (t !== 'custom') return t
  localStorage.setItem('metas-theme', 'alice')
  localStorage.removeItem('metas-custom-vars')
  localStorage.removeItem('metas-custom-colors')
  return 'alice'
}

export const getAccent = () => localStorage.getItem('metas-accent') || 'orange'

export function resolvedTheme(theme = getTheme()) {
  return theme === 'system' ? (media?.matches ? 'light' : 'dark') : theme
}

export function applyTheme() {
  const t = resolvedTheme()
  const root = document.documentElement
  root.dataset.theme = t
  root.dataset.accent = t === 'alice' ? 'orange' : getAccent()
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BG[t])
}

const AT = 'metas-appearance-at'
const touch = () => localStorage.setItem(AT, String(Date.now()))
const localAt = () => Number(localStorage.getItem(AT)) || 0

export function setTheme(t) {
  localStorage.setItem('metas-theme', t)
  touch()
  applyTheme()
}

export function setAccent(a) {
  localStorage.setItem('metas-accent', a)
  touch()
  applyTheme()
}

export const currentAppearance = () => ({ theme: getTheme(), accent: getAccent(), today_right: getTodayRight(), at: localAt() })

export const appearanceNewer = (remote) => localAt() > (Number(remote?.at) || 0)

export function adoptAppearance(remote) {
  if (!remote || !(Number(remote.at) > localAt())) return false
  if (THEMES.some((t) => t.key === remote.theme)) localStorage.setItem('metas-theme', remote.theme)
  if (ACCENTS.some((a) => a.key === remote.accent)) localStorage.setItem('metas-accent', remote.accent)
  if (typeof remote.today_right === 'boolean') localStorage.setItem('metas-today-right', remote.today_right ? '1' : '0')
  localStorage.setItem(AT, String(remote.at))
  applyTheme()
  return true
}

if (typeof window !== 'undefined') {
  applyTheme()
  media?.addEventListener?.('change', () => getTheme() === 'system' && applyTheme())
  window.addEventListener('storage', (e) => ['metas-theme', 'metas-accent'].includes(e.key) && applyTheme())
}

export const getTodayRight = () => localStorage.getItem('metas-today-right') === '1'
export function setTodayRight(on) {
  localStorage.setItem('metas-today-right', on ? '1' : '0')
  touch()
}
