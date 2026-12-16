import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshStore, todayStr } from './fakes.mjs'
import { homeModel } from '../src/common/screen.js'
import { startTimer } from '../src/common/store.js'

const day = todayStr()
const goals = [
  { id: 'agua', title: 'Beber água', type: 'liquid', target: 2000, value: 1200, color: '#38bdf8' },
  { id: 'ler', title: 'Ler', type: 'time', target: 30, value: 10, color: '#a78bfa' },
  { id: 'acucar', title: 'Sem açúcar', type: 'avoid', track_slips: true, value: null, color: '#22c55e' },
  { id: 'treino', title: 'Foto do treino', type: 'daily', require_photo: true, value: 0, color: '#facc15' }
]

test('sem conta mostra Conectar', async () => {
  await freshStore()
  assert.equal(homeModel().mode, 'pair')
})

test('meta de quantidade: valor escolhido na pílula e valores para arrastar', async () => {
  await freshStore({ today: { paired: true, day, goals } })
  const m = homeModel({ id: 'agua' })
  assert.equal(m.mode, 'goal')
  assert.equal(m.header, '1 de 4 feitas')
  assert.equal(m.pill.label, '+300 ml')
  assert.deepEqual(m.pill.scrub, { labels: ['+200', '+300', '+500'], index: 1 })
  assert.equal(m.card.barPct, 60)
  assert.equal(m.dots.length, 5)
  assert.equal(m.next, 'Próxima: Ler')
})

test('cronômetro, furei e meta com foto', async () => {
  await freshStore({ today: { paired: true, day, goals } })
  startTimer('ler')
  const t = homeModel({ id: 'ler' })
  assert.equal(t.timer, 'running')
  assert.match(t.pill.label, /^00:0\d$/)
  assert.equal(t.op.holdOnly, true)
  const s = homeModel({ id: 'acucar', pending: 'acucar' })
  assert.equal(s.pill.label, 'Confirmar?')
  assert.equal(homeModel({ id: 'acucar' }).pill.label, 'Furei')
  assert.equal(homeModel({ id: 'treino' }).pill.label, 'Pelo celular')
})

test('cartão Amigos no fim e sem conexão na linha de status', async () => {
  await freshStore({ today: { paired: true, day, goals }, queue: [{ goal: 'agua', day, value: 1, add: true }] })
  const m = homeModel({ id: '__feed', offline: true })
  assert.equal(m.mode, 'feed')
  assert.equal(m.pill.label, 'Abrir')
  assert.equal(m.status.text, 'Sem conexão com o celular · 1 para enviar')
})
