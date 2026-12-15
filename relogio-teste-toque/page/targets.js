// Teste 2: precisão.
// Aparecem 9 alvos (cantos, bordas e centro), 2 rodadas. Toque no centro de cada
// um. O app mede a distância entre o alvo e o ponto que a tela registrou.
// Desvio igual em todos os alvos = calibração deslocada.
// Desvio grande só numa região = defeito local no sensor/película.
import { createWidget, widget, event } from '@zos/ui'
import { W, H, ROUND, enterTestMode, leaveTestMode, dist, getLogger } from '../utils/common'

const logger = getLogger('targets')
const ROUNDS = 2
const SHIFT_PX = 12 // desvio médio acima disso sugere calibração deslocada
const LOCAL_PX = 35 // erro médio acima disso num alvo sugere defeito local

const m = ROUND ? 0.22 : 0.16
const XS = [Math.round(W * m), Math.round(W / 2), Math.round(W * (1 - m))]
const YS = [Math.round(H * m), Math.round(H / 2), Math.round(H * (1 - m))]
const NAMES = [
  ['sup. esq.', 'sup. centro', 'sup. dir.'],
  ['meio esq.', 'centro', 'meio dir.'],
  ['inf. esq.', 'inf. centro', 'inf. dir.'],
]
const TARGETS = []
for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) TARGETS.push({ x: XS[c], y: YS[r], name: NAMES[r][c] })

let canvas, step, samples, finished, busy

function text(x, y, t, size, color) {
  // drawText posiciona pelo canto superior esquerdo; centraliza aproximadamente.
  const w = Math.round(t.length * size * 0.5)
  canvas.drawText({ x: Math.max(4, Math.round(x - w / 2)), y: Math.round(y), text: t, text_size: size, color })
}

function drawTarget() {
  canvas.clear({ x: 0, y: 0, w: W, h: H })
  const t = TARGETS[step % TARGETS.length]
  canvas.setPaint({ color: 0xffffff, line_width: 2 })
  canvas.strokeCircle({ center_x: t.x, center_y: t.y, radius: 22, color: 0xffffff })
  canvas.drawLine({ x1: t.x - 32, y1: t.y, x2: t.x + 32, y2: t.y, color: 0xffffff })
  canvas.drawLine({ x1: t.x, y1: t.y - 32, x2: t.x, y2: t.y + 32, color: 0xffffff })
  canvas.drawCircle({ center_x: t.x, center_y: t.y, radius: 3, color: 0xff3b30 })
  const ty = t.y < H / 2 ? H * 0.62 : H * 0.3
  text(W / 2, ty, `Alvo ${step + 1}/${TARGETS.length * ROUNDS}`, 26, 0xffffff)
  text(W / 2, ty + 36, 'toque no centro', 22, 0xaaaaaa)
}

function onDown(info) {
  if (busy) return
  if (finished) { restart(); return }
  const t = TARGETS[step % TARGETS.length]
  const dx = info.x - t.x
  const dy = info.y - t.y
  samples[step % TARGETS.length].push({ dx, dy })
  logger.log(`alvo ${t.name} (${t.x},${t.y}) toque (${info.x},${info.y}) dx=${dx} dy=${dy}`)
  // Mostra rapidamente onde o toque foi registrado.
  canvas.drawCircle({ center_x: info.x, center_y: info.y, radius: 6, color: 0x29d0ff })
  busy = true
  setTimeout(() => {
    busy = false
    step++
    if (step >= TARGETS.length * ROUNDS) showResult()
    else drawTarget()
  }, 350)
}

function showResult() {
  finished = true
  canvas.clear({ x: 0, y: 0, w: W, h: H })
  let sx = 0, sy = 0, n = 0, worst = null, worstErr = 0, sumErr = 0
  const bad = []
  TARGETS.forEach((t, i) => {
    const list = samples[i]
    if (!list.length) return
    const ax = list.reduce((a, p) => a + p.dx, 0) / list.length
    const ay = list.reduce((a, p) => a + p.dy, 0) / list.length
    const err = list.reduce((a, p) => a + Math.sqrt(p.dx * p.dx + p.dy * p.dy), 0) / list.length
    sx += ax; sy += ay; n++; sumErr += err
    if (err > worstErr) { worstErr = err; worst = t }
    if (err > LOCAL_PX) bad.push(t.name)
    // Seta do alvo até o ponto médio registrado (vermelho se o erro for grande).
    const col = err > LOCAL_PX ? 0xff3b30 : err > SHIFT_PX ? 0xffcc00 : 0x34c759
    canvas.setPaint({ color: col, line_width: 3 })
    canvas.strokeCircle({ center_x: t.x, center_y: t.y, radius: 14, color: col })
    canvas.drawLine({ x1: t.x, y1: t.y, x2: Math.round(t.x + ax), y2: Math.round(t.y + ay), color: col })
  })
  const mx = Math.round(sx / n), my = Math.round(sy / n)
  const mean = Math.round(sumErr / n)
  let diag
  if (Math.abs(mx) > SHIFT_PX || Math.abs(my) > SHIFT_PX) diag = 'Deslocamento geral: calibração'
  else if (bad.length) diag = 'Erro local: ' + bad.join(', ')
  else diag = 'Precisão normal'
  const y0 = H * 0.36
  text(W / 2, y0, diag, 22, 0xffffff)
  text(W / 2, y0 + 32, `Erro médio ${mean}px`, 20, 0xaaaaaa)
  text(W / 2, y0 + 58, `Desvio médio dx ${mx} dy ${my}`, 20, 0xaaaaaa)
  text(W / 2, y0 + 84, `Pior: ${worst ? worst.name : '-'} ${Math.round(worstErr)}px`, 20, 0xaaaaaa)
  text(W / 2, y0 + 120, 'toque p/ repetir', 18, 0x777777)
  logger.log(`RESULTADO ${diag} | erro medio ${mean}px | dx ${mx} dy ${my} | pior ${worst && worst.name} ${Math.round(worstErr)}px`)
}

function restart() {
  step = 0
  finished = false
  busy = true
  samples = TARGETS.map(() => [])
  drawTarget()
  setTimeout(() => { busy = false }, 400)
}

Page({
  build() {
    enterTestMode()
    canvas = createWidget(widget.CANVAS, { x: 0, y: 0, w: W, h: H })
    canvas.addEventListener(event.CLICK_DOWN, onDown)
    restart()
  },
  onDestroy() {
    leaveTestMode()
  },
})
