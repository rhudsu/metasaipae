// Posts dos amigos no relógio: regras sem tela (testadas em tests/feed.test.mjs).

export const REACTIONS = ['fogo', 'forca', 'palmas', 'risos', 'amei']
export const REMOVE = 'tirar'

export const icon = (key, size) => `reacoes/${key}-${size}.png`

export function timeAgo(iso, now = Date.now()) {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return ''
  const min = Math.max(0, Math.floor((now - t) / 60000))
  if (min < 1) return 'agora'
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} h`
  return `${Math.floor(h / 24)} d`
}

export const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'Amigo'

// Corta o texto do post para caber em `lines` linhas do cartão.
export function clip(text, lines) {
  const s = String(text || '').replace(/\s+/g, ' ').trim()
  const max = lines * 28
  return s.length <= max ? s : s.slice(0, max - 1).trimEnd() + '…'
}

export const newCount = (posts, seen) => (posts || []).filter((p) => !(seen || []).includes(p.id)).length

export const mineOf = (post) => (post && post.mine && post.mine[0]) || null

// Escolhas da tela Reagir: as 5 reações e, se já reagiu, "tirar" no fim.
export const choices = (post) => (mineOf(post) ? [...REACTIONS, REMOVE] : REACTIONS)

// No relógio cada pessoa tem uma reação por post: key troca a dela, null tira.
export function applyReact(post, key) {
  const reactions = { ...(post.reactions || {}) }
  for (const k of post.mine || []) {
    reactions[k] = (reactions[k] || 1) - 1
    if (reactions[k] <= 0) delete reactions[k]
  }
  if (key) reactions[key] = (reactions[key] || 0) + 1
  return { ...post, reactions, mine: key ? [key] : [] }
}

// As reações do post da mais usada para a menos usada.
export const topReactions = (post, max = 4) =>
  Object.entries((post && post.reactions) || {})
    .filter(([k, n]) => REACTIONS.includes(k) && n > 0)
    .sort((a, b) => b[1] - a[1] || REACTIONS.indexOf(a[0]) - REACTIONS.indexOf(b[0]))
    .slice(0, max)

// Lista que a tela mostra: a última que veio do celular com as reações ainda não enviadas por cima.
export function withReacts(posts, reacts) {
  if (!posts) return posts
  let list = posts
  for (const r of reacts || []) list = list.map((p) => (p.id === r.post ? applyReact(p, r.key) : p))
  return list
}

// Tira da fila as reações que o celular já mandou (pelo conteúdo, não pela posição).
export function dropSent(queue, sent) {
  const left = [...queue]
  for (const s of sent) {
    const i = left.findIndex((r) => r.post === s.post && r.key === s.key)
    if (i >= 0) left.splice(i, 1)
  }
  return left
}
