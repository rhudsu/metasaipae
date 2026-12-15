// Posts dos amigos: um por tela. Em cima só informação; embaixo a zona de toque (Reagir, trocar de post).
import { back } from '@zos/router'
import { BasePage } from '@zeppos/zml/base-page'
import { canvas, CENTER, COLORS, M, RIGHT, W, WRAP, px } from '../../utils/ui'
import { hexColor } from '../../utils/goals'
import { REMOVE, choices, clip, firstName, icon, mineOf, timeAgo, topReactions } from '../../utils/feed'
import { feedList, markSeen, react, syncFeed } from '../../utils/store'
import { createAura } from '../../utils/aura'
import { bindKeys, buzz, createZone, lockScroll, unbindKeys } from '../../utils/zone'

const CARD_Y = px(116)
const CARD_H = px(160)
const ACCENT = px(3)
const full = W - M * 2
const pic = (key) => ({ small: icon(key, 30), big: icon(key, 56) })

Page(
  BasePage({
    state: { ui: null, aura: null, id: null, mode: 'post', pick: 0, sentAt: 0, loading: false, offline: false },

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
    },

    onPause() {
      unbindKeys()
    },

    onDestroy() {
      unbindKeys()
      this.state.ui && this.state.ui.clear()
      this.state.aura && this.state.aura.destroy()
    },

    bind() {
      bindKeys({
        onClick: () => (this.state.mode === 'react' ? this.send() : this.main()),
        onDouble: () => (this.state.mode === 'react' ? this.choose(1) : this.move(1)),
        onLong: () => (this.state.mode === 'react' ? this.cancel() : back()),
        onUp: () => (this.state.mode === 'react' ? this.choose(-1) : this.move(-1)),
        onPrev: () => (this.state.mode === 'react' ? this.choose(-1) : this.move(-1)),
        onNext: () => (this.state.mode === 'react' ? this.choose(1) : this.move(1))
      })
    },

    posts() {
      return feedList() || []
    },

    // Posição atual. Depois da última fica a tela "Você viu tudo" (i = posts.length).
    current() {
      const list = this.posts()
      let i = this.state.id === 'end' ? list.length : list.findIndex((p) => p.id === this.state.id)
      if (i < 0) i = 0
      return { list, i, post: list[i] || null }
    },

    move(d) {
      const { list, i } = this.current()
      if (!list.length) return
      const j = Math.max(0, Math.min(list.length, i + d))
      if (j === i) return
      this.state.id = j === list.length ? 'end' : list[j].id
      this.state.mode = 'post'
      this.render()
    },

    main() {
      const { list, post } = this.current()
      if (!post) return list.length ? back() : this.refresh()
      const opts = choices(post)
      this.state.mode = 'react'
      this.state.pick = Math.max(0, opts.indexOf(mineOf(post)))
      this.render()
    },

    choose(d) {
      const { post } = this.current()
      if (!post) return
      const n = choices(post).length
      const j = Math.max(0, Math.min(n - 1, this.state.pick + d))
      if (j === this.state.pick) return
      this.state.pick = j
      buzz()
      this.render()
    },

    cancel() {
      this.state.mode = 'post'
      this.render()
    },

    send() {
      const { post } = this.current()
      if (!post) return
      const key = choices(post)[this.state.pick]
      react(post.id, key === REMOVE ? null : key)
      buzz()
      this.state.mode = 'post'
      this.state.sentAt = Date.now()
      this.render()
      setTimeout(() => this.render(), 900)
      this.refresh()
    },

    refresh() {
      if (this.state.loading) return
      this.state.loading = true
      const aura = this.state.aura
      aura.sync()
      syncFeed(this)
        .then((res) => {
          this.state.offline = !!res.offline
          if (res.paired === false) return back()
          res.offline ? aura.error() : aura.ok()
        })
        .catch(() => {
          this.state.offline = true
          aura.error()
        })
        .finally(() => {
          this.state.loading = false
          this.render()
        })
    },

    header(left, right, i, n) {
      const ui = this.state.ui
      ui.text({ x: M, y: px(70), w: full - px(110), h: px(30), text_size: px(24), color: COLORS.muted, text: left })
      if (right) ui.text({ x: M + full - px(110), y: px(70), w: px(110), h: px(30), align_h: RIGHT, text_size: px(24), color: COLORS.muted, text: right })
      if (n > 0) {
        ui.rect({ x: M, y: px(104), w: full, h: px(6), radius: px(3), color: COLORS.card })
        const seg = Math.max(px(12), Math.round(full / n))
        ui.rect({ x: M + Math.round(((full - seg) * i) / Math.max(1, n - 1)), y: px(104), w: seg, h: px(6), radius: px(3), color: COLORS.text })
      }
    },

    card(color) {
      const ui = this.state.ui
      ui.rect({ x: M, y: CARD_Y, w: full, h: CARD_H, color })
      ui.rect({ x: M + ACCENT, y: CARD_Y, w: full - ACCENT, h: CARD_H, radius: px(16) - ACCENT, color: COLORS.card })
    },

    hint(post) {
      if (this.state.offline) return 'sem conexão · envia depois'
      if (post && post.media) return 'tem foto: veja no celular'
      return 'segure o botão: voltar'
    },

    render() {
      const ui = this.state.ui
      ui.clear()
      const { list, i, post } = this.current()
      if (post) this.state.id = post.id
      if (!post) return list.length ? this.renderEnd(list) : this.renderEmpty()
      markSeen(post.id)
      if (this.state.mode === 'react') return this.renderReact(post, i, list.length)

      const color = post.color ? hexColor(post.color) : COLORS.primary
      this.header('Amigos', `${i + 1} de ${list.length}`, i, list.length + 1)
      this.card(color)
      const x = M + px(24)
      const w = full - px(34)
      ui.text({ x, y: CARD_Y + px(8), w: w - px(70), h: px(34), text_size: px(28), text: post.name || 'Amigo' })
      ui.text({ x: x + w - px(70), y: CARD_Y + px(8), w: px(64), h: px(34), align_h: RIGHT, text_size: px(20), color: COLORS.muted, text: timeAgo(post.created_at) })
      let y = CARD_Y + px(42)
      if (post.goal) {
        ui.text({ x, y, w, h: px(26), text_size: px(20), color, text: post.goal })
        y += px(28)
      }
      const lines = post.goal ? 2 : 3
      ui.text({ x, y, w, h: px(27) * lines, text_size: px(22), text_style: WRAP, color: 0xd8d8dc, text: clip(post.text || (post.media ? 'Foto' : ''), lines) })

      const top = topReactions(post)
      const ry = CARD_Y + CARD_H - px(34)
      if (!top.length) ui.text({ x, y: ry, w, h: px(30), text_size: px(20), color: COLORS.muted, text: 'Sem reações ainda' })
      let rx = x
      for (const [key, n] of top) {
        ui.img({ x: rx, y: ry, w: 30, h: 30, src: icon(key, 30) })
        ui.text({ x: rx + 32, y: ry, w: px(40), h: px(30), text_size: px(20), color: (post.mine || []).includes(key) ? COLORS.primary : COLORS.muted, text: String(n) })
        rx += px(74)
      }

      const mine = mineOf(post)
      const sent = Date.now() - this.state.sentAt < 900
      createZone(ui, {
        label: sent ? 'Enviado' : mine ? 'Trocar' : 'Reagir',
        icon: !sent && mine ? pic(mine) : null,
        color: sent ? COLORS.success : mine ? 0x2c2c2e : COLORS.primary,
        textColor: mine && !sent ? COLORS.text : 0x000000,
        hint: this.hint(post),
        noLeft: i === 0,
        onPrev: () => this.move(-1),
        onNext: () => this.move(1),
        onMain: () => this.main()
      })
    },

    renderReact(post, i, n) {
      const ui = this.state.ui
      const opts = choices(post)
      const k = this.state.pick
      const key = opts[k]
      this.header(`Reagir · ${firstName(post.name)}`, `${k + 1} de ${opts.length}`, k, opts.length)
      this.card(post.color ? hexColor(post.color) : COLORS.primary)
      if (key === REMOVE) ui.text({ x: M, y: CARD_Y, w: full, h: CARD_H, align_h: CENTER, text_size: px(34), color: COLORS.danger, text: 'Tirar reação' })
      else ui.img({ x: Math.round((W - 96) / 2), y: CARD_Y + Math.round((CARD_H - 96) / 2), w: 96, h: 96, src: icon(key, 96) })

      const side = (j) => (j < 0 || j >= opts.length ? null : opts[j] === REMOVE ? null : icon(opts[j], 44))
      createZone(ui, {
        label: key === REMOVE ? 'Tirar' : 'Enviar',
        icon: key === REMOVE ? null : pic(key),
        color: key === REMOVE ? COLORS.danger : COLORS.primary,
        hint: 'segure o botão: cancelar',
        leftIcon: side(k - 1),
        rightIcon: side(k + 1),
        right: k + 1 < opts.length && opts[k + 1] === REMOVE ? 'Tirar' : null,
        noLeft: k === 0,
        noRight: k === opts.length - 1,
        onPrev: () => this.choose(-1),
        onNext: () => this.choose(1),
        onMain: () => this.send()
      })
    },

    renderEnd(list) {
      const ui = this.state.ui
      this.header('Amigos', '', list.length, list.length + 1)
      this.card(COLORS.success)
      ui.text({ x: M, y: CARD_Y + px(30), w: full, h: px(46), align_h: CENTER, text_size: px(34), text: 'Você viu tudo' })
      ui.text({ x: M + px(20), y: CARD_Y + px(80), w: full - px(40), h: px(56), align_h: CENTER, text_style: WRAP, text_size: px(22), color: COLORS.muted, text: 'Posts novos aparecem aqui' })
      createZone(ui, { label: 'Voltar', color: COLORS.text, hint: this.state.offline ? 'sem conexão com o celular' : '', noRight: true, onPrev: () => this.move(-1), onNext: () => {}, onMain: () => back() })
    },

    renderEmpty() {
      const ui = this.state.ui
      this.header('Amigos', '', 0, 0)
      this.card(COLORS.muted)
      ui.text({
        x: M + px(20),
        y: CARD_Y,
        w: full - px(40),
        h: CARD_H,
        align_h: CENTER,
        text_style: WRAP,
        text_size: px(26),
        color: COLORS.muted,
        text: this.state.loading ? 'Buscando posts…' : this.state.offline ? 'Sem conexão com o celular' : 'Nenhum post dos amigos nesta semana'
      })
      createZone(ui, { label: this.state.offline ? 'Tentar' : 'Voltar', arrows: false, hint: 'segure o botão: voltar', onMain: () => (this.state.offline ? this.refresh() : back()) })
    }
  })
)
