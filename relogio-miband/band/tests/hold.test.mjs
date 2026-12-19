import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHold } from '../src/common/hold.js'

test('toque e segurar', () => {
  const h = createHold({ holdMs: 900 })
  h.down(100, 0)
  assert.deepEqual(h.up(200), { type: 'tap' })
  h.down(100, 0)
  assert.equal(h.tick(450).fill, 0.5)
  assert.deepEqual(h.up(950), { type: 'hold' })
})

test('arrastar para o lado ou deslizar para cima cancela o toque', () => {
  const h = createHold({ holdMs: 900 })
  h.down(100, 0)
  h.move(130)
  assert.deepEqual(h.up(100), { type: 'cancel' })
  h.down(100, 0, 400)
  h.move(102, 330)
  assert.deepEqual(h.up(100), { type: 'cancel' })
})

test('quantidade: segurar mostra os valores, arrastar troca, soltar escolhe', () => {
  const h = createHold({ holdMs: 900, scrub: { count: 3, index: 1 } })
  h.down(100, 0)
  assert.equal(h.tick(300).scrubbing, false)
  assert.equal(h.tick(450).scrubbing, true)
  h.move(135)
  assert.equal(h.index, 2)
  h.move(300)
  assert.equal(h.index, 2)
  h.move(40)
  assert.equal(h.index, 0)
  assert.deepEqual(h.up(1500), { type: 'pick', index: 0 })
  h.down(100, 0)
  assert.deepEqual(h.up(200), { type: 'tap' })
})

test('cronômetro rodando: toque não pausa, segurar pausa, segurar o dobro para', () => {
  const cfg = { holdMs: 900, holdOnly: true, twoStage: true }
  let h = createHold(cfg)
  h.down(0, 0)
  assert.deepEqual(h.up(300), { type: 'short' })
  h.down(0, 0)
  assert.equal(h.tick(1000).label, 'Solte: pausa')
  assert.deepEqual(h.up(1000), { type: 'hold' })
  h = createHold(cfg)
  h.down(0, 0)
  const s = h.tick(2000)
  assert.equal(s.red, true)
  assert.equal(s.label, 'Solte: parar e salvar')
  assert.deepEqual(h.up(2000), { type: 'hold2' })
})
