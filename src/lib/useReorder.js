import { useRef, useState } from 'react'

export function useReorder(items, keyOf, onChange) {
  const [dragKey, setDragKey] = useState(null)
  const rows = useRef({})
  const latest = useRef(items)
  latest.current = items

  function move(from, to) {
    const list = latest.current
    if (to < 0 || to >= list.length || from === to) return
    const next = [...list]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    latest.current = next
    onChange(next)
  }

  const indexOf = (key) => latest.current.findIndex((x) => keyOf(x) === key)

  function onPointerDown(e, key) {
    e.preventDefault()
    setDragKey(key)
    const onMove = (ev) => {
      const list = latest.current
      const i = indexOf(key)
      const rect = (j) => list[j] && rows.current[keyOf(list[j])]?.getBoundingClientRect()
      const above = rect(i - 1)
      const below = rect(i + 1)
      if (above && ev.clientY < above.top + above.height / 2) move(i, i - 1)
      else if (below && ev.clientY > below.top + below.height / 2) move(i, i + 1)
    }
    const stop = () => {
      setDragKey(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
  }

  function onKeyDown(e, key) {
    const i = indexOf(key)
    if (e.key === 'ArrowUp') move(i, i - 1)
    else if (e.key === 'ArrowDown') move(i, i + 1)
    else return
    e.preventDefault()
  }

  return {
    dragKey,
    rowRef: (key) => (el) => (rows.current[key] = el),
    handleProps: (key) => ({ onPointerDown: (e) => onPointerDown(e, key), onKeyDown: (e) => onKeyDown(e, key) }),
  }
}
