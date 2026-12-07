const TOKEN = /@\[([^\]\n]{1,60})\]\(([\w-]{1,40})\)/g

export function mentionIds(text) {
  return [...new Set([...(text || '').matchAll(TOKEN)].map((m) => m[2]))]
}

export function plainText(text) {
  return (text || '').replace(TOKEN, '@$1')
}

export function splitMentions(text) {
  const out = []
  let last = 0
  for (const m of (text || '').matchAll(TOKEN)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) })
    out.push({ name: m[1], id: m[2] })
    last = m.index + m[0].length
  }
  if (last < (text || '').length) out.push({ text: text.slice(last) })
  return out
}

export function mentionQuery(text, caret) {
  const m = text.slice(0, caret).match(/(^|\s)@([^\s@[\]()]{0,30})$/)
  return m ? { start: caret - m[2].length - 1, q: m[2] } : null
}

const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function matchPeople(people, q, limit = 5) {
  const t = fold(q)
  return people
    .filter((p) => fold(p.name).split(/\s+/).some((w) => w.startsWith(t)) || fold(p.name).startsWith(t))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, limit)
}

export function insertMention(text, query, caret, person) {
  const label = `@${person.name} `
  const next = text.slice(0, query.start) + label + text.slice(caret)
  return { text: next, caret: query.start + label.length }
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function encodeMentions(text, picked) {
  const names = [...new Map(picked.map((p) => [p.name, p])).values()].sort((a, b) => b.name.length - a.name.length)
  let out = text
  for (const p of names) {
    const clean = p.name.replace(/[[\]()\n]/g, '').slice(0, 60)
    out = out.replace(new RegExp(`(^|[^\\w\\]])@${escape(p.name)}(?![\\w\\u00C0-\\u024F])`, 'g'), `$1@[${clean}](${p.id})`)
  }
  return out
}
