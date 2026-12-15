// Teste 3: toques fantasma.
// Toque uma vez para iniciar, solte e NÃO toque mais. Durante 30 s qualquer
// evento de toque recebido é fantasma (a tela "se toca sozinha"); cada um vira
// um ponto vermelho na posição em que apareceu.
import { createWidget, widget, event } from '@zos/ui'
import { W, H, enterTestMode, leaveTestMode, getLogger } from '../utils/common'

const logger = getLogger('ghost')
const DURATION_S = 30
const ARM_DELAY_MS = 2000 // tempo para afastar o dedo depois do toque inicial

let canvas, phase, ghosts, remaining, timer, firstT, lastT

function text(y, t, size, color) {
  const w = Math.round(t.length * size * 0.5)
  canvas.drawText({ x: Math.max(4, Math.round((W - w) / 2)), y: Math.round(y), text: t, text_size: size, color })
}

function screenIdle() {
  phase = 'idle'
  canvas.clear({ x: 0, y: 0, w: W, h: H })
  text(H * 0.3, 'Toques fantasma', 28, 0xffffff)
  text(H * 0.42, 'Limpe e seque a tela,', 20, 0xaaaaaa)
  text(H * 0.48, 'apoie o relógio na mesa,', 20, 0xaaaaaa)
  text(H * 0.54, 'toque 1x e solte.', 20, 0xaaaaaa)
  text(H * 0.66, `Não toque por ${DURATION_S}s`, 22, 0xffcc00)
}

function drawCountdown() {
  canvas.clear({ x: 0, y: Math.round(H * 0.4), w: W, h: 90 })
  text(H * 0.4, `${remaining}s`, 48, 0xffffff)
  text(H * 0.4 + 60, `fantasmas: ${ghosts.length}`, 22, ghosts.length ? 0xff3b30 : 0x34c759)
}

function arm() {
  phase = 'arming'
  canvas.clear({ x: 0, y: 0, w: W, h: H })
  text(H * 0.45, 'Afaste o dedo...', 24, 0xffcc00)
  setTimeout(() => {
    phase = 'watching'
    ghosts = []
    remaining = DURATION_S
    canvas.clear({ x: 0, y: 0, w: W, h: H })
    drawCountdown()
    timer = setInterval(() => {
      remaining--
      if (remaining <= 0) finish()
      else drawCountdown()
    }, 1000)
  }, ARM_DELAY_MS)
}

function record(kind, info) {
  if (phase !== 'watching') return
  const now = Date.now()
  if (!ghosts.length) firstT = now
  lastT = now
  ghosts.push({ kind, x: info.x, y: info.y })
  logger.log(`FANTASMA ${kind} em ${info.x},${info.y}`)
  canvas.drawCircle({ center_x: info.x, center_y: info.y, radius: 5, color: 0xff3b30 })
  drawCountdown()
}

function finish() {
  clearInterval(timer)
  phase = 'done'
  canvas.clear({ x: 0, y: Math.round(H * 0.3), w: W, h: Math.round(H * 0.45) })
  if (!ghosts.length) {
    text(H * 0.38, 'Nenhum toque fantasma', 24, 0x34c759)
    text(H * 0.46, `em ${DURATION_S}s`, 20, 0xaaaaaa)
  } else {
    const downs = ghosts.filter((g) => g.kind === 'DOWN').length
    let sx = 0, sy = 0
    ghosts.forEach((g) => { sx += g.x; sy += g.y })
    const cx = Math.round(sx / ghosts.length), cy = Math.round(sy / ghosts.length)
    const region = `${cy < H / 3 ? 'topo' : cy > (2 * H) / 3 ? 'base' : 'meio'}/${cx < W / 3 ? 'esq.' : cx > (2 * W) / 3 ? 'dir.' : 'centro'}`
    text(H * 0.34, `${ghosts.length} eventos fantasma`, 24, 0xff3b30)
    text(H * 0.42, `${downs} toques iniciados`, 20, 0xaaaaaa)
    text(H * 0.48, `concentrados em: ${region}`, 20, 0xaaaaaa)
    text(H * 0.54, `duração ${Math.round((lastT - firstT) / 100) / 10}s`, 20, 0xaaaaaa)
  }
  text(H * 0.66, 'toque p/ repetir', 18, 0x777777)
  logger.log(`RESULTADO ${ghosts.length} eventos fantasma`)
}

Page({
  build() {
    enterTestMode()
    ghosts = []
    canvas = createWidget(widget.CANVAS, { x: 0, y: 0, w: W, h: H })
    canvas.addEventListener(event.CLICK_DOWN, (info) => {
      if (phase === 'idle') return
      if (phase === 'done') { screenIdle(); return }
      record('DOWN', info)
    })
    canvas.addEventListener(event.MOVE, (info) => record('MOVE', info))
    canvas.addEventListener(event.CLICK_UP, (info) => {
      if (phase === 'idle') { arm(); return }
      record('UP', info)
    })
    screenIdle()
  },
  onDestroy() {
    if (timer) clearInterval(timer)
    leaveTestMode()
  },
})
