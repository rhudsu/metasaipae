import { describe, expect, it } from 'vitest'
import { MAX_MEDIA, addFiles, clock } from '../../src/lib/media'

const video = (mb = 1) => new File([new Uint8Array(Math.round(mb * 1024 * 1024))], 'v.mp4', { type: 'video/mp4' })
const photo = () => new File([new Uint8Array(10)], 'f.jpg', { type: 'image/jpeg' })
const lasting = (s) => async () => s

describe('vídeo do post', () => {
  it('aceita vídeo de até 30 segundos e guarda a duração', async () => {
    const r = await addFiles([], [video()], lasting(30))
    expect(r.error).toBe('')
    expect(r.items).toHaveLength(1)
    expect(r.items[0]).toMatchObject({ kind: 'video', duration: 30 })
  })

  it('recusa vídeo com mais de 30 segundos', async () => {
    const r = await addFiles([], [video()], lasting(31))
    expect(r.items).toHaveLength(0)
    expect(r.error).toContain('30 segundos')
  })

  it('aceita quando não dá para ler a duração', async () => {
    const r = await addFiles([], [video()], lasting(null))
    expect(r.items).toHaveLength(1)
    expect(r.items[0].duration).toBeUndefined()
  })

  it('usa a duração que a câmera mediu sem ler o arquivo', async () => {
    let read = false
    const r = await addFiles([], [{ file: video(), duration: 12 }], async () => ((read = true), 99))
    expect(read).toBe(false)
    expect(r.items[0].duration).toBe(12)
  })

  it('recusa vídeo grande antes de olhar a duração', async () => {
    let read = false
    const r = await addFiles([], [video(26)], async () => ((read = true), 5))
    expect(read).toBe(false)
    expect(r.error).toContain('25 MB')
  })

  it('continua contando o limite de mídias com a câmera', async () => {
    const r = await addFiles([], [photo(), photo(), photo(), { file: video(), duration: 3 }], lasting(3))
    expect(r.items).toHaveLength(MAX_MEDIA)
    expect(r.error).toContain(`no máximo ${MAX_MEDIA}`)
  })

  it('mostra o tempo em m:ss', () => {
    expect(clock(0)).toBe('0:00')
    expect(clock(12.4)).toBe('0:12')
    expect(clock(30)).toBe('0:30')
    expect(clock(75)).toBe('1:15')
  })
})
