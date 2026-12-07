import { useState } from 'react'
import { UserCheck, UserPlus, Users } from 'lucide-react'
import { follow, unfollow } from '../lib/api'
import { useConfirm } from './Confirm'
import { undone } from '../lib/notice'

export default function FollowButton({ me, person, onChange, small }) {
  const confirm = useConfirm()
  const [shown, setShown] = useState(null)
  const cur = shown && shown.id === person.id ? shown : person
  const { iFollow, followsMe } = cur
  const cls = `btn${small ? ' small' : ''}`

  async function toggle() {
    if (iFollow) {
      const ok = await confirm({
        title: `Deixar de seguir ${person.name.split(' ')[0]}?`,
        message: followsMe ? 'Vocês deixam de ver as metas e os posts um do outro, a não ser que estejam no mesmo grupo.' : 'Você pode seguir de novo quando quiser.',
        confirmLabel: 'Deixar de seguir',
        danger: true,
      })
      if (!ok) return
    }
    const next = { ...cur, iFollow: !iFollow }
    setShown(next)
    onChange?.(next)
    try {
      await (iFollow ? unfollow(me, person.id) : follow(me, person.id))
    } catch (e) {
      setShown(cur)
      onChange?.(cur)
      undone(e)
    }
  }

  if (iFollow && followsMe)
    return (
      <button type="button" className={`${cls} friends`} onClick={toggle} aria-label={`Amigos com ${person.name}. Toque para deixar de seguir`}>
        <Users size={16} aria-hidden="true" /> Amigos
      </button>
    )
  if (iFollow)
    return (
      <button type="button" className={cls} onClick={toggle} aria-label={`Seguindo ${person.name}. Toque para deixar de seguir`}>
        <UserCheck size={16} aria-hidden="true" /> Seguindo
      </button>
    )
  return (
    <button type="button" className={`${cls} primary`} onClick={toggle}>
      <UserPlus size={16} aria-hidden="true" /> {followsMe ? 'Seguir de volta' : 'Seguir'}
    </button>
  )
}
