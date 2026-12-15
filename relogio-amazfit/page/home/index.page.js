// Tela inicial: uma meta por vez (carrossel). Em cima só informação; embaixo a zona de toque.
import { push } from '@zos/router'
import { Time } from '@zos/sensor'
import { prop } from '@zos/ui'
import { BasePage } from '@zeppos/zml/base-page'
import { canvas, CENTER, COLORS, M, RIGHT, W, WRAP, nameSize, px } from '../../utils/ui'
import { amountPick, formatClock, formatNumber, hexColor, isDone, kindOf, mainAction, ratio, step, timerMode, timerMs, todayList, unitOf, valueText, weekdayOf } from '../../utils/goals'
import { feedList, getPick, getQueue, prefs, savePrefs, seenPosts, setPick, sync, timerOf, view } from '../../utils/store'
import { newCount } from '../../utils/feed'
import { apply } from '../../utils/actions'
import { createAura } from '../../utils/aura'
import { bindKeys, buzz, createZone, lockScroll, saveTouchTop, unbindKeys } from '../../utils/zone'

const CARD_Y = px(116)
const CARD_H = px(110)
const ACCENT = px(3)
// Cartão "Amigos" no fim do carrossel: abre os posts dos amigos (desliga no app, em Configurações → Relógio).
const FEED = { id: '__feed', feed: true, title: 'Amigos' }

Page(
  BasePage({
    state: { ui: null, aura: null, id: null, syncing: false, offline: false, note: '', pending: null, flash: 0, ticker: null, value: null },

    onInit() {
      this.state.aura = createAura()
      this.state.ui = canvas()
      lockScroll()
    },

    build() {
      this.bind()
      this.render()
      this.refresh()
    },

    onResume() {
      this.bind()
      this.render()
      this.refresh()
    },

    onPause() {
      unbindKeys()
    },

    onCall(data) {
      if (data && data.method === 'DISCONNECTED') {
        this.render()
        this.refresh()
      }
      if (data && data.method === 'SCREEN') {
        saveTouchTop(data.touchTop)
        this.render()
      }
      if (data && data.method === 'PREFS') {
        savePrefs(data.prefs)
        this.refresh()
      }
    },

    onDestroy() {
      this.stopTicker()
      unbindKeys()
      this.state.ui && this.state.ui.clear()
      this.state.aura && this.state.aura.destroy()
    },

    bind() {
      bindKeys({
        onClick: () => this.main(),
        onDouble: () => this.move(1),
        onLong: () => this.long(),
        onUp: () => this.move(-1),
        onPrev: () => this.move(-1),
        onNext: () => this.move(1)
      })
    },

    stopTicker() {
      if (this.state.ticker) clearInterval(this.state.ticker)
      this.state.ticker = null
    },

    paired() {
      const data = view()
      return !!data && data.paired !== false
    },

    goals() {
      const data = view()
      if (!data || data.paired === false) return { data, on: [], all: [] }
      const { on, off } = todayList(data.goals, weekdayOf(new Time()))
      const shownOff = prefs().hideOffDay ? [] : off
      const goals = [...on, ...shownOff]
      return { data, on, off: shownOff, goals, all: prefs().feed === false ? goals : [...goals, FEED] }
    },

    current() {
      const { all } = this.goals()
      if (!all.length) return { all, i: -1, g: null }
      let i = all.findIndex((g) => g.id === this.state.id)
      if (i < 0 && prefs().startPending) i = all.findIndex((g) => !g.feed && !isDone(g))
      if (i < 0) i = 0
      return { all, i, g: all[i] }
    },

    move(d) {
      const { all, i } = this.current()
      if (all.length < 2) return
      this.state.id = all[step(i, all.length, d)].id
      this.state.pending = null
      this.state.note = ''
      this.render()
    },

    openFeed() {
      push({ url: 'page/feed/index.page' })
    },

    options() {
      const { g } = this.current()
      if (g && g.feed) return this.openFeed()
      if (g) push({ url: 'page/goal/index.page', params: JSON.stringify({ id: g.id }) })
    },

    action(g) {
      return mainAction(g, kindOf(g) === 'time' ? timerMode(timerOf(g.id)) : null, getPick(g.id))
    },

    // Segurar (botão físico ou meio da zona): pausa/para o cronômetro; nas outras metas abre as opções.
    long() {
      const { g } = this.current()
      if (!g) return
      if (g.feed) return this.openFeed()
      const op = this.action(g)
      if (op.holdOnly) return this.run(g, op)
      if (op.hold) return this.run(g, op.hold)
      this.options()
    },

    run(g, op) {
      this.state.pending = null
      const res = apply(g, op)
      if (res.buzz) buzz()
      this.state.note = res.note || ''
      if (res.sync) this.state.flash = Date.now()
      this.render()
      if (res.sync) this.refresh(true)
    },

    main() {
      if (!this.paired()) return push({ url: 'page/pair/index.page' })
      const { g } = this.current()
      if (!g) return this.refresh()
      if (g.feed) return this.openFeed()
      const op = this.action(g)
      if (op.holdOnly) {
        this.state.note = op.tip
        return this.render()
      }

      if (op.confirm && this.state.pending !== g.id) {
        this.state.pending = g.id
        this.state.note = op.confirm
        this.render()
        setTimeout(() => {
          if (this.state.pending !== g.id) return
          this.state.pending = null
          this.state.note = ''
          this.render()
        }, 3000)
        return
      }
      this.run(g, op)
    },

    refresh(keepNote) {
      if (this.state.syncing) return
      this.state.syncing = true
      const aura = this.state.aura
      aura.sync()
      if (!keepNote) this.render()
      sync(this)
        .then((res) => {
          this.state.offline = !!res.offline
          this.state.note = res.errors && res.errors.length ? res.errors[0] : ''
          if (res.offline || this.state.note) aura.error()
          else aura.ok()
        })
        .catch(() => {
          this.state.offline = true
          this.state.note = ''
          aura.error()
        })
        .finally(() => {
          this.state.syncing = false
          this.render()
        })
    },

    statusLine(data) {
      if (this.state.note) return { text: this.state.note, color: this.state.pending ? COLORS.danger : COLORS.primary }
      const pending = getQueue().length
      const text = this.state.offline && !this.state.syncing ? `Sem conexão com o celular${pending ? ` · ${pending} para enviar` : ''}` : ''
      return { text, color: COLORS.danger }
    },

    render() {
      const ui = this.state.ui
      this.stopTicker()
      ui.clear()
      const { data, on, off, goals, all } = this.goals()
      if (!data || data.paired === false) return this.renderPair()

      const done = on.filter(isDone).length
      ui.text({ x: M, y: px(70), w: W - M * 2, h: px(30), text_size: px(24), color: COLORS.muted, text: on.length ? `Hoje · ${done} de ${on.length} feitas` : 'Hoje' })

      if (!goals.length && !all.length) {
        ui.text({ x: M, y: CARD_Y, w: W - M * 2, h: CARD_H, align_h: CENTER, text_style: WRAP, text_size: px(28), text: 'Nenhuma meta para hoje' })
        const st = this.statusLine(data)
        ui.text({ x: M, y: px(250), w: W - M * 2, h: px(28), align_h: CENTER, text_size: px(22), color: st.color, text: st.text })
        createZone(ui, { label: 'Atualizar', arrows: false, onMain: () => this.refresh() })
        return
      }

      const { i, g } = this.current()
      this.state.id = g.id
      if (g.feed) return this.renderFeed(i, all, goals)
      const offDay = off.includes(g)
      const color = hexColor(g.color)
      const timer = kindOf(g) === 'time' ? timerOf(g.id) : null
      const mode = timerMode(timer)
      const P = prefs()

      ui.text({ x: M, y: px(70), w: W - M * 2, h: px(30), align_h: RIGHT, text_size: px(24), color: COLORS.muted, text: `${i + 1} de ${goals.length}` })
      const full = W - M * 2
      this.dots(i, all.length)

      const flash = Date.now() - this.state.flash < 900
      ui.rect({ x: M, y: CARD_Y, w: full, h: CARD_H, color: offDay ? COLORS.muted : color })
      // Faixa da cor da meta como a borda esquerda dos cartões do app: o cartão por cima tem o raio menor,
      // então a faixa afina até sumir nos cantos em vez de virar uma barra grossa.
      ui.rect({ x: M + ACCENT, y: CARD_Y, w: full - ACCENT, h: CARD_H, radius: px(16) - ACCENT, color: flash ? 0x14361d : COLORS.card })
      const barW = full - px(34)
      const barY = CARD_Y + CARD_H - px(14)
      let bar = null
      const extraMin = () => timerMs(timer) / 60000

      if (mode) {
        // O cronômetro corre na pílula do meio (onde se segura para pausar/parar); o cartão mostra a meta e quanto já soma.
        ui.text({ x: M + px(24), y: CARD_Y + px(8), w: full - px(34), h: px(48), text_size: nameSize(g.title), color: COLORS.text, text: g.title })
        this.state.value = ui.text({ x: M + px(24), y: CARD_Y + px(58), w: full - px(34), h: px(34), text_size: px(26), color: mode === 'running' ? color : COLORS.muted, text: valueText(g, timerMs(timer)) })
      } else {
        ui.text({ x: M + px(24), y: CARD_Y + px(8), w: full - px(70), h: px(48), text_size: nameSize(g.title), color: offDay ? COLORS.muted : COLORS.text, text: g.title })
        ui.text({
          x: M + full - px(58),
          y: CARD_Y + px(8),
          w: px(48),
          h: px(48),
          align_h: CENTER,
          text_size: px(36),
          text: isDone(g) ? '✓' : '○',
          color: isDone(g) ? (g.track_slips ? COLORS.success : color) : COLORS.muted
        })
        this.state.value = ui.text({
          x: M + px(24),
          y: CARD_Y + px(58),
          w: full - px(34),
          h: px(34),
          text_size: px(26),
          color: COLORS.muted,
          text: (offDay ? 'Fora do dia · ' : '') + valueText(g)
        })
      }
      if (g.type !== 'avoid') {
        ui.rect({ x: M + px(24), y: barY, w: barW, h: px(6), radius: px(3), color: 0x2c2c2e })
        bar = ui.rect({ x: M + px(24), y: barY, w: Math.max(px(6), Math.round(barW * ratio(g, extraMin()))), h: px(6), radius: px(3), color })
        if (!ratio(g, extraMin())) bar.setProperty(prop.VISIBLE, false)
      }

      if (P.showNext && all.length > 1) ui.text({ x: M, y: px(230), w: full, h: px(26), text_size: px(22), color: COLORS.muted, text: `Próxima: ${all[step(i, all.length, 1)].title}` })
      const st = mode === 'paused' && !this.state.note ? { text: 'Pausado', color: COLORS.primary } : this.statusLine(data)
      ui.text({ x: M, y: px(254), w: full, h: px(24), text_size: px(22), color: st.color, text: st.text })

      const op = this.action(g)
      const confirming = this.state.pending === g.id
      const amount = op.type === 'add' && kindOf(g) === 'amount' ? amountPick(g, getPick(g.id)) : null
      const withUnit = (v) => {
        const t = `+${formatNumber(v)} ${unitOf(g)}`.trim()
        return t.length <= 10 ? t : `+${formatNumber(v)}`
      }
      const zone = createZone(ui, {
        label: confirming ? 'Confirmar?' : amount ? withUnit(amount.value) : op.clock ? formatClock(timerMs(timer)) : op.label,
        color: confirming ? COLORS.danger : op.type === 'photo' ? COLORS.card : color,
        textColor: op.type === 'photo' ? COLORS.muted : 0x000000,
        // Quantidade: só o valor escolhido aparece. Os outros surgem nos lados ao segurar o meio; arrastar escolhe, soltar confirma.
        hint: op.tip ? op.tip.toLowerCase() : amount && amount.adds.length > 1 ? 'segure e arraste: outro valor' : 'segure o botão: opções',
        scrub:
          amount && amount.adds.length > 1
            ? {
                labels: amount.adds.map(withUnit),
                short: amount.adds.map((v) => `+${formatNumber(v)}`),
                index: amount.i,
                onPick: (i) => {
                  setPick(g.id, i)
                  this.render()
                }
              }
            : null,
        onHold: op.holdOnly || op.hold ? () => this.long() : null,
        onHold2: op.stop ? () => this.run(g, op.stop) : null,
        hold2Label: op.stop ? 'Parar e salvar' : null,
        holdMs: P.holdMs,
        onPrev: () => this.move(-1),
        onNext: () => this.move(1),
        onMain: () => this.main()
      })

      if (mode === 'running') {
        this.state.ticker = setInterval(() => {
          zone.setLabel(formatClock(timerMs(timer)))
          this.state.value && this.state.value.setProperty(prop.TEXT, valueText(g, timerMs(timer)))
          const r = ratio(g, extraMin())
          if (bar && r) {
            bar.setProperty(prop.MORE, { x: M + px(24), y: barY, w: Math.max(px(6), Math.round(barW * r)), h: px(6) })
            bar.setProperty(prop.VISIBLE, true)
          }
        }, 1000)
      }
      if (flash) setTimeout(() => this.render(), 900)
    },

    dots(i, n) {
      const ui = this.state.ui
      const full = W - M * 2
      ui.rect({ x: M, y: px(104), w: full, h: px(6), radius: px(3), color: COLORS.card })
      const seg = Math.max(px(12), Math.round(full / n))
      ui.rect({ x: M + Math.round(((full - seg) * i) / Math.max(1, n - 1)), y: px(104), w: seg, h: px(6), radius: px(3), color: COLORS.text })
    },

    renderFeed(i, all, goals) {
      const ui = this.state.ui
      const full = W - M * 2
      const posts = feedList()
      const fresh = newCount(posts, seenPosts())
      ui.text({ x: M, y: px(70), w: full, h: px(30), align_h: RIGHT, text_size: px(24), color: COLORS.muted, text: 'Amigos' })
      this.dots(i, all.length)
      ui.rect({ x: M, y: CARD_Y, w: full, h: CARD_H, color: COLORS.primary })
      ui.rect({ x: M + ACCENT, y: CARD_Y, w: full - ACCENT, h: CARD_H, radius: px(16) - ACCENT, color: COLORS.card })
      ui.text({ x: M + px(24), y: CARD_Y + px(8), w: full - px(34), h: px(48), text_size: px(36), text: 'Posts dos amigos' })
      const sub = !posts ? 'Toque em Abrir para ver' : fresh ? `${fresh} ${fresh === 1 ? 'post novo' : 'posts novos'}` : posts.length ? 'Nada novo' : 'Nenhum post nesta semana'
      ui.text({ x: M + px(24), y: CARD_Y + px(58), w: full - px(34), h: px(34), text_size: px(26), color: fresh ? COLORS.primary : COLORS.muted, text: sub })
      if (prefs().showNext && goals.length) ui.text({ x: M, y: px(230), w: full, h: px(26), text_size: px(22), color: COLORS.muted, text: `Próxima: ${all[step(i, all.length, 1)].title}` })
      const st = this.statusLine()
      ui.text({ x: M, y: px(254), w: full, h: px(24), text_size: px(22), color: st.color, text: st.text })
      createZone(ui, {
        label: 'Abrir',
        color: COLORS.primary,
        hint: 'ver posts e reagir',
        onPrev: () => this.move(-1),
        onNext: () => this.move(1),
        onMain: () => this.openFeed()
      })
    },

    renderPair() {
      const ui = this.state.ui
      ui.text({ x: M, y: px(80), w: W - M * 2, h: px(50), text: 'Metas', text_size: px(40), align_h: CENTER })
      ui.text({
        x: M,
        y: px(136),
        w: W - M * 2,
        h: px(120),
        align_h: CENTER,
        text_style: WRAP,
        color: COLORS.muted,
        text_size: px(24),
        text: this.state.syncing ? 'Procurando sua conta…' : 'Conecte o relógio à sua conta do Metas com Amigos.'
      })
      createZone(ui, { label: 'Conectar', arrows: false, hint: 'ou aperte o botão', onMain: () => push({ url: 'page/pair/index.page' }) })
    }
  })
)
