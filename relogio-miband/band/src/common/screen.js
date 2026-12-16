// O que a tela Hoje mostra, montado sem depender da pulseira (testado em tests/screen.test.mjs).
import { amountPick, formatClock, formatNumber, isDone, kindOf, mainAction, ratio, step, timerMode, timerMs, todayList, unitOf, valueText, weekdayOf } from './goals.js'
import { feedList, getPick, getQueue, prefs, seenPosts, timerOf, view, clock } from './store.js'
import { newCount } from './feed.js'

export const COLORS = { bg: '#000000', card: '#1c1c1e', text: '#ffffff', muted: '#9a9aa0', primary: '#f97316', success: '#39d353', danger: '#ff5a52', flash: '#14361d' }
export const FEED = { id: '__feed', feed: true, title: 'Amigos' }

const hex = (c) => (/^#?[0-9a-f]{6}$/i.test(String(c || '')) ? (c[0] === '#' ? c : `#${c}`) : COLORS.success)

export function goalsNow(now = new Date()) {
  const data = view()
  if (!data || data.paired === false) return { data, on: [], off: [], goals: [], all: [] }
  const { on, off } = todayList(data.goals, weekdayOf(clock(now)))
  const P = prefs()
  const shownOff = P.hideOffDay ? [] : off
  const goals = [...on, ...shownOff]
  return { data, on, off: shownOff, goals, all: P.feed === false ? goals : [...goals, FEED] }
}

export function current(id, now) {
  const { all } = goalsNow(now)
  if (!all.length) return { all, i: -1, g: null }
  let i = all.findIndex((g) => g.id === id)
  if (i < 0 && prefs().startPending) i = all.findIndex((g) => !g.feed && !isDone(g))
  if (i < 0) i = 0
  return { all, i, g: all[i] }
}

export const actionOf = (g) => mainAction(g, kindOf(g) === 'time' ? timerMode(timerOf(g.id)) : null, getPick(g.id))

const plus = (g, v) => {
  const t = `+${formatNumber(v)} ${unitOf(g)}`.trim()
  return t.length <= 10 ? t : `+${formatNumber(v)}`
}

function status(st) {
  if (st.note) return { text: st.note, color: st.pending ? COLORS.danger : COLORS.primary }
  const n = getQueue().length
  if (st.offline && !st.syncing) return { text: `Sem conexão com o celular${n ? ` · ${n} para enviar` : ''}`, color: COLORS.danger }
  return { text: '', color: COLORS.muted }
}

// st: { id, note, pending, offline, syncing, flash }
export function homeModel(st = {}, now = new Date()) {
  const { data, on, off, goals, all } = goalsNow(now)
  if (!data || data.paired === false) return { mode: 'pair', text: st.syncing ? 'Procurando sua conta…' : 'Conecte a pulseira à sua conta do Metas com Amigos.' }
  const done = on.filter(isDone).length
  const header = on.length ? `${done} de ${on.length} feitas` : ''
  if (!all.length) return { mode: 'empty', header, status: status(st) }

  const { i, g } = current(st.id, now)
  const P = prefs()
  const base = { id: g.id, header, index: i, total: all.length, dots: all.map((_, k) => k === i), next: P.showNext && all.length > 1 ? `Próxima: ${all[step(i, all.length, 1)].title}` : '' }

  if (g.feed) {
    const posts = feedList()
    const fresh = newCount(posts, seenPosts())
    return {
      ...base,
      mode: 'feed',
      card: { title: 'Posts dos amigos', color: COLORS.primary, value: !posts ? 'Toque em Abrir para ver' : fresh ? `${fresh} ${fresh === 1 ? 'post novo' : 'posts novos'}` : posts.length ? 'Nada novo' : 'Nenhum post nesta semana', valueColor: fresh ? COLORS.primary : COLORS.muted },
      status: status(st),
      pill: { label: 'Abrir', color: COLORS.primary, textColor: '#000000', hint: 'ver posts e reagir' }
    }
  }

  const offDay = off.includes(g)
  const color = offDay ? '#4a4a50' : hex(g.color)
  const timer = kindOf(g) === 'time' ? timerOf(g.id) : null
  const mode = timerMode(timer)
  const ms = timerMs(timer, now.getTime())
  const op = actionOf(g)
  const confirming = st.pending === g.id
  const amount = op.type === 'add' && kindOf(g) === 'amount' ? amountPick(g, getPick(g.id)) : null
  const r = ratio(g, ms / 60000)

  return {
    ...base,
    mode: 'goal',
    timer: mode,
    card: {
      title: g.title,
      titleSize: g.title.length <= 12 ? 26 : g.title.length <= 20 ? 22 : 19,
      color,
      value: (offDay ? 'Fora do dia · ' : '') + valueText(g, ms),
      valueColor: mode === 'running' ? color : COLORS.muted,
      check: mode ? '' : isDone(g) ? '✓' : '',
      checked: !mode && isDone(g),
      checkColor: isDone(g) && g.track_slips ? COLORS.success : color,
      bar: g.type !== 'avoid',
      barPct: Math.round(r * 100),
      flash: !!st.flash
    },
    status: mode === 'paused' && !st.note ? { text: 'Pausado', color: COLORS.primary } : status(st),
    op,
    pill: {
      label: confirming ? 'Confirmar?' : amount ? plus(g, amount.value) : op.clock ? formatClock(ms) : op.label,
      color: confirming ? COLORS.danger : op.type === 'photo' ? COLORS.card : color,
      textColor: op.type === 'photo' ? COLORS.muted : '#000000',
      hint: op.tip ? op.tip.toLowerCase() : amount && amount.adds.length > 1 ? 'segure e arraste: outro valor' : 'segure: opções',
      scrub: amount && amount.adds.length > 1 ? { labels: amount.adds.map((v) => `+${formatNumber(v)}`), index: amount.i } : null
    }
  }
}
