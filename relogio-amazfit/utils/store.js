// Dados guardados no relógio: a última foto do dia (cache) e o que foi marcado sem conexão (fila).
// Tudo que a pessoa toca entra na fila e aparece na hora; o celular envia quando consegue.
import { localStorage } from '@zos/storage'
import { Time } from '@zos/sensor'
import { applyOp, dayKey, timerMs } from './goals'
import { dropSent, withReacts } from './feed'

const read = (key, fallback) => {
  try {
    const v = localStorage.getItem(key)
    return v ? JSON.parse(v) : fallback
  } catch (e) {
    return fallback
  }
}
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value))

export const today = () => dayKey(new Time())

export const getQueue = () => read('queue', [])
const setQueue = (q) => write('queue', q)

const withQueue = (data) => {
  let goals = data.goals || []
  for (const op of getQueue()) if (op.day === data.day) goals = goals.map((g) => (g.id === op.goal ? applyOp(g, op) : g))
  return { ...data, goals }
}

// O que a tela mostra agora. Se virou o dia desde a última sincronização, zera os valores.
export function view() {
  const c = read('today', null)
  if (!c || !c.goals) return c
  const d = today()
  if (c.day === d) return withQueue(c)
  return withQueue({ ...c, day: d, stale: true, goals: c.goals.map((g) => ({ ...g, value: null })) })
}

export const goalById = (id) => (view()?.goals || []).find((g) => g.id === id) || null

export function mark(goalId, value, add = false) {
  const op = { goal: goalId, day: today(), value, add: !!add }
  setQueue([...getQueue(), op])
  return op
}

export function forget() {
  localStorage.removeItem('today')
  localStorage.removeItem('queue')
  localStorage.removeItem('feed')
  localStorage.removeItem('reacts')
}

// page: a página (BasePage), que sabe falar com o app Zepp no celular.
export function sync(page) {
  const ops = getQueue()
  const reacts = getReacts()
  return page.request({ method: 'SYNC', params: { ops, day: today(), reacts } }, { timeout: 25000 }).then((res = {}) => {
    if (res.done) setQueue(getQueue().slice(res.done))
    gotFeed(res, reacts)
    if (res.touchTop != null) localStorage.setItem('touchTop', String(res.touchTop))
    if (res.prefs) savePrefs(res.prefs)
    if (res.paired === false) {
      write('today', { paired: false })
      setQueue([])
      write('reacts', [])
      write('feed', null)
    } else if (res.today) {
      write('today', { paired: true, ...res.today, syncedAt: Date.now() })
    }
    return res
  })
}

// Posts dos amigos: a última lista que veio do celular (null = desligado no app), os já vistos e as reações a enviar.
export const getReacts = () => read('reacts', [])
export const feedList = () => withReacts(read('feed', null), getReacts())
export const seenPosts = () => read('feedSeen', [])
export function markSeen(id) {
  const seen = seenPosts()
  if (!seen.includes(id)) write('feedSeen', [...seen, id].slice(-100))
}
export const react = (post, key) => write('reacts', [...getReacts().filter((r) => r.post !== post), { post, key: key || null }])

function gotFeed(res, sent) {
  if (res.reacted) write('reacts', dropSent(getReacts(), sent.slice(0, res.reacted)))
  if (res.feed !== undefined) write('feed', res.feed)
}

export function syncFeed(page) {
  const reacts = getReacts()
  return page.request({ method: 'FEED', params: { reacts } }, { timeout: 25000 }).then((res = {}) => {
    gotFeed(res, reacts)
    if (res.paired === false) write('today', { paired: false })
    return res
  })
}

// Cronômetro das metas de tempo: { start, acc } (versões antigas guardavam só a hora de início).
export function timerOf(id) {
  const t = read(`timer:${id}`, null)
  if (t == null) return null
  return typeof t === 'number' ? { start: t, acc: 0 } : t
}
export const startTimer = (id) => write(`timer:${id}`, { start: Date.now(), acc: timerMs(timerOf(id)) })
export function pauseTimer(id) {
  const t = timerOf(id)
  if (t && t.start) write(`timer:${id}`, { start: null, acc: timerMs(t) })
}
export function stopTimer(id) {
  const ms = timerMs(timerOf(id))
  localStorage.removeItem(`timer:${id}`)
  return ms
}

// Valor escolhido em cada meta de quantidade (índice nos botões rápidos).
export const getPick = (id) => read(`pick:${id}`, null)
export const setPick = (id, i) => write(`pick:${id}`, i)

// Ajustes que vêm do app Zepp no celular.
export const PREF_DEFAULTS = { showNext: true, vibrate: true, startPending: false, hideOffDay: false, holdMs: 900, aura: 'always', feed: true }
export const prefs = () => ({ ...PREF_DEFAULTS, ...read('prefs', {}) })
export const savePrefs = (p) => p && write('prefs', p)
