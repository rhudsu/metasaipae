const phone = () => matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 520

function angle() {
  const a = screen.orientation?.angle ?? window.orientation ?? 0
  return ((a % 360) + 360) % 360
}

export function keepPortrait() {
  if (typeof window === 'undefined') return
  if (matchMedia('(display-mode: standalone)').matches) screen.orientation?.lock?.('portrait').catch(() => {})
  const root = document.documentElement
  const update = () => {
    const a = angle()
    const rot = innerWidth > innerHeight && phone() ? (a === 270 ? '-90' : '90') : null
    if (rot) root.dataset.rot = rot
    else delete root.dataset.rot
  }
  update()
  addEventListener('resize', update)
  addEventListener('orientationchange', () => setTimeout(update, 50))
  screen.orientation?.addEventListener?.('change', update)
}
