import { useLayoutEffect, useRef, useState } from 'react'
import { useAuth } from '../auth'
import { getTaggable } from '../lib/api'
import { insertMention, matchPeople, mentionQuery } from '../lib/mentions'
import Avatar from './Avatar'

export function useMentions(initial = []) {
  const [picked, setPicked] = useState(initial)
  return { picked, add: (p) => setPicked((l) => [...l.filter((x) => x.id !== p.id), p]), reset: () => setPicked([]) }
}

export default function MentionField({ as = 'input', value, onChange, mentions, ...rest }) {
  const { user } = useAuth()
  const ref = useRef(null)
  const [people, setPeople] = useState(null)
  const [query, setQuery] = useState(null)
  const caretAfter = useRef(null)
  const Tag = as

  useLayoutEffect(() => {
    const el = ref.current
    if (caretAfter.current == null || !el) return
    el.focus()
    el.setSelectionRange(caretAfter.current, caretAfter.current)
    caretAfter.current = null
  }, [value])

  function check(text, caret) {
    const q = mentionQuery(text, caret)
    setQuery(q)
    if (q && !people) getTaggable(user.id).then(setPeople).catch(() => setPeople([]))
  }

  function pick(person) {
    const el = ref.current
    const next = insertMention(value, query, el.selectionStart ?? value.length, person)
    caretAfter.current = next.caret
    onChange(next.text)
    mentions.add(person)
    setQuery(null)
  }

  const list = query && people ? matchPeople(people, query.q) : []

  return (
    <div className="mention-field">
      <Tag
        {...rest}
        ref={ref}
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          check(e.target.value, e.target.selectionStart)
        }}
        onKeyUp={(e) => check(e.target.value, e.target.selectionStart)}
        onBlur={() => setTimeout(() => setQuery(null), 150)}
      />
      {list.length > 0 && (
        <ul className="mention-list" role="listbox" aria-label="Marcar alguém">
          {list.map((p) => (
            <li key={p.id} role="option" aria-selected="false">
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)}>
                <Avatar profile={p} size={28} />
                <span>{p.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
