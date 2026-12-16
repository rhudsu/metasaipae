// Descanso entre séries. Em cima só informação; embaixo a zona de toque (mesmo esquema do Metas).
import { prop } from '@zos/ui'
import { Time, Vibrator, VIBRATOR_SCENE_DURATION_LONG } from '@zos/sensor'
import { localStorage } from '@zos/storage'
import { set as setAlarm, cancel as cancelAlarm } from '@zos/alarm'
import { setWakeUpRelaunch } from '@zos/display'
import { BasePage } from '@zeppos/zml/base-page'
import { canvas, CENTER, COLORS, M, RIGHT, W, px } from '../utils/ui'
import { createAura } from '../utils/aura'
import { bindKeys, createZone, lockScroll, unbindKeys } from '../utils/zone'
import { ADDS, PRESETS, addTime, backAt, fmt, left, nearest, nudge, restore, start, stop, tick, view } from '../utils/rest'

const CARD_Y = px(116)
const CARD_H = px(136)
const ACCENT = px(3)
const BAR_W = W - M * 2 - px(34)
const LATE_BUZZ_MS = 60000
const KEY = 'descanso'

const load = () => {
  try {
    return restore(JSON.parse(localStorage.getItem(KEY) || 'null'))
  } catch (e) {
    return restore(null)
  }
}

let vibrator = null
function longBuzz() {
  try {
    if (!vibrator) vibrator = new Vibrator()
    vibrator.setMode(VIBRATOR_SCENE_DURATION_LONG)
    vibrator.start()
  } catch (e) {}
}

Page(
  BasePage({
    state: { ui: null, aura: null, s: null, note: '', noteAt: 0, flash: 0, ticker: null, w: null },

    onInit() {
      this.state.ui = canvas()
      this.state.aura = createAura()
      this.state.s = load()
      lockScroll()
    },

    build() {
      this.resume()
    },

    onResume() {
      this.resume()
    },

    onPause() {
      unbindKeys()
      this.stopTicker()
    },

    onDestroy() {
      this.stopTicker()
      this.state.aura && this.state.aura.destroy()
    },

    resume() {
      this.state.s = load()
      this.bind()
      this.check(true)
      this.render()
    },

    bind() {
      bindKeys({
        onClick: () => (this.state.s.mode === 'run' ? this.doStop() : this.doStart()),
        onLong: () => this.state.s.mode === 'run' && this.doStop()
      })
    },

    save(s) {
      this.state.s = s
      try {
        localStorage.setItem(KEY, JSON.stringify(s))
      } catch (e) {}
    },

    // Alarme do sistema: se a tela apagar e o app fechar, ele reabre o Descanso na hora de voltar.
    schedule(s) {
      this.unschedule(s)
      const delay = Math.ceil((s.end - Date.now()) / 1000)
      if (delay <= 0) return s
      try {
        const id = setAlarm({ url: 'page/index', delay })
        return { ...s, alarm: id || 0 }
      } catch (e) {
        return s
      }
    },

    unschedule(s) {
      if (s && s.alarm) {
        try {
          cancelAlarm({ id: s.alarm })
        } catch (e) {}
      }
      return { ...s, alarm: 0 }
    },

    note(text) {
      this.state.note = text
      this.state.noteAt = Date.now()
    },

    doStart() {
      const s = this.schedule(start(this.state.s, Date.now()))
      this.state.note = ''
      this.save(s)
      try {
        setWakeUpRelaunch({ relaunch: true })
      } catch (e) {}
      this.render()
    },

    doStop() {
      this.save(stop(this.unschedule(this.state.s)))
      this.state.note = ''
      try {
        setWakeUpRelaunch({ relaunch: false })
      } catch (e) {}
      this.render()
    },

    doRestart() {
      this.save(this.schedule(start(this.state.s, Date.now())))
      this.note('Recomeçou')
      this.render()
    },

    doAdd() {
      this.save(this.schedule(addTime(this.state.s, Date.now())))
      this.state.flash = Date.now()
      this.note(`+${ADDS[this.state.s.add]} s no descanso`)
      this.render()
    },

    doNudge(d) {
      this.save(nudge(this.state.s, d))
      this.render()
    },

    // Passou do zero? Vira "feito" uma vez só, e só aí vibra (o alarme e o ticker não vibram duas vezes).
    check(silentIfLate) {
      const now = Date.now()
      const r = tick(this.state.s, now)
      if (!r.finished) return false
      this.save(this.unschedule(r.s))
      if (!silentIfLate || now - r.s.doneAt < LATE_BUZZ_MS) {
        longBuzz()
        this.state.aura.done()
      }
      return true
    },

    stopTicker() {
      if (this.state.ticker) clearInterval(this.state.ticker)
      this.state.ticker = null
    },

    render() {
      const ui = this.state.ui
      this.stopTicker()
      ui.clear()
      const s = this.state.s
      const run = s.mode === 'run'
      const done = s.mode === 'done'
      const full = W - M * 2
      const accent = done ? COLORS.success : COLORS.primary

      ui.text({ x: M, y: px(70), w: px(220), h: px(30), text_size: px(24), color: COLORS.muted, text: 'Descanso' })
      ui.text({ x: M, y: px(70), w: full, h: px(30), align_h: RIGHT, text_size: px(24), color: COLORS.muted, text: `Série ${s.set}` })
      ui.rect({ x: M, y: px(104), w: full, h: px(6), radius: px(3), color: COLORS.card })
      const top = ui.rect({ x: M, y: px(104), w: px(6), h: px(6), radius: px(3), color: COLORS.text })

      const flash = Date.now() - this.state.flash < 900
      ui.rect({ x: M, y: CARD_Y, w: full, h: CARD_H, color: accent })
      ui.rect({ x: M + ACCENT, y: CARD_Y, w: full - ACCENT, h: CARD_H, radius: px(16) - ACCENT, color: flash ? 0x14361d : COLORS.card })
      ui.text({ x: M + px(24), y: CARD_Y + px(8), w: px(200), h: px(40), text_size: px(28), text: done ? 'Bora, próxima!' : run ? 'Descansando' : 'Pausa' })
      ui.text({ x: M + px(150), y: CARD_Y + px(8), w: full - px(162), h: px(40), align_h: RIGHT, text_size: px(22), color: COLORS.muted, text: run || done ? `padrão ${fmt(s.base)}` : 'padrão' })
      const clock = ui.text({ x: M + ACCENT, y: CARD_Y + px(40), w: full - ACCENT, h: px(72), align_h: CENTER, text_size: px(68), text: '' })
      const barX = M + px(24)
      const barY = CARD_Y + CARD_H - px(20)
      let bar = null
      if (!done) {
        ui.rect({ x: barX, y: barY, w: BAR_W, h: px(6), radius: px(3), color: 0x2c2c2e })
        bar = ui.rect({ x: barX, y: barY, w: BAR_W, h: px(6), radius: px(3), color: COLORS.primary })
      }
      const status = ui.text({ x: M, y: px(254), w: full, h: px(24), text_size: px(22), color: COLORS.muted, text: '' })

      const sc = run
        ? { labels: ADDS.map((v) => `+${v} s`), short: ADDS.map((v) => `+${v}`), index: s.add, onPick: (i) => (this.save({ ...this.state.s, add: i }), this.render()) }
        : { labels: PRESETS.map(fmt), short: PRESETS.map(fmt), index: nearest(s.base), onPick: (i) => (this.save({ ...this.state.s, base: PRESETS[i] }), this.render()) }

      createZone(ui, {
        label: run ? `+${ADDS[s.add]} s` : 'Iniciar',
        color: COLORS.primary,
        left: run ? '✕' : '−15',
        right: run ? '↺' : '+15',
        hint: done ? 'toque para a próxima pausa' : 'segure e arraste: outro valor',
        scrub: sc,
        onLeft: () => (this.state.s.mode === 'run' ? this.doStop() : this.doNudge(-15)),
        onRight: () => (this.state.s.mode === 'run' ? this.doRestart() : this.doNudge(15)),
        onMain: () => (this.state.s.mode === 'run' ? this.doAdd() : this.doStart())
      })

      const paint = () => {
        const cur = this.state.s
        const v = view(cur, Date.now())
        const late = v.last
        clock.setProperty(prop.MORE, { text: v.clock, color: cur.mode === 'run' ? (late ? COLORS.danger : COLORS.primary) : cur.mode === 'done' ? (v.over >= 1 ? COLORS.muted : COLORS.success) : COLORS.text })
        if (bar) {
          const w = Math.max(px(6), Math.round(BAR_W * v.ratio))
          bar.setProperty(prop.MORE, { x: barX, y: barY, w, h: px(6), color: late ? COLORS.danger : COLORS.primary })
          bar.setProperty(prop.VISIBLE, v.ratio > 0)
        }
        const k = cur.mode === 'run' ? 1 - v.ratio : cur.mode === 'done' ? 1 : 0
        top.setProperty(prop.MORE, { x: M, y: px(104), w: Math.max(px(6), Math.round(full * k)), h: px(6) })
        top.setProperty(prop.VISIBLE, k > 0)
        if (this.state.note && Date.now() - this.state.noteAt > 1600) this.state.note = ''
        let text = ''
        let color = COLORS.muted
        if (this.state.note) {
          text = this.state.note
          color = COLORS.primary
        } else if (cur.mode === 'run') {
          if (late) {
            text = 'Prepare-se'
            color = COLORS.danger
          } else {
            const t = new Time()
            text = `Volta às ${backAt(t.getHours(), t.getMinutes(), t.getSeconds(), left(cur, Date.now()))}`
          }
        } else if (cur.mode === 'done') text = `Série ${cur.set - 1} concluída`
        status.setProperty(prop.MORE, { text, color })
      }
      paint()

      this.state.ticker = setInterval(() => {
        if (this.check(false)) return this.render()
        paint()
      }, run ? 250 : 1000)
      if (flash) setTimeout(() => this.render(), 900)
    }
  })
)
