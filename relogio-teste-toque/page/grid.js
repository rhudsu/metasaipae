// Teste 1: grade de cobertura.
// Passe o dedo por toda a tela. Cada célula tocada fica verde; células que
// nunca recebem toque indicam zona morta. Saltos bruscos de coordenada
// (o ponto "pula" longe do dedo) são desenhados em vermelho.
// Segure o dedo parado por 1,5 s para ver o relatório.
import { createWidget, widget, event, prop, align, text_style } from '@zos/ui'
import { W, H, insideScreen, enterTestMode, leaveTestMode, dist, getLogger } from '../utils/common'

const logger = getLogger('grid')

const COLS = 8
const ROWS = 9
const CW = W / COLS
const CH = H / ROWS
const JUMP_PX = 70 // distância entre dois MOVE seguidos considerada salto
const GAP_MS = 150 // intervalo entre MOVE seguidos considerado travada
const LONG_MS = 1500 // toque longo parado abre o relatório
const STILL_PX = 12

const C_GRID = 0x333333
const C_HIT = 0x0f5f2a
const C_TRAIL = 0x29d0ff
const C_JUMP = 0xff3b30
const C_DEAD = 0xffcc00

let canvas, overlayBg, overlayText, resetBtn
let s

function newState() {
  const required = []
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      // A célula conta se alguma parte dela estiver na área visível.
      let vis = false
      for (let i = 0; i <= 4 && !vis; i++) {
        for (let j = 0; j <= 4 && !vis; j++) {
          vis = insideScreen(c * CW + 2 + (i * (CW - 4)) / 4, r * CH + 2 + (j * (CH - 4)) / 4)
        }
      }
      required.push(vis)
    }
  }
  return {
    hits: new Array(COLS * ROWS).fill(0),
    required,
    down: 0, move: 0, up: 0,
    downWithoutUp: 0, upWithoutDown: 0,
    jumps: 0, gaps: 0, maxGapMs: 0, maxJumpPx: 0,
    isDown: false, last: null, lastT: 0,
    downT: 0, downPt: null, maxFromDown: 0,
    moveTimeMs: 0,
    overlay: false,
  }
}

function cellOf(x, y) {
  const c = Math.min(COLS - 1, Math.max(0, Math.floor(x / CW)))
  const r = Math.min(ROWS - 1, Math.max(0, Math.floor(y / CH)))
  return r * COLS + c
}

function cellRect(i, inset) {
  const c = i % COLS
  const r = Math.floor(i / COLS)
  return {
    x1: Math.round(c * CW + inset), y1: Math.round(r * CH + inset),
    x2: Math.round((c + 1) * CW - inset), y2: Math.round((r + 1) * CH - inset),
  }
}

function drawGrid() {
  canvas.clear({ x: 0, y: 0, w: W, h: H })
  canvas.setPaint({ color: C_GRID, line_width: 1 })
  for (let i = 0; i < COLS * ROWS; i++) {
    if (!s.required[i]) continue
    canvas.strokeRect({ ...cellRect(i, 0), color: C_GRID })
  }
}

function markCell(x, y) {
  const i = cellOf(x, y)
  if (s.hits[i] === 0) {
    canvas.drawRect({ ...cellRect(i, 1), color: C_HIT })
  }
  s.hits[i]++
}

function trail(x1, y1, x2, y2, color) {
  canvas.setPaint({ color, line_width: color === C_JUMP ? 4 : 2 })
  canvas.drawLine({ x1, y1, x2, y2, color })
}

function onDown(info) {
  if (s.overlay) return
  const x = info.x, y = info.y
  const now = Date.now()
  s.down++
  if (s.isDown) {
    s.downWithoutUp++
    logger.log(`DOWN sem UP anterior em ${x},${y}`)
  }
  s.isDown = true
  s.last = { x, y }
  s.lastT = now
  s.downT = now
  s.downPt = { x, y }
  s.maxFromDown = 0
  markCell(x, y)
  canvas.drawRect({ x1: x - 2, y1: y - 2, x2: x + 2, y2: y + 2, color: 0xffffff })
}

function onMove(info) {
  if (s.overlay) return
  const x = info.x, y = info.y
  const now = Date.now()
  s.move++
  if (!s.isDown) {
    // MOVE sem DOWN: o sistema perdeu o início do toque.
    s.upWithoutDown++
    s.isDown = true
    s.last = { x, y }
    s.lastT = now
    s.downT = now
    s.downPt = { x, y }
  }
  const d = dist(x, y, s.last.x, s.last.y)
  const dt = now - s.lastT
  s.moveTimeMs += dt
  if (dt > s.maxGapMs) s.maxGapMs = dt
  if (dt > GAP_MS) s.gaps++
  if (d > JUMP_PX) {
    s.jumps++
    if (d > s.maxJumpPx) s.maxJumpPx = Math.round(d)
    logger.log(`SALTO ${Math.round(d)}px de ${s.last.x},${s.last.y} para ${x},${y} em ${dt}ms`)
    trail(s.last.x, s.last.y, x, y, C_JUMP)
  } else {
    // Preenche as células entre os dois pontos para não deixar buracos falsos.
    const steps = Math.max(1, Math.ceil(d / (Math.min(CW, CH) / 2)))
    for (let k = 1; k <= steps; k++) {
      markCell(s.last.x + ((x - s.last.x) * k) / steps, s.last.y + ((y - s.last.y) * k) / steps)
    }
    trail(s.last.x, s.last.y, x, y, C_TRAIL)
  }
  markCell(x, y)
  s.maxFromDown = Math.max(s.maxFromDown, dist(x, y, s.downPt.x, s.downPt.y))
  s.last = { x, y }
  s.lastT = now
  if (s.maxFromDown < STILL_PX && now - s.downT > LONG_MS) showReport()
}

function onUp(info) {
  if (s.overlay) return
  s.up++
  if (!s.isDown) {
    s.upWithoutDown++
    logger.log(`UP sem DOWN em ${info.x},${info.y}`)
  }
  const held = Date.now() - s.downT
  s.isDown = false
  if (s.downPt && s.maxFromDown < STILL_PX && held > LONG_MS) showReport()
}

function coverage() {
  let need = 0, got = 0
  const dead = []
  for (let i = 0; i < COLS * ROWS; i++) {
    if (!s.required[i]) continue
    need++
    if (s.hits[i] > 0) got++
    else dead.push(i)
  }
  return { need, got, dead }
}

function showReport() {
  if (s.overlay) return
  s.overlay = true
  s.isDown = false
  const cov = coverage()
  // Destaca na grade as células que nunca receberam toque.
  for (const i of cov.dead) {
    canvas.setPaint({ color: C_DEAD, line_width: 2 })
    canvas.strokeRect({ ...cellRect(i, 2), color: C_DEAD })
  }
  const rate = s.moveTimeMs > 0 ? Math.round((s.move * 1000) / s.moveTimeMs) : 0
  const deadNames = cov.dead.slice(0, 8).map((i) => `L${Math.floor(i / COLS) + 1}C${(i % COLS) + 1}`).join(' ')
  const lines = [
    `Cobertura: ${cov.got}/${cov.need} (${Math.round((cov.got * 100) / cov.need)}%)`,
    cov.dead.length ? `Sem toque: ${deadNames}${cov.dead.length > 8 ? '...' : ''}` : 'Nenhuma célula sem toque',
    `DOWN/MOVE/UP: ${s.down}/${s.move}/${s.up}`,
    `DOWN sem UP: ${s.downWithoutUp}  UP/MOVE órfão: ${s.upWithoutDown}`,
    `Saltos >${JUMP_PX}px: ${s.jumps} (maior ${s.maxJumpPx}px)`,
    `Travadas >${GAP_MS}ms: ${s.gaps} (maior ${s.maxGapMs}ms)`,
    `Taxa ~${rate} eventos/s`,
    'Toque aqui p/ fechar',
  ]
  const txt = lines.join('\n')
  logger.log('RELATORIO\n' + txt)
  overlayBg.setProperty(prop.VISIBLE, true)
  overlayText.setProperty(prop.MORE, { text: txt })
  overlayText.setProperty(prop.VISIBLE, true)
  resetBtn.setProperty(prop.VISIBLE, true)
}

function hideReport() {
  overlayBg.setProperty(prop.VISIBLE, false)
  overlayText.setProperty(prop.VISIBLE, false)
  resetBtn.setProperty(prop.VISIBLE, false)
  // Pequena pausa para o toque que fechou o relatório não contar no teste.
  setTimeout(() => { s.overlay = false }, 300)
}

Page({
  build() {
    enterTestMode()
    s = newState()
    canvas = createWidget(widget.CANVAS, { x: 0, y: 0, w: W, h: H })
    drawGrid()
    canvas.addEventListener(event.CLICK_DOWN, onDown)
    canvas.addEventListener(event.MOVE, onMove)
    canvas.addEventListener(event.CLICK_UP, onUp)

    const ox = Math.round(W * 0.08)
    const oy = Math.round(H * 0.12)
    const ow = W - 2 * ox
    const oh = H - 2 * oy
    overlayBg = createWidget(widget.FILL_RECT, { x: ox, y: oy, w: ow, h: oh, radius: 20, color: 0x101820 })
    overlayText = createWidget(widget.TEXT, {
      x: ox + 12, y: oy + 10, w: ow - 24, h: oh - 90,
      text: '', text_size: 20, color: 0xffffff,
      align_h: align.LEFT, align_v: align.TOP, text_style: text_style.WRAP,
    })
    resetBtn = createWidget(widget.BUTTON, {
      x: ox + 40, y: oy + oh - 70, w: ow - 80, h: 56, radius: 28,
      normal_color: 0x3a3a3a, press_color: 0x5a5a5a,
      text: 'Reiniciar teste', text_size: 22, color: 0xffffff,
      click_func: () => { s = newState(); s.overlay = true; drawGrid(); hideReport() },
    })
    overlayBg.addEventListener(event.CLICK_UP, hideReport)
    overlayText.addEventListener(event.CLICK_UP, hideReport)
    overlayBg.setProperty(prop.VISIBLE, false)
    overlayText.setProperty(prop.VISIBLE, false)
    resetBtn.setProperty(prop.VISIBLE, false)
  },
  onDestroy() {
    leaveTestMode()
  },
})
