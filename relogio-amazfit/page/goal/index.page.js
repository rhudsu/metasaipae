// Uma meta: marcar feito, somar quantidade, cronômetro de tempo ou "furei".
import { back } from '@zos/router'
import { showToast } from '@zos/interaction'
import { prop } from '@zos/ui'
import { BasePage } from '@zeppos/zml/base-page'
import { canvas, CENTER, COLORS, M, W, WRAP, px } from '../../utils/ui'
import { formatMinutes, formatNumber, hexColor, isDone, kindOf, quickAdds, ratio, statusText, unitOf } from '../../utils/goals'
import { goalById, mark, startTimer, stopTimer, sync, timerStart } from '../../utils/store'

const ROW_GAP = px(14)
const BTN_H = px(80)

const clock = (ms) => {
  const s = Math.floor(ms / 1000)
  const mm = String(Math.floor(s / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return `${mm}:${ss}`
}

Page(
  BasePage({
    state: { ui: null, id: null, confirmSlip: false, ticker: null, big: null },

    onInit(params) {
      try {
        this.state.id = JSON.parse(params || '{}').id
      } catch (e) {
        this.state.id = null
      }
      this.state.ui = canvas()
    },

    build() {
      this.render()
    },

    onDestroy() {
      this.stopTicker()
      this.state.ui && this.state.ui.clear()
    },

    stopTicker() {
      if (this.state.ticker) clearInterval(this.state.ticker)
      this.state.ticker = null
    },

    // Grava no relógio, mostra na hora e pede ao celular para enviar.
    act(value, add, leave) {
      mark(this.state.id, value, add)
      if (leave) {
        showToast({ content: 'Marcado' })
        back()
      } else this.render()
      sync(this)
        .then((res) => {
          if (res.errors && res.errors.length) showToast({ content: res.errors[0] })
          if (!leave) this.render()
        })
        .catch(() => {})
    },

    render() {
      const ui = this.state.ui
      this.stopTicker()
      ui.clear()
      const g = goalById(this.state.id)
      if (!g) {
        ui.text({ x: M, y: px(160), w: W - M * 2, h: px(80), align_h: CENTER, text: 'Meta não encontrada' })
        return
      }
      const color = hexColor(g.color)
      const kind = kindOf(g)
      const done = isDone(g)

      ui.rect({ x: M, y: px(20), w: px(10), h: px(76), radius: px(5), color })
      ui.text({ x: M + px(22), y: px(16), w: W - M * 2 - px(22), h: px(46), text: g.title, text_size: px(32) })
      ui.text({ x: M + px(22), y: px(60), w: W - M * 2 - px(22), h: px(36), text: statusText(g), text_size: px(22), color: COLORS.muted })

      let big = ''
      if (kind === 'amount') big = `${formatNumber(g.value)} / ${formatNumber(g.target)} ${unitOf(g)}`
      else if (kind === 'time') big = formatMinutes(g.value)
      else if (kind === 'slip') big = done ? 'Limpo' : 'Furou'
      else big = done ? (g.type === 'avoid' ? 'Limpo' : 'Feito') : 'Ainda não'
      this.state.big = ui.text({ x: M, y: px(110), w: W - M * 2, h: px(60), align_h: CENTER, text: big, text_size: px(44), color: done ? color : COLORS.text })

      let y = px(180)
      if (kind === 'amount' || kind === 'time') {
        const full = W - M * 2
        ui.rect({ x: M, y, w: full, h: px(10), radius: px(5), color: COLORS.card })
        const fill = Math.round(full * ratio(g))
        if (fill > 0) ui.rect({ x: M, y, w: fill, h: px(10), radius: px(5), color })
        y += px(30)
      }

      if (g.require_photo && kind !== 'slip' && !done) {
        ui.text({ x: M, y, w: W - M * 2, h: px(100), align_h: CENTER, text_style: WRAP, color: COLORS.muted, text_size: px(24), text: 'Essa meta pede foto. Marque pelo celular.' })
        return
      }

      if (kind === 'toggle') {
        const label = g.type === 'avoid' ? 'Fiquei limpo' : 'Marcar feito'
        ui.button({
          x: M,
          y,
          w: W - M * 2,
          h: BTN_H,
          text: done ? 'Desmarcar' : label,
          normal_color: done ? COLORS.card : color,
          color: done ? COLORS.text : 0x000000,
          click_func: () => this.act(done ? 0 : 1, false, !done)
        })
        return
      }

      if (kind === 'slip') {
        if (!done) {
          ui.button({ x: M, y, w: W - M * 2, h: BTN_H, text: 'Desfazer: fiquei limpo', click_func: () => this.act(1, false, true) })
          return
        }
        ui.button({
          x: M,
          y,
          w: W - M * 2,
          h: BTN_H,
          text: this.state.confirmSlip ? 'Toque de novo: furei' : 'Furei',
          normal_color: COLORS.danger,
          color: 0x000000,
          click_func: () => {
            if (this.state.confirmSlip) {
              this.state.confirmSlip = false
              return this.act(-1, false, true)
            }
            this.state.confirmSlip = true
            this.render()
            setTimeout(() => {
              if (!this.state.confirmSlip) return
              this.state.confirmSlip = false
              this.render()
            }, 3000)
          }
        })
        return
      }

      // Quantidade ou tempo: botões de somar em uma linha.
      const adds = quickAdds(g)
      const bw = Math.floor((W - M * 2 - ROW_GAP * (adds.length - 1)) / adds.length)
      adds.forEach((q, i) => {
        ui.button({
          x: M + i * (bw + ROW_GAP),
          y,
          w: bw,
          h: BTN_H,
          text: `+${formatNumber(q)}`,
          click_func: () => this.act(q, true, false)
        })
      })
      y += BTN_H + ROW_GAP

      if (kind === 'time') {
        const started = timerStart(g.id)
        const timerBtn = ui.button({
          x: M,
          y,
          w: W - M * 2,
          h: BTN_H,
          text: started ? `Parar · ${clock(Date.now() - started)}` : 'Iniciar cronômetro',
          normal_color: started ? COLORS.primary : COLORS.card,
          click_func: () => {
            if (!timerStart(g.id)) {
              startTimer(g.id)
              return this.render()
            }
            const minutes = Math.round(stopTimer(g.id) / 60000)
            if (minutes >= 1) this.act(minutes, true, false)
            else {
              showToast({ content: 'Menos de 1 minuto: não somou' })
              this.render()
            }
          }
        })
        if (started) {
          // O cronômetro continua contando mesmo saindo da tela: só a hora de início fica guardada.
          this.state.ticker = setInterval(() => {
            const ms = Date.now() - started
            timerBtn.setProperty(prop.TEXT, `Parar · ${clock(ms)}`)
            this.state.big && this.state.big.setProperty(prop.TEXT, formatMinutes(Number(g.value || 0) + ms / 60000))
          }, 1000)
        }
        y += BTN_H + ROW_GAP
      }

      if (Number(g.value) > 0) {
        ui.button({ x: M, y, w: W - M * 2, h: px(64), text: 'Zerar o dia', text_size: px(24), color: COLORS.muted, click_func: () => this.act(0, false, false) })
        y += px(64) + ROW_GAP
      }
      ui.rect({ x: 0, y, w: W, h: px(60), color: COLORS.bg })
    }
  })
)
