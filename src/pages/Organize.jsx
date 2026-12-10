import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { GripVertical } from 'lucide-react'
import { useAuth } from '../auth'
import { getGoals, saveGoalOrder } from '../lib/api'
import { readCache, writeCache } from '../lib/cache'
import { describeGoal, sortGoals } from '../lib/schedule'
import { undone } from '../lib/notice'
import { useReorder } from '../lib/useReorder'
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
  const [error, setError] = useState('')
  const latest = useRef(list)
  const touched = useRef(false)
  latest.current = list

  useEffect(() => {
    getGoals(user.id)
      .then((g) => !touched.current && setList(sortGoals(g)))
      .catch((e) => !latest.current && setError(e.message))
  }, [user.id])

  const { dragKey, rowRef, handleProps } = useReorder(list || [], (g) => g.id, (next) => {
    touched.current = true
    setList(next)
  })

  if (!list) return <Skeleton error={error} />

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
          <li key={g.id} ref={rowRef(g.id)} className={`card organize-row${dragKey === g.id ? ' lifted' : ''}`} style={{ borderLeftColor: g.color }}>
            <button
              type="button"
              className="drag-handle"
              aria-label={`Mover ${g.title}. Posição ${i + 1} de ${list.length}. Use as setas para cima e para baixo.`}
              {...handleProps(g.id)}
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
