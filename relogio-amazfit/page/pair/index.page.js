// Conectar: o relógio mostra um código; a pessoa digita no app (Configurações → Relógio).
import { back } from '@zos/router'
import { showToast } from '@zos/interaction'
import { setPageBrightTime } from '@zos/display'
import { BasePage } from '@zeppos/zml/base-page'
import { canvas, CENTER, COLORS, H, M, W, WRAP, px } from '../../utils/ui'
import { formatCode } from '../../utils/goals'
import { sync } from '../../utils/store'
import { bindKeys, lockScroll, unbindKeys } from '../../utils/zone'
import { createAura } from '../../utils/aura'

Page(
  BasePage({
    state: { ui: null, aura: null, code: null, status: 'loading', message: '', poll: null },

    onInit() {
      this.state.aura = createAura()
      this.state.ui = canvas()
      lockScroll()
      try {
        setPageBrightTime({ brightTime: 120000 }) // tela acesa enquanto a pessoa digita o código
      } catch (e) {}
    },

    build() {
      this.bind()
      this.start()
    },

    onResume() {
      this.bind()
    },

    onPause() {
      unbindKeys()
    },

    // Botão físico: clique gera outro código quando o anterior expirou ou deu erro; toque longo volta.
    bind() {
      bindKeys({
        onClick: () => {
          if (this.state.status === 'expired' || this.state.status === 'error') this.start()
        },
        onLong: () => back()
      })
    },

    onDestroy() {
      unbindKeys()
      this.stopPoll()
      this.state.ui && this.state.ui.clear()
      this.state.aura && this.state.aura.destroy()
    },

    stopPoll() {
      if (this.state.poll) clearInterval(this.state.poll)
      this.state.poll = null
    },

    start() {
      this.stopPoll()
      this.state.status = 'loading'
      this.state.aura.sync()
      this.render()
      this.request({ method: 'PAIR_START' }, { timeout: 20000 })
        .then((res) => {
          this.state.aura.stop()
          this.state.code = res.code
          this.state.status = 'waiting'
          this.render()
          this.state.poll = setInterval(() => this.check(), 3000)
        })
        .catch((e) => {
          this.state.status = 'error'
          this.state.aura.error()
          this.state.message = (e && e.message) || 'Sem conexão com o celular'
          this.render()
        })
    },

    check() {
      this.request({ method: 'PAIR_CHECK' }, { timeout: 15000 })
        .then((res) => {
          if (res.status === 'ok') {
            this.stopPoll()
            this.state.aura.ok()
            showToast({ content: `Conectado${res.name ? ': ' + res.name : ''}` })
            sync(this)
              .catch(() => {})
              .finally(() => back())
          } else if (res.status === 'expired') {
            this.stopPoll()
            this.state.status = 'expired'
            this.render()
          }
        })
        .catch(() => {}) // celular longe por um instante: tenta de novo no próximo ciclo
    },

    render() {
      const ui = this.state.ui
      ui.clear()
      const { status } = this.state
      ui.text({ x: M, y: px(24), w: W - M * 2, h: px(44), align_h: CENTER, text: 'Conectar relógio', text_size: px(30) })

      if (status === 'waiting') {
        ui.text({ x: M, y: px(90), w: W - M * 2, h: px(90), align_h: CENTER, text: formatCode(this.state.code), text_size: px(64), color: COLORS.primary })
        ui.text({
          x: M,
          y: px(190),
          w: W - M * 2,
          h: px(160),
          align_h: CENTER,
          text_style: WRAP,
          color: COLORS.muted,
          text_size: px(23),
          text: 'No celular, abra o Metas com Amigos → Configurações → Relógio e digite este código.'
        })
        ui.text({ x: M, y: H - px(80), w: W - M * 2, h: px(40), align_h: CENTER, color: COLORS.muted, text_size: px(20), text: 'Aguardando… vale por 10 minutos' })
        return
      }

      const msg =
        status === 'loading'
          ? 'Gerando código…'
          : status === 'expired'
            ? 'O código expirou.'
            : `Não deu para gerar o código. ${this.state.message}. Confira se o app Zepp está aberto e com internet.`
      ui.text({ x: M, y: px(100), w: W - M * 2, h: px(180), align_h: CENTER, text_style: WRAP, color: COLORS.muted, text_size: px(24), text: msg })
      if (status !== 'loading') {
        ui.button({ x: M, y: H - px(130), w: W - M * 2, text: 'Gerar outro código', normal_color: COLORS.primary, click_func: () => this.start() })
      }
    }
  })
)
