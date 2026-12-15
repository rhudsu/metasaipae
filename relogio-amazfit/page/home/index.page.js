// Tela inicial: metas de hoje. Toque numa meta para marcar.
import { push } from '@zos/router'
import { showToast } from '@zos/interaction'
import { Time } from '@zos/sensor'
import { BasePage } from '@zeppos/zml/base-page'
import { canvas, CENTER, COLORS, H, M, W, WRAP, px } from '../../utils/ui'
import { hexColor, isDone, ratio, statusText, todayList, weekdayOf } from '../../utils/goals'
import { getQueue, sync, view } from '../../utils/store'

const ROW = px(96)
const GAP = px(12)

Page(
  BasePage({
    state: { ui: null, syncing: false, offline: false },

    onInit() {
      this.state.ui = canvas()
    },

    build() {
      this.render()
      this.refresh()
    },

    onResume() {
      this.render()
      this.refresh()
    },

    onCall(data) {
      if (data && data.method === 'DISCONNECTED') {
        this.render()
        this.refresh()
      }
    },

    onDestroy() {
      this.state.ui && this.state.ui.clear()
    },

    refresh() {
      if (this.state.syncing) return
      this.state.syncing = true
      sync(this)
        .then((res) => {
          this.state.offline = !!res.offline
          if (res.errors && res.errors.length) showToast({ content: res.errors[0] })
        })
        .catch(() => {
          this.state.offline = true
        })
        .finally(() => {
          this.state.syncing = false
          this.render()
        })
    },

    render() {
      const ui = this.state.ui
      ui.clear()
      const data = view()

      if (!data || data.paired === false) return this.renderPair(data)

      const { on, off } = todayList(data.goals, weekdayOf(new Time()))
      const done = on.filter(isDone).length

      ui.text({ x: M, y: px(16), w: W - M * 2, h: px(44), text: 'Hoje', text_size: px(36) })
      ui.text({
        x: M,
        y: px(58),
        w: W - M * 2,
        h: px(32),
        color: COLORS.muted,
        text_size: px(22),
        text: on.length ? `${done} de ${on.length} feitas${data.name ? ' · ' + data.name : ''}` : 'Nenhuma meta para hoje'
      })

      let y = px(104)
      for (const g of on) y = this.row(g, y, false)
      if (off.length) {
        ui.text({ x: M, y, w: W - M * 2, h: px(36), color: COLORS.muted, text_size: px(22), text: 'Fora do dia' })
        y += px(40)
        for (const g of off) y = this.row(g, y, true)
      }

      const pending = getQueue().length
      const info = this.state.syncing
        ? 'Sincronizando…'
        : this.state.offline
          ? `Sem conexão com o celular${pending ? ` · ${pending} para enviar` : ''}`
          : data.stale
            ? 'Novo dia: atualize para ver os valores'
            : 'Sincronizado'
      ui.text({ x: M, y: y + px(4), w: W - M * 2, h: px(30), color: COLORS.muted, text_size: px(20), align_h: CENTER, text: info })
      ui.button({
        x: M,
        y: y + px(40),
        w: W - M * 2,
        text: 'Atualizar',
        click_func: () => {
          this.refresh()
          this.render()
        }
      })
      // margem no fim da rolagem, para o botão não colar na borda da tela
      ui.rect({ x: 0, y: y + px(120), w: W, h: px(60), color: COLORS.bg })
    },

    row(g, y, dim) {
      const ui = this.state.ui
      const color = hexColor(g.color)
      const done = isDone(g)
      const bg = ui.rect({ x: M, y, w: W - M * 2, h: ROW })
      ui.rect({ x: M, y, w: px(10), h: ROW, radius: px(5), color: dim ? COLORS.muted : color })
      const fill = Math.round((W - M * 2 - px(10)) * ratio(g))
      if (fill > 0 && g.type !== 'avoid') ui.rect({ x: M + px(10), y: y + ROW - px(6), w: fill, h: px(6), radius: px(3), color })
      const title = ui.text({ x: M + px(24), y: y + px(10), w: W - M * 2 - px(90), h: px(40), text: g.title, color: dim ? COLORS.muted : COLORS.text })
      const sub = ui.text({ x: M + px(24), y: y + px(48), w: W - M * 2 - px(90), h: px(34), text: statusText(g), text_size: px(21), color: COLORS.muted })
      const mark = ui.text({
        x: W - M - px(64),
        y,
        w: px(56),
        h: ROW,
        align_h: CENTER,
        text_size: px(38),
        text: done ? '✓' : '○',
        color: done ? (g.track_slips ? COLORS.success : color) : COLORS.muted
      })
      ui.tappable([bg, title, sub, mark], () => push({ url: 'page/goal/index.page', params: JSON.stringify({ id: g.id }) }))
      return y + ROW + GAP
    },

    renderPair() {
      const ui = this.state.ui
      ui.text({ x: M, y: px(60), w: W - M * 2, h: px(50), text: 'Metas', text_size: px(40), align_h: CENTER })
      ui.text({
        x: M,
        y: px(120),
        w: W - M * 2,
        h: px(150),
        align_h: CENTER,
        text_style: WRAP,
        color: COLORS.muted,
        text_size: px(24),
        text: this.state.syncing ? 'Procurando sua conta…' : 'Conecte o relógio à sua conta do Metas com Amigos.'
      })
      ui.button({
        x: M,
        y: H - px(130),
        w: W - M * 2,
        text: 'Conectar',
        normal_color: COLORS.primary,
        press_color: 0xc2570f,
        click_func: () => push({ url: 'page/pair/index.page' })
      })
    }
  })
)
