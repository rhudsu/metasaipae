// Menu inicial do Teste de Toque.
// O menu é desenhado num CANVAS e trata os toques por coordenada, em vez de usar
// BUTTON. Assim cada toque deixa um ponto azul onde a tela o registrou e o
// número x,y aparece no rodapé: se você toca numa opção e o ponto aparece em
// outro lugar (ou não aparece), isso já é um sintoma do defeito.
// A opção só abre se o dedo descer e subir dentro dela.
import { createWidget, widget, event } from '@zos/ui'
import { push } from '@zos/router'
import { W, H, enterTestMode, leaveTestMode, getLogger } from '../utils/common'

const logger = getLogger('menu')

// De cima para baixo. A grade fica embaixo para ser alcançável mesmo se a parte
// de cima da tela não responder.
const TESTS = [
  ['Toques fantasma', 'page/ghost', 0x1f3b57],
  ['Precisão (alvos)', 'page/targets', 0x1f4a3b],
  ['Grade / zonas mortas', 'page/grid', 0x4a3b1f],
]

const TOP = Math.round(H * 0.17)
const BOTTOM = Math.round(H * 0.86)
const GAP = 10
const MX = Math.round(W * 0.07)
const BH = Math.round((BOTTOM - TOP - GAP * (TESTS.length - 1)) / TESTS.length)

let canvas, downIdx, busy

function region(i) {
  const y1 = TOP + i * (BH + GAP)
  return { x1: MX, y1, x2: W - MX, y2: y1 + BH }
}

function hit(x, y) {
  for (let i = 0; i < TESTS.length; i++) {
    const r = region(i)
    if (x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2) return i
  }
  return -1
}

function text(cx, y, t, size, color) {
  const w = Math.round(t.length * size * 0.5)
  canvas.drawText({ x: Math.max(4, Math.round(cx - w / 2)), y: Math.round(y), text: t, text_size: size, color })
}

function drawButton(i, pressed) {
  const r = region(i)
  const [label, , color] = TESTS[i]
  canvas.drawRect({ ...r, color: pressed ? 0x5a7a9a : color })
  text(W / 2, (r.y1 + r.y2) / 2 - 13, label, 24, 0xffffff)
}

function drawMenu() {
  canvas.clear({ x: 0, y: 0, w: W, h: H })
  text(W / 2, Math.round(H * 0.06), 'Teste de Toque', 28, 0xffffff)
  TESTS.forEach((_, i) => drawButton(i, false))
  footer('Ponto azul = onde a tela registrou')
}

function footer(t) {
  const y = BOTTOM + 6
  canvas.clear({ x: 0, y, w: W, h: H - y })
  text(W / 2, y + 4, t, 16, 0x999999)
}

function dot(x, y) {
  canvas.drawCircle({ center_x: x, center_y: y, radius: 6, color: 0x29d0ff })
}

Page({
  build() {
    // Bloqueia o deslizar para que gestos não engulam os toques do menu.
    enterTestMode()
    busy = false
    downIdx = -1
    canvas = createWidget(widget.CANVAS, { x: 0, y: 0, w: W, h: H })
    drawMenu()
    canvas.addEventListener(event.CLICK_DOWN, (info) => {
      if (busy) return
      downIdx = hit(info.x, info.y)
      if (downIdx >= 0) drawButton(downIdx, true)
      dot(info.x, info.y)
      footer(`toque em x=${info.x} y=${info.y}`)
      logger.log(`menu DOWN ${info.x},${info.y} -> ${downIdx}`)
    })
    canvas.addEventListener(event.CLICK_UP, (info) => {
      if (busy) return
      const upIdx = hit(info.x, info.y)
      logger.log(`menu UP ${info.x},${info.y} -> ${upIdx}`)
      if (downIdx >= 0) drawButton(downIdx, false)
      if (downIdx >= 0 && upIdx === downIdx) {
        busy = true
        const url = TESTS[upIdx][1]
        setTimeout(() => {
          busy = false
          push({ url })
        }, 250)
      } else if (downIdx >= 0 || upIdx >= 0) {
        footer(`soltou fora: x=${info.x} y=${info.y}`)
      }
      downIdx = -1
    })
  },
  onResume() {
    // Ao voltar de um teste, redesenha (pontos antigos somem).
    try { enterTestMode(); drawMenu() } catch (e) {}
  },
  onDestroy() {
    leaveTestMode()
  },
})
