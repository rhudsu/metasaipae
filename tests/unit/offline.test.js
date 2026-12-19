import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let online = true
let ob, pending, cache

beforeEach(async () => {
  online = true
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval'] })
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
  vi.resetModules()
  ob = await import('../../src/lib/outbox')
  pending = await import('../../src/lib/pending')
  cache = await import('../../src/lib/cache')
})
afterEach(() => vi.useRealTimers())

const netError = () => Object.assign(new TypeError('Failed to fetch'))

describe('fila de sincronização', () => {
  it('com internet grava direto', async () => {
    const fn = vi.fn(async (x) => x * 2)
    expect(await ob.queueable('dobro', fn)(21)).toBe(42)
    expect(ob.pendingOps()).toEqual([])
  })

  it('sem internet guarda na fila sem tentar', async () => {
    online = false
    const fn = vi.fn()
    expect(await ob.queueable('op', fn)(1, { a: 2 })).toBeNull()
    expect(fn).not.toHaveBeenCalled()
    expect(ob.pendingOps()).toMatchObject([{ name: 'op', args: [1, { a: 2 }] }])
    expect(ob.status()).toMatchObject({ pending: 1, online: false })
  })

  it('erro de rede guarda na fila; erro de verdade aparece para a pessoa', async () => {
    const op = ob.queueable('op', vi.fn().mockRejectedValueOnce(netError()).mockRejectedValueOnce(new Error('sem permissão')))
    expect(await op(1)).toBeNull()
    expect(ob.pendingOps()).toHaveLength(1)
    localStorage.clear()
    await expect(op(2)).rejects.toThrow('sem permissão')
    expect(ob.pendingOps()).toHaveLength(0)
  })

  it('ao voltar a internet envia tudo na ordem', async () => {
    online = false
    const calls = []
    const op = ob.queueable('op', async (x) => calls.push(x))
    await op('a')
    await op('b')
    online = true
    await op('c')
    expect(calls).toEqual([])
    await ob.flush()
    expect(calls).toEqual(['a', 'b', 'c'])
    expect(ob.status().pending).toBe(0)
  })

  it('para no primeiro erro de rede e mantém o resto', async () => {
    online = false
    const fn = vi.fn().mockResolvedValueOnce('ok').mockRejectedValueOnce(netError())
    const op = ob.queueable('op', fn)
    await op(1); await op(2); await op(3)
    online = true
    await ob.flush()
    expect(ob.pendingOps().map((o) => o.args[0])).toEqual([2, 3])
  })

  it('descarta o registro recusado pelo servidor e segue com os outros', async () => {
    online = false
    const fn = vi.fn().mockRejectedValueOnce(new Error('dia bloqueado')).mockResolvedValue('ok')
    const op = ob.queueable('op', fn)
    await op(1); await op(2)
    online = true
    await ob.flush()
    expect(ob.pendingOps()).toEqual([])
    expect(fn).toHaveBeenCalledTimes(2)
    expect(ob.status().lastError).toBe(null)
  })

  it('avisa quem acompanha a fila', async () => {
    const seen = []
    ob.subscribe((s) => seen.push(s.pending))
    online = false
    await ob.queueable('op', vi.fn())(1)
    expect(seen).toEqual([0, 1])
  })
})

describe('dados da fila aparecem na tela', () => {
  const g = { id: 'g1', user_id: 'u1' }

  it('check-in pendente substitui o do servidor', async () => {
    online = false
    const set = ob.queueable('setCheckin', vi.fn())
    await set(g, '2026-12-09', 5, 'nota', null)
    await set(g, '2026-12-08', 0, '', null)
    await set(g, '2026-12-07', -1, '', null)
    const rows = [{ goal_id: 'g1', day: '2026-12-09', value: 1 }, { goal_id: 'g1', day: '2026-12-08', value: 1 }, { goal_id: 'g2', day: '2026-12-09', value: 1 }]
    const out = pending.overlayCheckins(rows, (x) => x.id === 'g1')
    expect(out.find((r) => r.goal_id === 'g1' && r.day === '2026-12-09')).toMatchObject({ value: 5, note: 'nota' })
    expect(out.some((r) => r.goal_id === 'g1' && r.day === '2026-12-08')).toBe(false)
    expect(out.find((r) => r.day === '2026-12-07').value).toBe(-1)
    expect(out.find((r) => r.goal_id === 'g2')).toBeTruthy()
  })

  it('leitura que começou antes de um check-in não desfaz o que foi marcado', async () => {
    const g1 = [{ id: 'g1', user_id: 'u1' }, '2026-12-09']
    const rows = [{ goal_id: 'g1', day: '2026-12-09', value: 200 }]
    const readAt = Date.now() - 1
    let finish
    const sending = pending.trackCheckin([...g1, 400, null, null], () => new Promise((r) => (finish = r)))
    expect(pending.overlayCheckins(rows, () => true, readAt)[0].value).toBe(400)
    finish()
    await sending
    expect(pending.overlayCheckins(rows, () => true, readAt)[0].value).toBe(400)
    expect(pending.overlayCheckins(rows, () => true, Date.now() + 1)[0].value).toBe(200)
    await expect(pending.trackCheckin([...g1, 600, null, null], () => Promise.reject(new Error('sem permissão')))).rejects.toThrow()
    expect(pending.overlayCheckins(rows, () => true, Date.now() + 1)[0].value).toBe(200)
  })

  it('etapas pendentes do projeto', async () => {
    online = false
    await ob.queueable('addStep', vi.fn())('p1', 'Nova', 5, 's9')
    await ob.queueable('updateStep', vi.fn())('s1', { status: 'done' })
    await ob.queueable('deleteStep', vi.fn())('s2')
    const p = { id: 'p1', project_steps: [{ id: 's1', status: 'todo', position: 1 }, { id: 's2', status: 'todo', position: 2 }] }
    const out = pending.overlaySteps(p)
    expect(out.project_steps.map((s) => [s.id, s.status])).toEqual([['s1', 'done'], ['s9', 'todo']])
  })
})

describe('cache', () => {
  it('lê o que gravou e ignora lixo', () => {
    cache.writeCache('a', { x: 1 })
    expect(cache.readCache('a')).toEqual({ x: 1 })
    localStorage.setItem('mc1:b', '{quebrado')
    expect(cache.readCache('b')).toBeUndefined()
  })

  it('sair da conta limpa o cache mas não perde a fila', () => {
    cache.writeCache('today-goals', [1])
    cache.writeCache('outbox', [{ name: 'op' }])
    localStorage.setItem('outra-coisa', '1')
    cache.clearCache()
    expect(cache.readCache('today-goals')).toBeUndefined()
    expect(cache.readCache('outbox')).toHaveLength(1)
    expect(localStorage.getItem('outra-coisa')).toBe('1')
  })

  it('reconhece erro de rede', () => {
    expect(cache.isNetworkError(netError())).toBe(true)
    expect(cache.isNetworkError({ network: true })).toBe(true)
    expect(cache.isNetworkError(new Error('duplicate key'))).toBe(false)
    online = false
    expect(cache.isNetworkError(new Error('qualquer'))).toBe(true)
  })
})

describe('feed sem internet', () => {
  const me = { id: 'u1', name: 'Eu' }
  const posts = [{ id: 'p1', user_id: 'u2', post_comments: [{ id: 'c1', text: 'oi', user_id: 'u2', created_at: '2026-01-01' }], post_reactions: [] }]

  it('post, comentário e reação pendentes aparecem; apagados somem', async () => {
    online = false
    await ob.queueable('createPost', vi.fn())({ id: 'novo', userId: 'u1', goalId: null, text: 'Fiz!', imageUrl: 'local:abc' })
    await ob.queueable('addComment', vi.fn())('c2', 'p1', 'u1', 'Boa')
    await ob.queueable('setReaction', vi.fn())('p1', 'u1', '🔥', true)
    await ob.queueable('deleteComment', vi.fn())('c1')
    const out = pending.overlayFeed(posts, me)
    expect(out[0]).toMatchObject({ id: 'novo', pending: true, text: 'Fiz!', image_url: 'local:abc', profiles: me })
    expect(out[1].post_comments.map((c) => [c.id, !!c.pending])).toEqual([['c2', true]])
    expect(out[1].post_reactions).toEqual([{ user_id: 'u1', emoji: '🔥' }])
    await ob.queueable('deletePost', vi.fn())('novo')
    expect(pending.overlayFeed(posts, me).some((p) => p.id === 'novo')).toBe(false)
  })

  it('sem nada na fila devolve a mesma lista', () => {
    expect(pending.overlayFeed(posts, me)).toBe(posts)
  })
})

describe('aviso de erro', () => {
  it('sem internet vira aviso discreto e não caixa de erro', async () => {
    const notice = await import('../../src/lib/notice')
    const seen = []
    notice.onNotice((n) => seen.push(n))
    const setError = vi.fn()
    notice.fail(Object.assign(new Error('x'), { network: true }), setError)
    expect(setError).toHaveBeenCalledWith('')
    expect(seen.at(-1)).toMatchObject({ text: notice.OFFLINE_SEND, kind: 'offline' })
    notice.fail(new Error('Nome muito longo'), setError)
    expect(setError).toHaveBeenLastCalledWith('Nome muito longo')
  })

  it('o mesmo aviso não se repete em seguida', async () => {
    const notice = await import('../../src/lib/notice')
    const seen = []
    notice.onNotice((n) => seen.push(n))
    notice.notify('a')
    notice.notify('a')
    expect(seen).toHaveLength(1)
  })

  it('registro feito sem internet avisa que ficou salvo', async () => {
    const seen = []
    ob.onQueued((name) => seen.push(name))
    online = false
    await ob.queueable('setCheckin', vi.fn())({ id: 'g' }, '2026-12-09', 1)
    expect(seen).toEqual(['setCheckin'])
  })
})
