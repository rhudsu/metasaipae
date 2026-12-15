// Utilidades compartilhadas pelas páginas de teste de toque.
import { getDeviceInfo, SCREEN_SHAPE_ROUND } from '@zos/device'
import { setPageBrightTime, pauseDropWristScreenOff, resetDropWristScreenOff } from '@zos/display'
import { onGesture, offGesture } from '@zos/interaction'
import { log } from '@zos/utils'

const info = getDeviceInfo()
export const W = info.width
export const H = info.height
export const ROUND = info.screenShape === SCREEN_SHAPE_ROUND
// Bip 6: tela 390x450 com cantos de raio 86 (~22% da largura).
export const CORNER_R = ROUND ? W / 2 : Math.round(W * 0.22)

export function getLogger(name) {
  return log.getLogger(name)
}

// O ponto (x, y) está dentro da área visível da tela?
export function insideScreen(x, y) {
  if (ROUND) {
    const dx = x - W / 2
    const dy = y - H / 2
    return dx * dx + dy * dy <= (W / 2) * (W / 2)
  }
  const r = CORNER_R
  const cx = x < r ? r : x > W - r ? W - r : x
  const cy = y < r ? r : y > H - r ? H - r : y
  const dx = x - cx
  const dy = y - cy
  return x >= 0 && y >= 0 && x <= W && y <= H && dx * dx + dy * dy <= r * r
}

// Mantém a tela ligada e bloqueia os gestos do sistema (deslizar para sair etc.)
// durante o teste. Para sair da página, use o botão físico.
export function enterTestMode() {
  try { setPageBrightTime({ brightTime: 600000 }) } catch (e) {}
  try { pauseDropWristScreenOff({ duration: 0 }) } catch (e) {}
  try { onGesture({ callback: () => true }) } catch (e) {}
}

export function leaveTestMode() {
  try { offGesture() } catch (e) {}
  try { resetDropWristScreenOff() } catch (e) {}
}

export function dist(ax, ay, bx, by) {
  const dx = ax - bx
  const dy = ay - by
  return Math.sqrt(dx * dx + dy * dy)
}
