export default function Skeleton({ cards = 3, error }) {
  if (error) return <div className="error" role="alert">{error}</div>
  return (
    <div aria-busy="true" aria-label="Carregando">
      <div className="skel skel-title" />
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className="skel skel-card" />
      ))}
    </div>
  )
}
