export default function Avatar({ profile, size = 36 }) {
  const name = profile?.name || '?'
  return profile?.avatar_url ? (
    <img className="avatar" src={profile.avatar_url} alt={name} width={size} height={size} referrerPolicy="no-referrer" />
  ) : (
    <div className="avatar" style={{ width: size, height: size, fontSize: size * 0.45 }}>
      {name[0].toUpperCase()}
    </div>
  )
}
