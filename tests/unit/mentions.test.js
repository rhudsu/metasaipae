import { describe, expect, it } from 'vitest'
import { encodeMentions, insertMention, matchPeople, mentionIds, mentionQuery, plainText, splitMentions } from '../../src/lib/mentions'

const BETO = { id: 'beto', name: 'Beto Lima' }
const ANA = { id: 'ana', name: 'Ana' }
const ANDRE = { id: 'andre', name: 'André Souza' }

describe('marcar amigos com @', () => {
  it('acha o @ que está sendo digitado', () => {
    expect(mentionQuery('oi @be', 6)).toEqual({ start: 3, q: 'be' })
    expect(mentionQuery('@', 1)).toEqual({ start: 0, q: '' })
    expect(mentionQuery('email@site', 10)).toBe(null)
    expect(mentionQuery('oi @beto lima', 13)).toBe(null)
  })

  it('sugere por qualquer nome, sem ligar para acento', () => {
    expect(matchPeople([BETO, ANA, ANDRE], 'an').map((p) => p.id)).toEqual(['ana', 'andre'])
    expect(matchPeople([BETO, ANA, ANDRE], 'sou').map((p) => p.id)).toEqual(['andre'])
    expect(matchPeople([BETO, ANA, ANDRE], 'andre').map((p) => p.id)).toEqual(['andre'])
  })

  it('escolher a pessoa troca o que foi digitado pelo nome', () => {
    const q = mentionQuery('valeu @be!', 9)
    expect(insertMention('valeu @be!', q, 9, BETO)).toEqual({ text: 'valeu @Beto Lima !', caret: 17 })
  })

  it('ao enviar o nome vira marcação, e só o nome escolhido', () => {
    const text = encodeMentions('valeu @Beto Lima e @Ana! @Anapolis não', [BETO, ANA])
    expect(text).toBe('valeu @[Beto Lima](beto) e @[Ana](ana)! @Anapolis não')
    expect(mentionIds(text)).toEqual(['beto', 'ana'])
    expect(plainText(text)).toBe('valeu @Beto Lima e @Ana! @Anapolis não')
    expect(encodeMentions('oi @Beto', [BETO])).toBe('oi @Beto')
  })

  it('separa texto e marcações para mostrar como link', () => {
    expect(splitMentions('oi @[Ana](ana), tudo?')).toEqual([{ text: 'oi ' }, { name: 'Ana', id: 'ana' }, { text: ', tudo?' }])
    expect(splitMentions('sem ninguém')).toEqual([{ text: 'sem ninguém' }])
  })
})
