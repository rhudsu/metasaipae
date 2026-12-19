let deferred = null
const listeners = new Set()

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e
    listeners.forEach((f) => f())
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    listeners.forEach((f) => f())
  })
}

export const isStandalone = () =>
  inAndroidApp() || window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true

const ANDROID_APP = 'app.metasaipae.pulseira'

// O app Android (relogio-miband/android) abre o site com ?app=android; num convite ou link, só o referrer diz que veio dele.
export function detectAndroidApp(search, referrer, store) {
  if (new URLSearchParams(search).get('app') === 'android' || referrer.startsWith(`android-app://${ANDROID_APP}`)) store.setItem('app-android', '1')
  return store.getItem('app-android') === '1'
}

let androidApp = false
try {
  androidApp = detectAndroidApp(window.location.search, document.referrer, window.sessionStorage)
} catch {}
export const inAndroidApp = () => androidApp

// Abre a tela da pulseira, que é nativa.
export const BAND_SCREEN = `intent://pulseira#Intent;scheme=metas;package=${ANDROID_APP};end`

// Volta para o app depois de conectar os widgets.
export const WIDGETS_DONE = `intent://conectado#Intent;scheme=metas;package=${ANDROID_APP};end`

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export const isMobile = () => isIOS() || /android|mobile/i.test(navigator.userAgent)

export const canPrompt = () => !!deferred

export function onInstallChange(f) {
  listeners.add(f)
  return () => listeners.delete(f)
}

export async function promptInstall() {
  if (!deferred) return false
  deferred.prompt()
  const { outcome } = await deferred.userChoice
  deferred = null
  listeners.forEach((f) => f())
  return outcome === 'accepted'
}
