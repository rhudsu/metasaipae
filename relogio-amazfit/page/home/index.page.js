// Tela inicial: uma meta por vez (carrossel). Em cima só informação; embaixo a zona de toque.
import { push } from '@zos/router'
import { Time } from '@zos/sensor'
import { prop } from '@zos/ui'
import { BasePage } from '@zeppos/zml/base-page'
import { canvas, CENTER, COLORS, M, RIGHT, W, WRAP, nameSize, px } from '../../utils/ui'
import { hexColor, isDone, kindOf, mainAction, ratio, step, todayList, valueText, weekdayOf } from '../../utils/goals'
import { getQueue, sync, timerStart, view } from '../../utils/store'
import { apply } from '../../utils/actions'
import { bindKeys, buzz, createZone, lockScroll, saveTouchTop, unbindKeys } from '../../utils/zone'

const CARD_Y = px(116)
const CARD_H = px(110)

Page(
  BasePage({
    state: { ui: null, id: null, syncing: false, offline: false, note: '', pending: null, flash: 0, ticker: null, value: null },

    onInit() {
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
    },

    onDestroy() {
      this.stopTicker()
      unbindKeys()
      this.state.ui && this.state.ui.clear()
    },

    bind() {
      bindKeys({
        onClick: () => this.main(),
        onDouble: () => this.move(1),
        onLong: () => this.options(),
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
      return { data, on, off, all: [...on, ...off] }
    },

    current() {
      const { all } = this.goals()
      if (!all.length) return { all, i: -1, g: null }
      let i = all.findIndex((g) => g.id === this.state.id)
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

    options() {
      const { g } = this.current()
      if (g) push({ url: 'page/goal/index.page', params: JSON.stringify({ id: g.id }) })
    },

    main() {
      if (!this.paired()) return push({ url: 'page/pair/index.page' })
      const { g } = this.current()
      if (!g) return this.refresh()
      const op = mainAction(g, !!timerStart(g.id))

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
      this.state.pending = null

      const res = apply(g, op)
      if (res.buzz) buzz()
      this.state.note = res.note || ''
      if (res.sync) this.state.flash = Date.now()
      this.render()
      if (res.sync) this.refresh(true)
    },

    refresh(keepNote) {
      if (this.state.syncing) return
      this.state.syncing = true
      if (!keepNote) this.render()
      sync(this)
        .then((res) => {
          this.state.offline = !!res.offline
          this.state.note = res.errors && res.errors.length ? res.errors[0] : ''
        })
        .catch(() => {
          this.state.offline = true
          this.state.note = ''
        })
        .finally(() => {
          this.state.syncing = false
          this.render()
        })
    },

    statusLine(data) {
      if (this.state.note) return { text: this.state.note, color: this.state.pending ? COLORS.danger : COLORS.primary }
      const pending = getQueue().length
      const text = this.state.syncing
        ? 'Sincronizando…'
        : this.state.offline
          ? `Sem conexão com o celular${pending ? ` · ${pending} para enviar` : ''}`
          : data && data.stale
            ? 'Novo dia: sincronizando…'
            : 'Sincronizado'
      return { text, color: COLORS.muted }
    },

    render() {
      const ui = this.state.ui
      this.stopTicker()
      ui.clear()
      const { data, on, off, all } = this.goals()
      if (!data || data.paired === false) return this.renderPair()

      const done = on.filter(isDone).length
      ui.text({ x: M, y: px(70), w: W - M * 2, h: px(30), text_size: px(24), color: COLORS.muted, text: on.length ? `Hoje · ${done} de ${on.length} feitas` : 'Hoje' })

      if (!all.length) {
        ui.text({ x: M, y: CARD_Y, w: W - M * 2, h: CARD_H, align_h: CENTER, text_style: WRAP, text_size: px(28), text: 'Nenhuma meta para hoje' })
        const st = this.statusLine(data)
        ui.text({ x: M, y: px(250), w: W - M * 2, h: px(28), align_h: CENTER, text_size: px(22), color: st.color, text: st.text })
        createZone(ui, { label: 'Atualizar', arrows: false, onMain: () => this.refresh() })
        return
      }

      const { i, g } = this.current()
      this.state.id = g.id
      const offDay = off.includes(g)
      const color = hexColor(g.color)
      const running = kindOf(g) === 'time' ? timerStart(g.id) : null

      ui.text({ x: M, y: px(70), w: W - M * 2, h: px(30), align_h: RIGHT, text_size: px(24), color: COLORS.muted, text: `${i + 1} de ${all.length}` })
      const full = W - M * 2
      ui.rect({ x: M, y: px(104), w: full, h: px(6), radius: px(3), color: COLORS.card })
      const seg = Math.max(px(12), Math.round(full / all.length))
      ui.rect({ x: M + Math.round(((full - seg) * i) / Math.max(1, all.length - 1)), y: px(104), w: seg, h: px(6), radius: px(3), color: COLORS.text })

      const flash = Date.now() - this.state.flash < 900
      ui.rect({ x: M, y: CARD_Y, w: full, h: CARD_H, color: flash ? 0x14361d : COLORS.card })
      ui.rect({ x: M, y: CARD_Y, w: px(10), h: CARD_H, radius: px(5), color: offDay ? COLORS.muted : color })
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
        text: (offDay ? 'Fora do dia · ' : '') + valueText(g, running ? Date.now() - running : 0)
      })
      const fill = Math.round((full - px(34)) * ratio(g))
      if (g.type !== 'avoid') ui.rect({ x: M + px(24), y: CARD_Y + CARD_H - px(14), w: full - px(34), h: px(6), radius: px(3), color: 0x2c2c2e })
      if (fill > 0 && g.type !== 'avoid') ui.rect({ x: M + px(24), y: CARD_Y + CARD_H - px(14), w: fill, h: px(6), radius: px(3), color })

      if (all.length > 1) ui.text({ x: M, y: px(230), w: full, h: px(26), text_size: px(22), color: COLORS.muted, text: `Próxima: ${all[step(i, all.length, 1)].title}` })
      const st = this.statusLine(data)
      ui.text({ x: M, y: px(254), w: full, h: px(24), text_size: px(22), color: st.color, text: st.text })

      const op = mainAction(g, !!running)
      const confirming = this.state.pending === g.id
      createZone(ui, {
        label: confirming ? 'Confirmar?' : op.label,
        color: confirming ? COLORS.danger : op.type === 'photo' ? COLORS.card : color,
        textColor: op.type === 'photo' ? COLORS.muted : 0x000000,
        hint: 'segure o botão: opções',
        onPrev: () => this.move(-1),
        onNext: () => this.move(1),
        onMain: () => this.main()
      })

      if (running) {
        this.state.ticker = setInterval(() => {
          this.state.value && this.state.value.setProperty(prop.TEXT, (offDay ? 'Fora do dia · ' : '') + valueText(g, Date.now() - running))
        }, 15000)
      }
      if (flash) setTimeout(() => this.render(), 900)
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
