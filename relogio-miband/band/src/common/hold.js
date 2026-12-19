// Toque, segurar e arrastar na pílula de ação (testado em tests/hold.test.mjs).
// cfg: { holdMs, scrub: { count, index } | null, holdOnly, twoStage }
//  - scrub: segurar 0,4 s mostra os valores; arrastar troca; soltar escolhe (pick).
//  - holdOnly (cronômetro rodando): toque não faz nada ('short'); segurar até encher = 'hold'; segurar o dobro = 'hold2'.
//  - sem nada disso: toque = 'tap'; segurar até encher = 'hold'.
export const SCRUB_MS = 400
export const SCRUB_STEP = 30
const MOVE = 12

export function createHold(cfg) {
  const holdMs = cfg.holdMs || 900
  let t0 = 0
  let x0 = 0
  let y0 = 0
  let moved = false
  let scrubbing = false
  let index = cfg.scrub ? cfg.scrub.index : 0
  let active = false

  const clampIndex = (i) => Math.max(0, Math.min(cfg.scrub.count - 1, i))

  return {
    get scrubbing() {
      return scrubbing
    },
    get index() {
      return index
    },
    down(x, t, y = 0) {
      active = true
      t0 = t
      x0 = x
      y0 = y
      moved = false
      scrubbing = false
      index = cfg.scrub ? cfg.scrub.index : 0
    },
    // Estado para desenhar enquanto o dedo está apertado.
    tick(t) {
      if (!active) return { fill: 0 }
      const e = t - t0
      if (cfg.scrub) {
        if (!scrubbing && !moved && e >= SCRUB_MS) scrubbing = true
        return { fill: 0, scrubbing, index }
      }
      if (moved) return { fill: 0 }
      if (cfg.holdOnly && cfg.twoStage) {
        if (e < holdMs) return { fill: e / holdMs }
        if (e < holdMs * 2) return { fill: (e - holdMs) / holdMs, red: true, label: 'Solte: pausa' }
        return { fill: 1, red: true, label: 'Solte: parar e salvar' }
      }
      return { fill: Math.min(1, e / holdMs), label: e >= holdMs && cfg.holdLabel ? cfg.holdLabel : null }
    },
    move(x, y = y0) {
      if (!active) return
      const dx = x - x0
      if (scrubbing) index = clampIndex(cfg.scrub.index + Math.round(dx / SCRUB_STEP))
      else if (Math.abs(dx) > MOVE || Math.abs(y - y0) > MOVE) moved = true
    },
    up(t) {
      if (!active) return { type: 'none' }
      active = false
      const e = t - t0
      if (scrubbing) return { type: 'pick', index }
      if (moved) return { type: 'cancel' }
      if (cfg.holdOnly) {
        if (e < holdMs) return { type: 'short' }
        return { type: cfg.twoStage && e >= holdMs * 2 ? 'hold2' : 'hold' }
      }
      return { type: e >= holdMs && !cfg.scrub ? 'hold' : 'tap' }
    }
  }
}
