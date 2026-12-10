import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { GripVertical } from 'lucide-react'
import { useAuth } from '../auth'
import { getGoals, saveGoalOrder } from '../lib/api'
import { readCache, writeCache } from '../lib/cache'
import { describeGoal, sortGoals } from '../lib/schedule'
import { undone } from '../lib/notice'
import BackButton from '../components/BackButton'
import Skeleton from '../components/Skeleton'

export default function Organize() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const cacheKey = `today-goals:${user.id}`
  const [list, setList] = useState(() => {
    const cached = readCache(cacheKey)
    return cached ? sortGoals(cached) : null
  })
  const [dragId, setDragId] = useState(null)
  const [error, setError] = useState('')
  const latest = useRef(list)
  const rows = useRef({})
  const touched = useRef(false)
  latest.current = list

  useEffect(() => {
    getGoals(user.id)
      .then((g) => !touched.current && setList(sortGoals(g)))
      .catch((e) => !latest.current && setError(e.message))
  }, [user.id])

  if (!list) return <Skeleton error={error} />

  function move(from, to) {
    const items = latest.current
    if (to < 0 || to >= items.length || from === to) return
    const next = [...items]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    touched.current = true
    latest.current = next
    setList(next)
  }

  function onDown(e, id) {
    e.preventDefault()
    setDragId(id)
    const onMove = (ev) => {
      const items = latest.current
      const i = items.findIndex((g) => g.id === id)
      const rect = (j) => rows.current[items[j]?.id]?.getBoundingClientRect()
      const above = rect(i - 1)
      const below = rect(i + 1)
      if (above && ev.clientY < above.top + above.height / 2) move(i, i - 1)
      else if (below && ev.clientY > below.top + below.height / 2) move(i, i + 1)
    }
    const stop = () => {
      setDragId(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
  }

  function onKey(e, id) {
    const i = latest.current.findIndex((g) => g.id === id)
    if (e.key === 'ArrowUp') move(i, i - 1)
    else if (e.key === 'ArrowDown') move(i, i + 1)
    else return
    e.preventDefault()
  }

  function done() {
    const before = readCache(cacheKey)
    const ids = list.map((g) => g.id)
    const pos = Object.fromEntries(ids.map((id, i) => [id, i]))
    if (before) writeCache(cacheKey, before.map((g) => (g.id in pos ? { ...g, position: pos[g.id] } : g)))
    navigate('/', { replace: true })
    if (!touched.current) return
    saveGoalOrder(ids).catch((e) => {
      if (before) writeCache(cacheKey, before)
      undone(e)
    })
  }

  return (
    <>
      <header className="page-head">
        <BackButton />
        <div className="grow">
          <h1>Organizar metas</h1>
          <p className="muted small">Arraste pelas alças para mudar a ordem.</p>
        </div>
        <button type="button" className="btn small primary" onClick={done}>
          Pronto
        </button>
      </header>
      <ol className="organize-list">
        {list.map((g, i) => (
          <li key={g.id} ref={(el) => (rows.current[g.id] = el)} className={`card organize-row${dragId === g.id ? ' lifted' : ''}`} style={{ borderLeftColor: g.color }}>
            <button
              type="button"
              className="drag-handle"
              aria-label={`Mover ${g.title}. Posição ${i + 1} de ${list.length}. Use as setas para cima e para baixo.`}
              onPointerDown={(e) => onDown(e, g.id)}
              onKeyDown={(e) => onKey(e, g.id)}
            >
              <GripVertical size={20} aria-hidden="true" />
            </button>
            <span className="organize-name">
              <b>{g.title}</b>
              <small className="muted">{describeGoal(g)}</small>
            </span>
          </li>
        ))}
      </ol>
      <p className="muted small">Metas que não são do dia continuam indo para o fim da lista nos dias em que não valem.</p>
    </>
  )
}
