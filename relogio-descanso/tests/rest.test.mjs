import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addTime, backAt, fmt, nearest, nudge, restore, start, stop, tick, view } from '../utils/rest.js'

test('formato m:ss', () => {
  assert.equal(fmt(90), '1:30')
  assert.equal(fmt(5), '0:05')
  assert.equal(fmt(-3), '0:00')
})

test('restaura valores ruins com o padrão', () => {
  assert.deepEqual(restore(null).base, 90)
  assert.equal(restore({ base: 9999 }).base, 600)
  assert.equal(restore({ add: 7 }).add, 0)
  assert.equal(restore({ mode: 'x' }).mode, 'idle')
})

test('lados mudam o padrão de 15 em 15, entre 0:15 e 10:00', () => {
  assert.equal(nudge(restore({ base: 90 }), 15).base, 105)
  assert.equal(nudge(restore({ base: 15 }), -15).base, 15)
  assert.equal(nearest(100), 5)
})

test('descanso corre, soma e termina uma vez só', () => {
  let s = start(restore({ base: 60 }), 0)
  assert.equal(view(s, 0).clock, '1:00')
  assert.equal(view(s, 30500).clock, '0:30')
  s = addTime(s, 30000)
  assert.equal(view(s, 30000).clock, '0:45')
  s = addTime({ ...s, add: 1 }, 30000)
  assert.equal(view(s, 30000).clock, '1:15')
  assert.equal(view(s, 103000).last, true)
  let r = tick(s, 104000)
  assert.equal(r.finished, false)
  r = tick(s, 105000)
  assert.equal(r.finished, true)
  assert.equal(r.s.set, 2)
  assert.equal(tick(r.s, 200000).finished, false)
  assert.equal(view(r.s, 129000).clock, '+0:24')
})

test('parar volta ao começo sem contar série', () => {
  const s = stop(start(restore({}), 0))
  assert.equal(s.mode, 'idle')
  assert.equal(s.set, 1)
})

test('hora da volta', () => {
  assert.equal(backAt(9, 58, 30, 90), '10:00')
  assert.equal(backAt(23, 59, 0, 120), '0:01')
})
