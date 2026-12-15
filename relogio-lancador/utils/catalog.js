// Catálogo de apps do lançador, compartilhado por:
//   - page/index.js     (relógio)
//   - setting/index.js  (página de configurações no app Zepp do celular)
//   - app-side/index.js (serviço no celular que envia a configuração ao relógio)
// Não importe módulos @zos/* aqui: este arquivo também roda no celular.

export const CONFIG_KEY = 'launcherConfig'

// Cores escuras para o cartão (texto branco por cima) e cor clara do rótulo.
// "web" é a mesma cor em CSS, usada na página do celular.
export const CATEGORIES = {
  metas: { label: 'Metas', bg: 0x7c2d12, accent: 0xfdba74, web: '#F97316' },
  treino: { label: 'Treino', bg: 0x633806, accent: 0xfac775, web: '#BA7517' },
  saude: { label: 'Saúde', bg: 0x791f1f, accent: 0xf7c1c1, web: '#E24B4A' },
  tempo: { label: 'Tempo', bg: 0x0c447c, accent: 0xb5d4f4, web: '#378ADD' },
  util: { label: 'Utilidades', bg: 0x3c3489, accent: 0xcecbf6, web: '#7F77DD' },
  sistema: { label: 'Sistema', bg: 0x444441, accent: 0xd3d1c7, web: '#888780' },
}

// Ordem padrão. "key" é o identificador estável usado na configuração.
// "off: true" = escondido por padrão (fica no fim da lista; dá para ligar no celular).
export const CATALOG = [
  { key: 'metas', name: 'Metas de hoje', cat: 'metas' },
  { key: 'sport_last', name: 'Último treino', cat: 'treino' },
  { key: 'sport', name: 'Treino', cat: 'treino' },
  { key: 'sport_history', name: 'Histórico treinos', cat: 'treino' },
  { key: 'status', name: 'Atividade', cat: 'treino' },
  { key: 'hr', name: 'Freq. cardíaca', cat: 'saude' },
  { key: 'spo2', name: 'Oxigênio (SpO2)', cat: 'saude' },
  { key: 'stress', name: 'Estresse', cat: 'saude' },
  { key: 'measure', name: 'Medição rápida', cat: 'saude' },
  { key: 'sleep', name: 'Sono', cat: 'saude' },
  { key: 'breath', name: 'Respiração', cat: 'saude' },
  { key: 'alarm', name: 'Alarme', cat: 'tempo' },
  { key: 'stopwatch', name: 'Cronômetro', cat: 'tempo' },
  { key: 'calendar', name: 'Calendário', cat: 'tempo' },
  { key: 'find_phone', name: 'Achar celular', cat: 'util' },
  { key: 'settings', name: 'Configurações', cat: 'sistema' },
  { key: 'weather', name: 'Clima', cat: 'util', off: true },
  { key: 'music', name: 'Música', cat: 'util', off: true },
  { key: 'timer', name: 'Timer', cat: 'tempo', off: true },
  { key: 'phone', name: 'Telefone', cat: 'util', off: true },
  { key: 'todo', name: 'Tarefas', cat: 'util', off: true },
]

// Sempre o último item no relógio; não aparece na página de configurações.
export const EXIT_ITEM = { key: 'exit', name: 'Sair', cat: 'sistema', exit: true }

const KNOWN = {}
CATALOG.forEach((a) => { KNOWN[a.key] = a })

export function byKey(key) {
  return KNOWN[key]
}

// Lista padrão: visíveis primeiro, escondidos por padrão no fim.
function defaultList(catalog) {
  const on = catalog.filter((x) => !x.off).map((x) => x.key)
  const off = catalog.filter((x) => x.off).map((x) => x.key)
  return { order: [...on, ...off], hidden: off }
}

export function defaultConfig() {
  return defaultList(CATALOG)
}

// Mostrar (true) ou esconder (false) um item. Ao esconder, o item vai para o
// fim da lista; ao mostrar, volta logo depois do último item visível.
export function setItemVisible(list, key, visible) {
  const order = list.order.filter((k) => k !== key)
  const hidden = list.hidden.filter((k) => k !== key)
  if (!visible) {
    order.push(key)
    hidden.push(key)
  } else {
    const hiddenSet = {}
    hidden.forEach((k) => { hiddenSet[k] = true })
    let pos = 0
    order.forEach((k, i) => { if (!hiddenSet[k]) pos = i + 1 })
    order.splice(pos, 0, key)
  }
  return { order, hidden }
}

// Mantém a ordem salva, tira chaves desconhecidas/repetidas e põe no fim os
// itens do catálogo que faltam (itens novos de uma versão futura).
function normalizeList(list, known, catalog, offByDefault) {
  if (!list || typeof list !== 'object') return defaultList(catalog)
  const seen = {}
  const order = []
  ;(Array.isArray(list.order) ? list.order : []).forEach((k) => {
    if (known[k] && !seen[k]) { seen[k] = true; order.push(k) }
  })
  const hidden = (Array.isArray(list.hidden) ? list.hidden : []).filter((k) => known[k])
  catalog.forEach((x) => {
    if (seen[x.key]) return
    if (offByDefault && x.off) {
      order.push(x.key)
      hidden.push(x.key)
    } else {
      // Item novo visível: entra antes do primeiro visível que vem depois dele no
      // catálogo (ex.: "Metas de hoje" vai para o topo). Sem nenhum, entra logo
      // depois do último visível, não no meio dos escondidos.
      const hiddenSet = {}
      hidden.forEach((k) => { hiddenSet[k] = true })
      const after = {}
      catalog.slice(catalog.indexOf(x) + 1).forEach((y) => { after[y.key] = true })
      let pos = order.findIndex((k) => !hiddenSet[k] && after[k])
      if (pos < 0) {
        pos = 0
        order.forEach((k, i) => { if (!hiddenSet[k]) pos = i + 1 })
      }
      order.splice(pos, 0, x.key)
    }
  })
  return { order, hidden }
}

// Aceita string JSON ou objeto.
export function normalizeConfig(raw) {
  let cfg = raw
  if (typeof cfg === 'string') {
    try { cfg = JSON.parse(cfg) } catch (e) { cfg = null }
  }
  if (!cfg || typeof cfg !== 'object') return defaultConfig()
  // Campos antigos (ex.: "workouts" da lista de treinos removida) são ignorados.
  return normalizeList(cfg, KNOWN, CATALOG, true)
}
