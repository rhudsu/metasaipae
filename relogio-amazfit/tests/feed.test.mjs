import { test } from 'node:test'
import assert from 'node:assert/strict'
import { REACTIONS, REMOVE, applyReact, choices, clip, dropSent, firstName, newCount, timeAgo, topReactions, withReacts } from '../utils/feed.js'

const now = Date.parse('2026-12-15T12:00:00Z')

test('há quanto tempo o post saiu', () => {
  assert.equal(timeAgo('2026-12-15T11:59:40Z', now), 'agora')
  assert.equal(timeAgo('2026-12-15T11:35:00Z', now), '25 min')
  assert.equal(timeAgo('2026-12-15T09:00:00Z', now), '3 h')
  assert.equal(timeAgo('2026-12-13T11:00:00Z', now), '2 d')
  assert.equal(timeAgo('lixo', now), '')
})

test('nome curto e texto cortado para caber no cartão', () => {
  assert.equal(firstName('Ana Paula Souza'), 'Ana')
  assert.equal(firstName(''), 'Amigo')
  assert.equal(clip('curto', 2), 'curto')
  const long = clip('a'.repeat(200), 2)
  assert.equal(long.length, 56)
  assert.ok(long.endsWith('…'))
})

test('conta só os posts que a pessoa ainda não viu', () => {
  const posts = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  assert.equal(newCount(posts, ['a']), 2)
  assert.equal(newCount(null, []), 0)
})

test('uma reação por post: trocar, tirar e contar', () => {
  const p = { id: 'p', reactions: { fogo: 2, amei: 1 }, mine: ['fogo'] }
  const troca = applyReact(p, 'amei')
  assert.deepEqual(troca.reactions, { fogo: 1, amei: 2 })
  assert.deepEqual(troca.mine, ['amei'])
  const tira = applyReact(troca, null)
  assert.deepEqual(tira.reactions, { fogo: 1, amei: 1 })
  assert.deepEqual(tira.mine, [])
  const so = applyReact({ id: 'q', reactions: { risos: 1 }, mine: ['risos'] }, null)
  assert.deepEqual(so.reactions, {})
})

test('Tirar só aparece depois de reagir', () => {
  assert.deepEqual(choices({ mine: [] }), REACTIONS)
  assert.deepEqual(choices({ mine: ['fogo'] }), [...REACTIONS, REMOVE])
})

test('reações mais usadas primeiro', () => {
  assert.deepEqual(topReactions({ reactions: { amei: 1, fogo: 3, forca: 3, x: 9 } }), [['fogo', 3], ['forca', 3], ['amei', 1]])
})

test('reações ainda não enviadas aparecem na hora e saem da fila pelo conteúdo', () => {
  const posts = [{ id: 'a', reactions: {}, mine: [] }, { id: 'b', reactions: { fogo: 1 }, mine: [] }]
  const shown = withReacts(posts, [{ post: 'b', key: 'fogo' }])
  assert.deepEqual(shown[1].reactions, { fogo: 2 })
  assert.equal(withReacts(null, []), null)
  const queue = [{ post: 'a', key: 'amei' }, { post: 'b', key: 'fogo' }]
  assert.deepEqual(dropSent(queue, [{ post: 'b', key: 'fogo' }]), [{ post: 'a', key: 'amei' }])
  assert.deepEqual(dropSent([{ post: 'a', key: 'risos' }], [{ post: 'a', key: 'amei' }]), [{ post: 'a', key: 'risos' }])
})
