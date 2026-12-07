import Skeleton from '../components/Skeleton'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { groupPreview, joinGroup } from '../lib/api'
import { fail } from '../lib/notice'

export default function Invite() {
  const { code } = useParams()
  const navigate = useNavigate()
  const [group, setGroup] = useState(undefined)
  const [error, setError] = useState('')

  useEffect(() => {
    groupPreview(code).then(setGroup).catch((e) => setError(e.message))
  }, [code])

  async function join() {
    try {
      const id = await joinGroup(code)
      navigate(`/grupo/${id}`, { replace: true })
    } catch (e) {
      fail(e, setError)
    }
  }

  if (error) return <div className="card error">{error}</div>
  if (group === undefined) return <Skeleton cards={1} />
  if (!group) return <div className="card empty">Convite inválido ou expirado.</div>

  return (
    <div className="card empty invite-card-page">
      <p className="muted">Convite para o grupo</p>
      <h2>{group.name}</h2>
      <p className="muted">
        {group.members} {group.members === 1 ? 'membro' : 'membros'}
      </p>
      <button className="btn primary big" onClick={join}>
        Entrar no grupo
      </button>
      <button className="btn ghost big" onClick={() => navigate('/', { replace: true })}>
        Agora não
      </button>
    </div>
  )
}
