// Dados na pulseira: a última foto do dia (cache) e o que foi marcado sem conexão (fila).
// Mesmas regras do Bip 6 (relogio-amazfit/utils/store.js); muda só onde fica guardado e como fala com o celular.
import { read, write } from './kv.js'
import { request } from './link.js'
import { applyOp, dayKey, timerMs } from './goals.js'
import { dropSent, withReacts } from './feed.js'

// goals.js usa o formato de data do Zepp OS (mês 1-12, segunda = 1 ... domingo = 7).
export const clock = (d = new Date()) => ({
  getFullYear: () => d.getFullYear(),
  getMonth: () => d.getMonth() + 1,
  getDate: () => d.getDate(),
  getDay: () => d.getDay() || 7
})

export const today = () => dayKey(clock())

export const getQueue = () => read('queue', [])
const setQueue = (q) => write('queue', q)

const withQueue = (data) => {
  let goals = data.goals || []
  for (const op of getQueue()) if (op.day === data.day) goals = goals.map((g) => (g.id === op.goal ? applyOp(g, op) : g))
  return { ...data, goals }
}

export function view() {
  const c = read('today', null)
  if (!c || !c.goals) return c
  const d = today()
  if (c.day === d) return withQueue(c)
  return withQueue({ ...c, day: d, stale: true, goals: c.goals.map((g) => ({ ...g, value: null })) })
}

export const goalById = (id) => ((view() || {}).goals || []).find((g) => g.id === id) || null

export function mark(goalId, value, add = false) {
  const op = { goal: goalId, day: today(), value, add: !!add }
  setQueue([...getQueue(), op])
  return op
}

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

function unpaired() {
  write('today', { paired: false })
  setQueue([])
  write('reacts', [])
  write('feed', null)
}

export function sync(send = request) {
  const ops = getQueue()
  const reacts = getReacts()
  return send('SYNC', { ops, day: today(), reacts }).then((res = {}) => {
    if (res.done) setQueue(getQueue().slice(res.done))
    gotFeed(res, reacts)
    if (res.prefs) savePrefs(res.prefs)
    if (res.paired === false) unpaired()
    else if (res.today) write('today', { paired: true, ...res.today, syncedAt: Date.now() })
    return res
  })
}

export function syncFeed(send = request) {
  const reacts = getReacts()
  return send('FEED', { reacts }).then((res = {}) => {
    gotFeed(res, reacts)
    if (res.paired === false) write('today', { paired: false })
    return res
  })
}

const timers = () => read('timers', {})
export const timerOf = (id) => timers()[id] || null
const setTimer = (id, t) => {
  const all = { ...timers() }
  if (t) all[id] = t
  else delete all[id]
  write('timers', all)
}
export const startTimer = (id) => setTimer(id, { start: Date.now(), acc: timerMs(timerOf(id)) })
export function pauseTimer(id) {
  const t = timerOf(id)
  if (t && t.start) setTimer(id, { start: null, acc: timerMs(t) })
}
export function stopTimer(id) {
  const ms = timerMs(timerOf(id))
  setTimer(id, null)
  return ms
}

export const getPick = (id) => {
  const v = read('picks', {})[id]
  return v === undefined ? null : v
}
export const setPick = (id, i) => write('picks', { ...read('picks', {}), [id]: i })

export const PREF_DEFAULTS = { showNext: true, vibrate: true, startPending: false, hideOffDay: false, holdMs: 900, aura: 'always', feed: true }
export const prefs = () => ({ ...PREF_DEFAULTS, ...read('prefs', {}) })
export const savePrefs = (p) => p && write('prefs', p)

export const paired = () => {
  const d = read('today', null)
  return !!d && d.paired !== false
}
