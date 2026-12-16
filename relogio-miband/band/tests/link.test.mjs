import { test } from 'node:test'
import assert from 'node:assert/strict'
import { receive, request, useModule } from '../src/common/link.js'
import { fakeInterconnect } from './fakes.mjs'

const frameOf = (sent) => JSON.parse(sent.data.frame)

test('pedido vai como objeto { frame } e a resposta volta pelo id', async () => {
  const f = fakeInterconnect()
  useModule(f.module)
  const p = request('SYNC', { day: '2026-12-16' })
  const msg = frameOf(f.sent[0])
  assert.equal(msg.method, 'SYNC')
  assert.deepEqual(msg.params, { day: '2026-12-16' })
  receive(JSON.stringify({ id: msg.id, ok: true, data: { done: 2 } }))
  assert.deepEqual(await p, { done: 2 })
})

test('resposta grande chega em partes, em qualquer ordem', async () => {
  const f = fakeInterconnect()
  useModule(f.module)
  const p = request('FEED')
  const { id } = frameOf(f.sent[0])
  const whole = JSON.stringify({ id, ok: true, data: { feed: [{ id: 'a', text: 'Olá, ação!' }] } })
  const chunks = [whole.slice(0, 20), whole.slice(20, 41), whole.slice(41)]
  receive({ id, part: 2, total: 3, chunk: chunks[2] })
  receive(JSON.stringify({ id, part: 0, total: 3, chunk: chunks[0] }))
  receive({ id, part: 1, total: 3, chunk: chunks[1] })
  assert.equal((await p).feed[0].text, 'Olá, ação!')
})

test('erro do celular e falta de resposta viram erro com offline', async () => {
  const f = fakeInterconnect()
  useModule(f.module)
  const p = request('SYNC')
  const { id } = frameOf(f.sent[0])
  receive({ id, error: 'Sem internet no celular', offline: true })
  await assert.rejects(p, (e) => e.offline && /internet/.test(e.message))

  const q = request('SYNC', {}, 20)
  await assert.rejects(q, (e) => e.offline)
})

test('falha no envio rejeita na hora', async () => {
  useModule({ instance: () => ({ send: (o) => o.fail({ code: 1006 }) }) })
  await assert.rejects(request('SYNC'), (e) => e.offline)
})
