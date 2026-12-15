// Opções de uma meta (toque longo no botão): uma opção por vez, no mesmo carrossel da tela Hoje.
import { back } from '@zos/router'
import { BasePage } from '@zeppos/zml/base-page'
import { canvas, CENTER, COLORS, M, RIGHT, W, WRAP, px } from '../../utils/ui'
import { goalOptions, hexColor, kindOf, statusText, step } from '../../utils/goals'
import { goalById, timerOf } from '../../utils/store'
import { apply } from '../../utils/actions'
import { bindKeys, buzz, createZone, lockScroll, unbindKeys } from '../../utils/zone'

const CARD_Y = px(116)
const CARD_H = px(110)
const ACCENT = px(3)

Page(
  BasePage({
    state: { ui: null, id: null, i: 0, pending: false, note: '' },

    onInit(params) {
      try {
        this.state.id = JSON.parse(params || '{}').id
      } catch (e) {
        this.state.id = null
      }
      this.state.ui = canvas()
      lockScroll()
    },

    build() {
      this.bind()
      this.render()
    },

    onResume() {
      this.bind()
    },

    onPause() {
      unbindKeys()
    },

    onDestroy() {
      unbindKeys()
      this.state.ui && this.state.ui.clear()
    },

    bind() {
      bindKeys({
        onClick: () => this.confirm(),
        onDouble: () => this.move(1),
        onLong: () => back(),
        onUp: () => this.move(-1),
        onPrev: () => this.move(-1),
        onNext: () => this.move(1)
      })
    },

    list() {
      const g = goalById(this.state.id)
      if (!g) return { g: null, opts: [] }
      const opts = goalOptions(g, kindOf(g) === 'time' && !!timerOf(g.id))
      return { g, opts }
    },

    move(d) {
      const { opts } = this.list()
      if (!opts.length) return
      this.state.i = step(this.state.i, opts.length, d)
      this.state.pending = false
      this.state.note = ''
      this.render()
    },

    confirm() {
      const { g, opts } = this.list()
      if (!g) return back()
      const op = opts[Math.min(this.state.i, opts.length - 1)]
      if (op.type === 'back') return back()

      if (op.confirm && !this.state.pending) {
        this.state.pending = true
        this.state.note = op.confirm
        this.render()
        const at = this.state.i
        setTimeout(() => {
          if (!this.state.pending || this.state.i !== at) return
          this.state.pending = false
          this.state.note = ''
          this.render()
        }, 3000)
        return
      }
      this.state.pending = false

      if (op.type === 'sync') return back()
      const res = apply(g, op)
      if (res.buzz) buzz()
      if (!res.sync && res.note && op.type !== 'timer') {
        this.state.note = res.note
        return this.render()
      }
      back()
    },

    render() {
      const ui = this.state.ui
      ui.clear()
      const { g, opts } = this.list()
      if (!g) {
        ui.text({ x: M, y: CARD_Y, w: W - M * 2, h: CARD_H, align_h: CENTER, text_size: px(28), text: 'Meta não encontrada' })
        createZone(ui, { label: 'Voltar', arrows: false, onMain: () => back() })
        return
      }
      const i = Math.min(this.state.i, opts.length - 1)
      this.state.i = i
      const op = opts[i]
      const color = hexColor(g.color)
      const full = W - M * 2

      ui.text({ x: M, y: px(70), w: full - px(80), h: px(30), text_size: px(24), color: COLORS.muted, text: `${g.title} · opções` })
      ui.text({ x: M, y: px(70), w: full, h: px(30), align_h: RIGHT, text_size: px(24), color: COLORS.muted, text: `${i + 1} de ${opts.length}` })
      ui.rect({ x: M, y: px(104), w: full, h: px(6), radius: px(3), color: COLORS.card })
      const seg = Math.max(px(12), Math.round(full / opts.length))
      ui.rect({ x: M + Math.round(((full - seg) * i) / Math.max(1, opts.length - 1)), y: px(104), w: seg, h: px(6), radius: px(3), color: COLORS.text })

      ui.rect({ x: M, y: CARD_Y, w: full, h: CARD_H, color })
      // Faixa da cor da meta como a borda esquerda dos cartões do app: o cartão por cima tem o raio menor,
      // então a faixa afina até sumir nos cantos em vez de virar uma barra grossa.
      ui.rect({ x: M + ACCENT, y: CARD_Y, w: full - ACCENT, h: CARD_H, radius: px(16) - ACCENT, color: COLORS.card })
      ui.text({
        x: M + px(16),
        y: CARD_Y,
        w: full - px(24),
        h: px(76),
        align_h: CENTER,
        text_style: WRAP,
        text_size: px(op.label.length > 14 ? 30 : 38),
        color: op.confirm ? COLORS.danger : COLORS.text,
        text: op.label
      })
      ui.text({ x: M + px(16), y: CARD_Y + px(74), w: full - px(24), h: px(30), align_h: CENTER, text_size: px(22), color: COLORS.muted, text: `Hoje: ${statusText(g)}` })

      if (opts.length > 1) ui.text({ x: M, y: px(230), w: full, h: px(26), text_size: px(22), color: COLORS.muted, text: `Próxima: ${opts[step(i, opts.length, 1)].label}` })
      if (this.state.note) ui.text({ x: M, y: px(254), w: full, h: px(24), text_size: px(22), color: this.state.pending ? COLORS.danger : COLORS.primary, text: this.state.note })

      createZone(ui, {
        label: this.state.pending ? 'Confirmar?' : 'Confirmar',
        color: this.state.pending ? COLORS.danger : color,
        hint: 'segure o botão: voltar',
        onPrev: () => this.move(-1),
        onNext: () => this.move(1),
        onMain: () => this.confirm()
      })
    }
  })
)
