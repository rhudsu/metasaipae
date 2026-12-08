import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { discardTimer, formatClock, runningTimers, startTimer, stopTimer, timerOf } from '../../src/lib/timers'
import { formatAmount, formatMinutes, quickAddsOf, dayRatio } from '../../src/lib/goalTypes'

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-08T10:00:00'))
})
afterEach(() => vi.useRealTimers())

const goal = { id: 'g', title: 'Estudar', color: '#fff', type: 'time', target: 30, unit: 'min' }

describe('cronômetro', () => {
  it('continua contando pelo horário de início, mesmo depois de fechar o app', () => {
    startTimer(goal, '2026-12-08')
    vi.setSystemTime(new Date('2026-12-08T10:25:40'))
    expect(timerOf('g').day).toBe('2026-12-08')
    expect(stopTimer('g')).toMatchObject({ day: '2026-12-08', minutes: 26 })
    expect(runningTimers()).toEqual({})
  })

  it('descartar não soma nada', () => {
    startTimer(goal, '2026-12-08')
    discardTimer('g')
    expect(stopTimer('g')).toBeNull()
  })

  it('mostra o relógio com horas só quando passa de 1 hora', () => {
    expect(formatClock(65_000)).toBe('1:05')
    expect(formatClock(3_725_000)).toBe('1:02:05')
  })
})

describe('meta por tempo', () => {
  it('formata minutos e não tem botões de somar na mão', () => {
    expect(formatMinutes(45)).toBe('45 min')
    expect(formatMinutes(90)).toBe('1h30')
    expect(formatMinutes(120)).toBe('2h')
    expect(formatAmount(goal, 75)).toBe('1h15')
    expect(quickAddsOf(goal)).toEqual([])
    expect(dayRatio(goal, 15)).toBe(0.5)
  })
})
