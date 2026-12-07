import { useState } from 'react'
import { UserCheck, UserPlus, Users } from 'lucide-react'
import { follow, unfollow } from '../lib/api'
import { useConfirm } from './Confirm'

export default function FollowButton({ me, person, onChange, small }) {
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)
  const { iFollow, followsMe } = person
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
    setBusy(true)
    try {
      await (iFollow ? unfollow(me, person.id) : follow(me, person.id))
      onChange?.({ ...person, iFollow: !iFollow })
    } finally {
      setBusy(false)
    }
  }

  if (iFollow && followsMe)
    return (
      <button type="button" className={`${cls} friends`} disabled={busy} onClick={toggle} aria-label={`Amigos com ${person.name}. Toque para deixar de seguir`}>
        <Users size={16} aria-hidden="true" /> Amigos
      </button>
    )
  if (iFollow)
    return (
      <button type="button" className={cls} disabled={busy} onClick={toggle} aria-label={`Seguindo ${person.name}. Toque para deixar de seguir`}>
        <UserCheck size={16} aria-hidden="true" /> Seguindo
      </button>
    )
  return (
    <button type="button" className={`${cls} primary`} disabled={busy} onClick={toggle}>
      <UserPlus size={16} aria-hidden="true" /> {followsMe ? 'Seguir de volta' : 'Seguir'}
    </button>
  )
}
