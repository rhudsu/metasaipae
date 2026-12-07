import { useState } from 'react'
import Img from './Img'

export default function Avatar({ profile, size = 36 }) {
  const name = profile?.name || '?'
  const [broken, setBroken] = useState(null)
  return profile?.avatar_url && broken !== profile.avatar_url ? (
    <Img className="avatar" src={profile.avatar_url} alt={name} width={size} height={size} referrerPolicy="no-referrer" onFail={() => setBroken(profile.avatar_url)} />
  ) : (
    <div className="avatar" style={{ width: size, height: size, fontSize: size * 0.45 }}>
      {name[0].toUpperCase()}
    </div>
  )
}
