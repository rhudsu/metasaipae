import { test } from 'node:test'
import assert from 'node:assert/strict'
import { amountPick, applyOp, formatClock, timerMode, timerMs, dayKey, formatCode, formatMinutes, formatNumber, goalOptions, isDone, kindOf, mainAction, quickAdds, ratio, scheduledToday, statusText, step, todayList, valueText, weekdayOf } from '../utils/goals.js'

const time = (y, m, d, wd) => ({ getFullYear: () => y, getMonth: () => m, getDate: () => d, getDay: () => wd })

test('data local no formato do banco e dia da semana 0 = domingo', () => {
  assert.equal(dayKey(time(2026, 1, 5, 1)), '2026-01-05')
  assert.equal(weekdayOf(time(2026, 12, 13, 7)), 0)
  assert.equal(weekdayOf(time(2026, 12, 14, 1)), 1)
})

test('tipo de controle de cada meta', () => {
  assert.equal(kindOf({ type: 'daily' }), 'toggle')
  assert.equal(kindOf({ type: 'weekly' }), 'toggle')
  assert.equal(kindOf({ type: 'avoid' }), 'toggle')
  assert.equal(kindOf({ type: 'avoid', track_slips: true }), 'slip')
  assert.equal(kindOf({ type: 'liquid' }), 'amount')
  assert.equal(kindOf({ type: 'count' }), 'amount')
  assert.equal(kindOf({ type: 'time' }), 'time')
})

test('feito: sim/não, quantidade e "só marca se furar"', () => {
  assert.equal(isDone({ type: 'daily', value: 1 }), true)
  assert.equal(isDone({ type: 'daily', value: null }), false)
  assert.equal(isDone({ type: 'count', target: 10, value: 9 }), false)
  assert.equal(isDone({ type: 'count', target: 10, value: 10 }), true)
  assert.equal(isDone({ type: 'avoid', track_slips: true, value: null }), true)
  assert.equal(isDone({ type: 'avoid', track_slips: true, value: -1 }), false)
  assert.equal(ratio({ type: 'liquid', target: 2000, value: 500 }), 0.25)
  assert.equal(ratio({ type: 'liquid', target: 2000, value: 5000 }), 1)
})

test('botões de somar seguem a unidade', () => {
  assert.deepEqual(quickAdds({ type: 'liquid', unit: 'ml' }), [200, 300, 500])
  assert.deepEqual(quickAdds({ type: 'count', unit: 'km' }), [1, 2, 5])
  assert.deepEqual(quickAdds({ type: 'count', unit: 'flexões' }), [1, 5, 10])
  assert.deepEqual(quickAdds({ type: 'time' }), [5, 15, 30])
  assert.deepEqual(quickAdds({ type: 'daily' }), [])
})

test('dias da semana: meta só de sábado e domingo', () => {
  const g = { type: 'daily', weekdays: [0, 6] }
  assert.equal(scheduledToday(g, 6), true)
  assert.equal(scheduledToday(g, 3), false)
  assert.equal(scheduledToday({ type: 'avoid', weekdays: [1] }, 3), true)
  const { on, off } = todayList([g, { type: 'daily' }], 3)
  assert.equal(on.length, 1)
  assert.equal(off.length, 1)
})

test('aplicar marcação local', () => {
  assert.equal(applyOp({ value: 300 }, { value: 200, add: true }).value, 500)
  assert.equal(applyOp({ value: null }, { value: 200, add: true }).value, 200)
  assert.equal(applyOp({ value: 1 }, { value: -1, add: false }).value, -1)
  assert.equal(applyOp({ value: 1 }, { value: 0, add: false }).value, 0)
})

test('textos', () => {
  assert.equal(formatNumber(2500), '2.500')
  assert.equal(formatNumber(1.5), '1,5')
  assert.equal(formatMinutes(90), '1h30')
  assert.equal(formatCode('482913'), '482 913')
  assert.equal(statusText({ type: 'weekly', target: 4, week_done: 2, value: 1 }), '2/4 na semana · feito hoje')
  assert.equal(statusText({ type: 'liquid', target: 2000, unit: 'ml', value: 1200 }), '1.200 de 2.000 ml')
  assert.equal(statusText({ type: 'time', target: 30, value: 45 }), '45 min de 30 min')
})

test('carrossel dá a volta nas pontas', () => {
  assert.equal(step(0, 5, -1), 4)
  assert.equal(step(4, 5, 1), 0)
  assert.equal(step(2, 5, 1), 3)
  assert.equal(step(0, 0, 1), 0)
})

test('ação principal conforme o tipo', () => {
  assert.deepEqual(mainAction({ type: 'daily', value: null }), { type: 'set', value: 1, label: 'Marcar' })
  assert.deepEqual(mainAction({ type: 'daily', value: 1 }), { type: 'set', value: 0, label: 'Desmarcar' })
  assert.equal(mainAction({ type: 'avoid', track_slips: false }).label, 'Fiquei limpo')
  const slip = mainAction({ type: 'avoid', track_slips: true, value: null })
  assert.equal(slip.value, -1)
  assert.ok(slip.confirm)
  assert.equal(mainAction({ type: 'avoid', track_slips: true, value: -1 }).label, 'Desfazer')
  assert.deepEqual(mainAction({ type: 'liquid', unit: 'ml', target: 2000, value: 0 }), { type: 'add', value: 300, label: '+300' })
  assert.equal(mainAction({ type: 'time', target: 30 }).label, 'Iniciar')
  assert.equal(mainAction({ type: 'time', target: 30 }, true).label, 'Pausar')
  const running = mainAction({ type: 'time', target: 30 }, 'running')
  assert.ok(running.holdOnly)
  assert.equal(running.stop.type, 'timer')
  assert.ok(running.clock)
  const paused = mainAction({ type: 'time', target: 30 }, 'paused')
  assert.equal(paused.type, 'resume')
  assert.equal(paused.hold.type, 'timer')
  assert.deepEqual(mainAction({ type: 'liquid', unit: 'ml', target: 2000, value: 0 }, null, 2), { type: 'add', value: 500, label: '+500' })
  assert.equal(mainAction({ type: 'daily', require_photo: true, value: null }).type, 'photo')
})

test('opções do toque longo', () => {
  const water = goalOptions({ type: 'liquid', unit: 'ml', target: 2000, value: 600 }).map((o) => o.label)
  assert.deepEqual(water, ['+200 ml', '+300 ml', '+500 ml', 'Zerar o dia', 'Atualizar', 'Voltar'])
  const empty = goalOptions({ type: 'liquid', unit: 'ml', target: 2000, value: 0 }).map((o) => o.label)
  assert.ok(!empty.includes('Zerar o dia'))
  const time = goalOptions({ type: 'time', target: 30, value: 10 }, true).map((o) => o.label)
  assert.deepEqual(time, ['+5 min', '+15 min', '+30 min', 'Parar cronômetro', 'Zerar o dia', 'Atualizar', 'Voltar'])
  assert.ok(goalOptions({ type: 'liquid', value: 600, target: 2000 }).find((o) => o.label === 'Zerar o dia').confirm)
  assert.deepEqual(goalOptions({ type: 'daily', require_photo: true }).map((o) => o.label), ['Atualizar', 'Voltar'])
  assert.equal(goalOptions({ type: 'avoid', track_slips: true, value: -1 })[0].label, 'Desfazer: fiquei limpo')
})

test('valor grande do cartão', () => {
  assert.equal(valueText({ type: 'liquid', unit: 'ml', target: 2000, value: 1200 }), '1.200 / 2.000 ml')
  assert.equal(valueText({ type: 'time', target: 30, value: 10 }, 5 * 60000), '15 min / 30 min')
  assert.equal(valueText({ type: 'daily', value: 1 }), 'Feito hoje')
})

test('cronômetro com pausa', () => {
  assert.equal(timerMs(null), 0)
  assert.equal(timerMs({ start: 1000, acc: 0 }, 61000), 60000)
  assert.equal(timerMs({ start: null, acc: 90000 }, 999999), 90000)
  assert.equal(timerMs({ start: 1000, acc: 30000 }, 11000), 40000)
  assert.equal(timerMode(null), null)
  assert.equal(timerMode({ start: 5, acc: 0 }), 'running')
  assert.equal(timerMode({ start: null, acc: 5 }), 'paused')
  assert.equal(formatClock(0), '00:00')
  assert.equal(formatClock(754000), '12:34')
  assert.equal(formatClock(3725000), '1:02:05')
})

test('quantidade: valor do meio e os dois dos lados', () => {
  const g = { type: 'liquid', unit: 'ml' }
  assert.deepEqual(amountPick(g, null), { i: 1, value: 300, left: 0, right: 2, adds: [200, 300, 500] })
  assert.equal(amountPick(g, 0).value, 200)
  assert.equal(amountPick(g, 0).left, 2)
  assert.equal(amountPick(g, 9).value, 300)
})
