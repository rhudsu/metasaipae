// Borda da tela que mostra a sincronização, igual ao Bip 6:
// branco pulsando enquanto sincroniza, verde que some quando dá certo, vermelho pulsando no erro.
// set({ color, opacity }) redesenha a borda na página. prefs().aura: 'always' | 'error' | 'never'.
import { prefs } from './store.js'

export function createAura(set) {
  let pulse = null
  let fade = null

  const stop = () => {
    if (pulse) clearInterval(pulse)
    if (fade) clearTimeout(fade)
    pulse = null
    fade = null
  }
  const off = () => set({ color: '#000000', opacity: 0 })

  const pulsing = (color) => {
    stop()
    let on = true
    set({ color, opacity: 1 })
    pulse = setInterval(() => {
      on = !on
      set({ color, opacity: on ? 1 : 0.25 })
    }, 500)
  }

  return {
    sync() {
      if (prefs().aura !== 'always') return
      pulsing('#ffffff')
    },
    ok() {
      stop()
      if (prefs().aura !== 'always') return off()
      set({ color: '#39d353', opacity: 1 })
      fade = setTimeout(off, 1200)
    },
    error() {
      if (prefs().aura === 'never') return off()
      pulsing('#ff5a52')
      fade = setTimeout(() => {
        stop()
        off()
      }, 6000)
    },
    destroy() {
      stop()
    }
  }
}
