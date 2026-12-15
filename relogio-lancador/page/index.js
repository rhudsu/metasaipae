// Lançador acessível para relógio com a parte de cima da tela sem toque.
//
// Layout (390x450, Bip 6):
//   0-70     barra de título do sistema
//   76-272   só exibição: posição, cartão do app (cor da categoria), próximo app,
//            linha de dica/estado
//   279-450  área de toque: lado esquerdo = anterior, meio = abrir,
//            lado direito = próximo. Arrastar também troca
//            (para a esquerda = próximo, para a direita = anterior).
//
// Treino: "Último treino" inicia direto o último treino usado; "Treino" abre a
// lista do relógio. Não dá para abrir um tipo específico (ver attempts()).
//
// Botão físico de baixo (SHORTCUT, e qualquer tecla que não seja HOME):
//   clique = abrir · toque longo = abrir · clique duplo = próximo
// Vibração: nenhuma ao trocar de app; leve ao abrir (ver HAPTICS).
import { createWidget, widget, prop, align, text_style, event } from '@zos/ui'
import {
  onKey, offKey, onGesture, offGesture, GESTURE_LEFT, GESTURE_RIGHT,
  KEY_HOME, KEY_SELECT, KEY_UP,
  KEY_EVENT_CLICK, KEY_EVENT_DOUBLE_CLICK, KEY_EVENT_LONG_PRESS, KEY_EVENT_PRESS, KEY_EVENT_RELEASE,
} from '@zos/interaction'
import { launchApp, checkSystemApp, home } from '@zos/router'
import { getDeviceInfo } from '@zos/device'
import { localStorage } from '@zos/storage'
import { Vibrator, VIBRATOR_SCENE_SHORT_LIGHT } from '@zos/sensor'
import { log } from '@zos/utils'
import { BasePage } from '@zeppos/zml/base-page'
import { buildItems, CATEGORIES } from '../utils/apps'
import { normalizeConfig } from '../utils/catalog'

const logger = log.getLogger('launcher')
const { width: W, height: H } = getDeviceInfo()
const S = W / 390 // escala para outras telas; no Bip 6 é 1
const sx = (v) => Math.round(v * S)
const sy = (v) => Math.round((v * H) / 450)

// Abaixo desta linha a tela responde ao toque (teste de grade: ~y 255).
const TOUCH_TOP = sy(279)

const C = {
  white: 0xffffff,
  muted: 0xaaaaaa,
  next: 0x9a9a9a,
  hint: 0xfac775,
  error: 0xff8a80,
  track: 0x333333,
  focus: 0xfac775,
  zone: 0x000000,
  divider: 0x262626,
  zoneSub: 0x8a8a8a,
  chevron: 0x9a9a9a,
  chevronHot: 0xfac775,
  pill: 0x16241c, // fundo da pílula "Abrir"
  pillHot: 0x23412f, // fundo ao tocar
  pillBorder: 0x2c4a38,
  pillText: 0x9fe1cb,
}

const HINT = 'Toque nos lados para trocar e no meio para abrir.'

// Arrastar: distância horizontal mínima (px) e intervalo mínimo entre trocas (ms).
const SWIPE_PX = sx(40)
const SWIPE_COOLDOWN_MS = 350

let items = []
let idx = 0
let ui = {}
let vibrator = null
let statusTimer = null
let drag = null
let lastSwipeAt = 0
let flashTimer = null

// ---------- utilidades ----------

// Vibração por evento. false = não vibra. Ajuste aqui se quiser mais ou menos.
const HAPTICS = {
  navigate: false, // trocar de app (botão ou toque)
  wrap: false, // voltar ao início/fim da lista
  open: VIBRATOR_SCENE_SHORT_LIGHT, // abrir um app
  error: false, // erro ao abrir
}

function vibrate(kind) {
  const mode = HAPTICS[kind]
  if (mode === false || mode === undefined) return
  try {
    if (!vibrator) vibrator = new Vibrator()
    vibrator.stop()
    vibrator.setMode({ mode })
    vibrator.start()
  } catch (e) {
    try { vibrator.start({ mode }) } catch (e2) {}
  }
}

function status(t, color, ms) {
  if (statusTimer) { clearTimeout(statusTimer); statusTimer = null }
  ui.status.setProperty(prop.MORE, { text: t, color: color || C.hint })
  logger.log(t)
  if (ms) statusTimer = setTimeout(() => ui.status.setProperty(prop.MORE, { text: '' }), ms)
}

function available(app) {
  if (app.exit || app.screen || app.mini) return true // checkSystemApp só vale para apps do sistema
  try {
    // Só descarta se o sistema disser explicitamente que não suporta.
    return checkSystemApp({ appId: app.id }) !== false
  } catch (e) {
    return true
  }
}

function label(x, y, w, h, size, color, opts) {
  return createWidget(widget.TEXT, {
    x, y, w, h, text: '', text_size: size, color,
    align_h: align.CENTER_H, align_v: align.CENTER_V, text_style: text_style.ELLIPSIS,
    ...(opts || {}),
  })
}


// ---------- tela ----------

// Tamanho do nome no cartão: 40 px para nomes curtos, diminuindo para os longos
// caberem inteiros numa linha (ex.: "Histórico treinos" fica com ~30 px).
const NAME_MAX = sx(40)
const NAME_MIN = sx(22)
const CHAR_W = 0.6 // largura média de um caractere em relação ao tamanho da fonte
function nameSize(t) {
  const fit = Math.floor(ui.nameW / (Math.max(1, t.length) * CHAR_W))
  return Math.max(NAME_MIN, Math.min(NAME_MAX, fit))
}

function render() {
  const cur = items[idx]
  const next = items[(idx + 1) % items.length]
  const cat = CATEGORIES[cur.cat] || CATEGORIES.sistema
  const fillW = Math.max(sx(8), Math.round((ui.fillGeo.maxW * (idx + 1)) / items.length))
  // Cada atualização é independente: se uma falhar, as outras continuam e o
  // erro aparece na linha de estado (antes, um erro na barra travava o resto).
  const errors = []
  const safe = (name, fn) => { try { fn() } catch (e) { errors.push(`${name}: ${(e && e.message) || e}`) } }
  safe('nome', () => ui.name.setProperty(prop.MORE, { text: cur.name, text_size: nameSize(cur.name) }))
  safe('próximo', () => ui.next.setProperty(prop.MORE, { text: `Próximo: ${next.name}` }))
  safe('contagem', () => ui.counter.setProperty(prop.MORE, { text: `${idx + 1} de ${items.length}` }))
  safe('categoria', () => ui.cat.setProperty(prop.MORE, { text: cat.label, color: cat.accent }))
  // FILL_RECT: envia posição e tamanho completos junto com o que muda.
  safe('barra', () => ui.fill.setProperty(prop.MORE, { ...ui.fillGeo.base, w: fillW }))
  safe('cartão', () => ui.card.setProperty(prop.MORE, { ...ui.cardGeo, color: cat.bg }))
  safe('borda', () => ui.focus.setProperty(prop.VISIBLE, false))
  if (errors.length) status(`erro na tela: ${errors.join('; ')}`.slice(0, 80), C.error)
  return errors.length === 0
}

function move(step) {
  const before = idx
  idx = (idx + step + items.length) % items.length
  const wrapped = (step > 0 && idx < before) || (step < 0 && idx > before)
  vibrate(wrapped ? 'wrap' : 'navigate')
  // Se o redesenho falhou, mantém o erro visível em vez de apagar a linha.
  if (!render()) return
  if (wrapped) status(step > 0 ? 'Início da lista' : 'Fim da lista', C.hint, 2000)
  else status('', C.hint)
}

// ---------- abrir apps ----------

// Formas de chamar um app do sistema. Se uma lançar erro, tenta a próxima.
// A que funcionar fica salva e passa a ser usada direto.
const VARIANTS = [
  (id) => launchApp({ appId: id, native: true }),
  (id) => launchApp({ appId: id, url: '', native: true }),
  (id) => launchApp({ appId: id, url: 'index', native: true }),
]

// Abrir um tipo de treino específico: testado no Bip 6 (dez/2026) e não dá.
// - Passar o tipo para SYSTEM_APP_SPORT (params, url, API antiga hmApp): abre a
//   tela geral de Treino ou dá erro.
// - Abrir tela interna pelo nome (launchApp({ url, native: true }), sem appId)
//   funciona: "SportScreen" inicia o último treino, "SportListScreen" abre a
//   lista. Mandar o tipo junto é ignorado: sempre abre o último treino.

// Lista de tentativas, na ordem. "save" = índice em VARIANTS a guardar quando der certo.
function attempts(app) {
  if (app.mini) {
    const m = app.mini
    return [
      { name: 'mini', run: () => launchApp({ appId: m.appId, url: m.url, params: m.params || {} }) },
      { name: 'mini2', run: () => launchApp({ appId: m.appId, url: m.url }) },
    ]
  }
  if (app.screen) {
    return [{ name: 'tela', run: () => launchApp({ url: app.screen, native: true }) }]
  }
  let first = 0
  try { first = Number(localStorage.getItem('variant', 0)) || 0 } catch (e) {}
  const order = [first, ...VARIANTS.map((_, i) => i).filter((i) => i !== first)]
  return order.map((v) => ({ name: `v${v + 1}`, save: v, run: () => VARIANTS[v](app.id) }))
}

function openCurrent() {
  const app = items[idx]
  try { localStorage.setItem('lastKey', app.key) } catch (e) {}
  vibrate('open')
  if (app.exit) {
    home()
    return
  }
  if (!app.screen && !app.mini && typeof app.id !== 'number') {
    status(`Não foi possível abrir ${app.name} (sem id)`, C.error)
    return
  }
  ui.focus.setProperty(prop.VISIBLE, true)
  status(`Abrindo ${app.name}…`, C.hint)
  // Sai do callback da tecla/botão antes de trocar de app.
  setTimeout(() => {
    const errors = []
    for (const a of attempts(app)) {
      try {
        a.run()
        if (a.save !== undefined) { try { localStorage.setItem('variant', a.save) } catch (e) {} }
        logger.log(`launchApp ${a.name} ok: ${app.name} id ${app.mini ? app.mini.appId : app.id}`)
        // Se o app não abrir, o lançador continua na tela: avisa depois de 2,5 s.
        statusTimer = setTimeout(() => {
          statusTimer = null
          try {
            ui.focus.setProperty(prop.VISIBLE, false)
            status(`${app.name} não abriu (${a.name}, id ${app.mini ? app.mini.appId : app.id})`, C.error)
          } catch (e) {}
        }, 2500)
        return
      } catch (e) {
        errors.push(`${a.name}: ${(e && e.message) || e}`)
      }
    }
    ui.focus.setProperty(prop.VISIBLE, false)
    vibrate('error')
    status(`Erro ao abrir ${app.name}. ${errors.join(' ')}`.slice(0, 70), C.error)
  }, 60)
}

// ---------- área de toque (metade de baixo) ----------
// Um CANVAS desenha a área e recebe os toques. Três partes:
//   esquerda  = app anterior   |   meio = abrir   |   direita = próximo app
// Arrastar também funciona: para a esquerda = próximo, para a direita = anterior.

// Fração da largura ocupada por cada lado; o meio fica com o resto.
const SIDE_FRACTION = 0.3
// Até quantos px o dedo pode se mexer e quanto tempo pode durar para contar como toque.
const TAP_PX = sx(18)
const TAP_MS = 700

function zoneText(t, cx, y, size, color) {
  const w = Math.round(t.length * size * 0.5)
  ui.swipe.drawText({ x: Math.max(4, Math.round(cx - w / 2)), y: Math.round(y), text: t, text_size: size, color })
}

function chevron(x, cy, dir, color) {
  // dir -1 = "<", 1 = ">"
  const a = sx(10) * dir
  const h = sy(14)
  ui.swipe.setPaint({ color, line_width: 3 })
  ui.swipe.drawLine({ x1: x - a, y1: cy - h, x2: x, y2: cy, color })
  ui.swipe.drawLine({ x1: x, y1: cy, x2: x - a, y2: cy + h, color })
}

function zoneBounds() {
  const { w } = ui.zone
  const left = Math.round(w * SIDE_FRACTION)
  const right = w - left
  return { left, right }
}

// hot: '' = normal, 'prev' | 'next' | 'open' = destaca a parte tocada
function drawZone(hot) {
  const { w, h } = ui.zone
  const { left, right } = zoneBounds()
  const cy = Math.round(h / 2) - sy(8)
  ui.swipe.clear({ x: 0, y: 0, w, h })
  ui.swipe.drawRect({ x1: 0, y1: 0, x2: w, y2: h, color: C.zone })

  // Linha fina no topo separando da parte de cima.
  ui.swipe.setPaint({ color: C.divider, line_width: 1 })
  ui.swipe.drawLine({ x1: sx(20), y1: 2, x2: w - sx(20), y2: 2, color: C.divider })

  // Lados: só a seta fina; fica âmbar quando tocada.
  const lx = Math.round(left / 2) + sx(8)
  const rx = right + Math.round((w - right) / 2) - sx(8)
  chevron(lx, cy, -1, hot === 'prev' ? C.chevronHot : C.chevron)
  chevron(rx, cy, 1, hot === 'next' ? C.chevronHot : C.chevron)

  // Meio: pílula escura com borda sutil e "Abrir" em verde-claro.
  const pw = sx(134)
  const ph = sy(56)
  pill(Math.round(w / 2), cy, pw + 2, ph + 2, C.pillBorder)
  pill(Math.round(w / 2), cy, pw, ph, hot === 'open' ? C.pillHot : C.pill)
  zoneText('Abrir', w / 2, cy - sy(14), sx(24), hot === 'open' ? C.white : C.pillText)

  // Dica discreta embaixo.
  zoneText('toque nos lados ou arraste', w / 2, cy + ph / 2 + sy(14), sx(14), C.zoneSub)
}

// Retângulo de pontas redondas preenchido (retângulo + dois círculos).
function pill(cx, cy, w, h, color) {
  const r = Math.round(h / 2)
  ui.swipe.drawRect({ x1: cx - Math.round(w / 2) + r, y1: cy - r, x2: cx + Math.round(w / 2) - r, y2: cy + r, color })
  ui.swipe.drawCircle({ center_x: cx - Math.round(w / 2) + r, center_y: cy, radius: r, color })
  ui.swipe.drawCircle({ center_x: cx + Math.round(w / 2) - r, center_y: cy, radius: r, color })
}

function flash(kind) {
  if (flashTimer) clearTimeout(flashTimer)
  try { drawZone(kind) } catch (e) {}
  flashTimer = setTimeout(() => { flashTimer = null; try { drawZone('') } catch (e) {} }, 220)
}

function swipe(step) {
  const now = Date.now()
  // Evita trocar duas vezes quando o arrastar e o gesto do sistema chegam juntos.
  if (now - lastSwipeAt < SWIPE_COOLDOWN_MS) return
  lastSwipeAt = now
  flash(step > 0 ? 'next' : 'prev')
  move(step)
}

// O sistema pode mandar coordenadas da tela inteira ou relativas ao widget.
// A área começa bem abaixo da própria altura (y 285 > altura 155), então dá
// para saber qual é pelo y e converter para x relativo à área.
function localX(x, y) {
  return y >= ui.zone.y - 2 ? x - ui.zone.x : x
}

function tap(x, y) {
  const lx = localX(x, y)
  const { left, right } = zoneBounds()
  if (lx < left) { flash('prev'); move(-1) }
  else if (lx > right) { flash('next'); move(1) }
  else { flash('open'); openCurrent() }
}

function checkDrag(x, y) {
  if (!drag || drag.fired) return
  const dx = x - drag.x
  const dy = y - drag.y
  drag.maxMove = Math.max(drag.maxMove, Math.abs(dx), Math.abs(dy))
  if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.2) {
    drag.fired = true // uma troca por arrastada
    swipe(dx < 0 ? 1 : -1) // para a esquerda = próximo
  }
}

function onZoneDown(info) { drag = { x: info.x, y: info.y, t: Date.now(), fired: false, maxMove: 0 } }
function onZoneMove(info) { checkDrag(info.x, info.y) }
function onZoneUp(info) {
  if (!drag) return
  checkDrag(info.x, info.y)
  // Não arrastou, quase não mexeu o dedo e foi rápido: é um toque.
  if (!drag.fired && drag.maxMove < TAP_PX && Date.now() - drag.t < TAP_MS) tap(drag.x, drag.y)
  drag = null
}

// Reserva: se o sistema reconhecer o gesto antes do widget, usa o gesto.
// Retornar true também impede que deslizar para a direita feche o lançador.
function gestureHandler(g) {
  if (g === GESTURE_LEFT) { swipe(1); return true }
  if (g === GESTURE_RIGHT) { swipe(-1); return true }
  return false
}

// ---------- botões físicos ----------

function keyHandler(key, ev) {
  if (key === KEY_HOME) return false // mantém o HOME do sistema
  if (ev === KEY_EVENT_PRESS || ev === KEY_EVENT_RELEASE) return true
  if (key === KEY_UP && ev === KEY_EVENT_CLICK) { move(-1); return true }
  if (ev === KEY_EVENT_CLICK) { openCurrent(); return true }
  if (ev === KEY_EVENT_LONG_PRESS) { openCurrent(); return true }
  if (ev === KEY_EVENT_DOUBLE_CLICK) { move(1); return true }
  return true
}

// ---------- configuração vinda do celular ----------
// A lista (ordem e apps escondidos) é escolhida na página de configurações do
// app Zepp. O relógio guarda a última recebida em localStorage('config') para
// funcionar mesmo sem o celular por perto.

function storedConfig() {
  try { return normalizeConfig(localStorage.getItem('config', '')) } catch (e) { return normalizeConfig(null) }
}

// Troca a lista mantendo selecionado o mesmo app, se ele continuar visível.
function applyConfig(raw) {
  const cfg = normalizeConfig(raw)
  const json = JSON.stringify(cfg)
  let previous = ''
  try { previous = JSON.stringify(storedConfig()) } catch (e) {}
  const changed = json !== previous
  try { localStorage.setItem('config', json) } catch (e) {}
  if (!changed && items.length) return
  const curKey = items[idx] && items[idx].key
  items = buildItems(cfg, available)
  const i = items.findIndex((a) => a.key === curKey)
  idx = i >= 0 ? i : 0
  if (render() && changed) status('Lista atualizada pelo celular', C.hint, 2500)
}

Page(BasePage({
  onCall(req) {
    // A configuração mudou no celular com o Lançador aberto.
    if (req && req.method === 'CONFIG') applyConfig(req.result)
  },
  build() {
    items = buildItems(storedConfig(), available)
    let lastKey = ''
    try { lastKey = localStorage.getItem('lastKey', '') } catch (e) {}
    const found = items.findIndex((a) => a.key === lastKey)
    idx = found >= 0 ? found : 0

    const mx = sx(24)
    const cw = W - 2 * mx

    // Posição na lista + barra de progresso.
    ui.counter = label(mx, sy(72), sx(90), sy(28), sx(18), C.muted, { align_h: align.LEFT })
    const trackX = mx + sx(88)
    const trackW = W - mx - trackX
    ui.fillGeo = {
      maxW: trackW,
      base: { x: trackX, y: sy(83), w: sx(8), h: sy(6), radius: sy(3), color: C.white },
    }
    createWidget(widget.FILL_RECT, { ...ui.fillGeo.base, w: trackW, color: C.track })
    ui.fill = createWidget(widget.FILL_RECT, ui.fillGeo.base)

    // Cartão do app. "focus" é a borda amarela mostrada ao abrir.
    const cy = sy(106)
    const ch = sy(106)
    ui.focus = createWidget(widget.FILL_RECT, { x: mx - 4, y: cy - 4, w: cw + 8, h: ch + 8, radius: sx(24), color: C.focus })
    ui.cardGeo = { x: mx, y: cy, w: cw, h: ch, radius: sx(20) }
    ui.card = createWidget(widget.FILL_RECT, { ...ui.cardGeo, color: CATEGORIES.saude.bg })
    ui.cat = label(mx + sx(18), cy + sy(8), cw - sx(36), sy(26), sx(18), C.white, { align_h: align.LEFT })
    ui.nameW = cw - sx(28)
    ui.name = label(mx + sx(14), cy + sy(34), ui.nameW, sy(64), NAME_MAX, C.white, { align_h: align.LEFT })

    // Próximo app e linha de dica/estado (até 2 linhas).
    ui.next = label(sx(16), sy(218), W - sx(32), sy(28), sx(19), C.next)
    ui.status = label(sx(16), sy(246), W - sx(32), sy(32), sx(16), C.hint, { text_style: text_style.WRAP })

    // Área de arrastar (metade de baixo, onde o toque funciona).
    const zx = sx(20)
    const zy = TOUCH_TOP + sy(6)
    ui.zone = { x: zx, y: zy, w: W - 2 * zx, h: H - zy - sy(10) }
    ui.swipe = createWidget(widget.CANVAS, ui.zone)
    drawZone('')
    ui.swipe.addEventListener(event.CLICK_DOWN, onZoneDown)
    ui.swipe.addEventListener(event.MOVE, onZoneMove)
    ui.swipe.addEventListener(event.CLICK_UP, onZoneUp)

    render()
    status(HINT, C.hint, 6000)
    onKey({ callback: keyHandler })
    onGesture({ callback: gestureHandler })

    // Pede ao celular a configuração atual. Sem conexão, segue com a guardada.
    try {
      this.request({ method: 'GET_CONFIG' })
        .then((res) => { if (res && res.result) applyConfig(res.result) })
        .catch(() => {})
    } catch (e) {}
  },
  onResume() {
    // Voltou de um app: limpa o aviso de "não abriu" e a borda.
    try {
      if (statusTimer) { clearTimeout(statusTimer); statusTimer = null }
      ui.focus.setProperty(prop.VISIBLE, false)
      status('', C.hint)
    } catch (e) {}
  },
  onDestroy() {
    try { offKey() } catch (e) {}
    try { offGesture() } catch (e) {}
    try { if (flashTimer) clearTimeout(flashTimer) } catch (e) {}
    try { if (vibrator) vibrator.stop() } catch (e) {}
  },
}))
