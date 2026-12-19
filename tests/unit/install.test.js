import { describe, expect, it } from 'vitest'
import { detectAndroidApp } from '../../src/lib/install'

const store = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }
}

describe('app Android', () => {
  it('reconhece a abertura pelo ícone e lembra depois do login', () => {
    const s = store()
    expect(detectAndroidApp('?app=android', '', s)).toBe(true)
    expect(detectAndroidApp('', 'https://accounts.google.com/', s)).toBe(true)
  })

  it('reconhece a abertura por um convite', () => {
    expect(detectAndroidApp('', 'android-app://app.metasaipae.pulseira/', store())).toBe(true)
  })

  it('não confunde com o navegador nem com outro app', () => {
    expect(detectAndroidApp('', '', store())).toBe(false)
    expect(detectAndroidApp('?marcar=1', 'android-app://com.whatsapp/', store())).toBe(false)
  })
})
