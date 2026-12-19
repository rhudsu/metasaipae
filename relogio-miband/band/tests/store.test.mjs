import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshStore, todayStr } from './fakes.mjs'
import { flush, load } from '../src/common/kv.js'
import { getQueue, mark, react, feedList, startTimer, timerOf, pauseTimer, stopTimer, setPick, getPick, sync, view, paired } from '../src/common/store.js'

const day = todayStr()
const goals = [{ id: 'agua', title: 'Beber água', type: 'liquid', target: 2000, value: 500 }]

test('o que foi marcado aparece na hora e fica gravado', async () => {
  const s = await freshStore({ today: { paired: true, day, goals } })
  mark('agua', 300, true)
  assert.equal(view().goals[0].value, 800)
  await flush()
  assert.equal(JSON.parse(s.data.queue).length, 1)
  await load()
  assert.equal(getQueue().length, 1)
})

test('dia novo zera os valores até sincronizar', async () => {
  await freshStore({ today: { paired: true, day: '2000-01-01', goals } })
  assert.equal(view().goals[0].value, null)
  assert.equal(view().stale, true)
})

test('sync manda fila e reações, tira o que foi enviado e guarda o dia', async () => {
  await freshStore({ today: { paired: true, day, goals } })
  mark('agua', 300, true)
  mark('agua', 200, true)
  react('p1', 'fogo')
  let sent
  const res = await sync((method, params) => {
    sent = { method, params }
    return Promise.resolve({ done: 1, reacted: 1, today: { day, goals: [{ ...goals[0], value: 800 }] }, feed: [{ id: 'p1', reactions: { fogo: 1 }, mine: ['fogo'] }], prefs: { vibrate: false } })
  })
  assert.equal(sent.method, 'SYNC')
  assert.equal(sent.params.ops.length, 2)
  assert.equal(sent.params.reacts.length, 1)
  assert.equal(getQueue().length, 1)
  assert.equal(view().goals[0].value, 1000)
  assert.equal(feedList()[0].reactions.fogo, 1)
  assert.equal(res.done, 1)
})

test('conta desconectada limpa tudo', async () => {
  await freshStore({ today: { paired: true, day, goals } })
  mark('agua', 1, true)
  await sync(() => Promise.resolve({ paired: false, done: 1 }))
  assert.equal(paired(), false)
  assert.equal(getQueue().length, 0)
})

test('cronômetro e valor escolhido ficam guardados por meta', async () => {
  await freshStore()
  startTimer('ler')
  assert.ok(timerOf('ler').start)
  pauseTimer('ler')
  assert.equal(timerOf('ler').start, null)
  stopTimer('ler')
  assert.equal(timerOf('ler'), null)
  assert.equal(getPick('agua'), null)
  setPick('agua', 2)
  assert.equal(getPick('agua'), 2)
})
