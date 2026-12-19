import { Play } from 'lucide-react'
import Img from './Img'
import { Video } from './PostMedia'
import { entryMedia } from './DayEntry'

export default function EntryThumb({ entry, className = '' }) {
  const media = entryMedia(entry)
  if (!media.length) return null
  const first = media[0]
  return (
    <span className={`entry-thumb ${className}`}>
      {first.kind === 'video' ? <Video src={first.url} muted playsInline preload="metadata" aria-hidden="true" /> : <Img src={first.url} alt="" />}
      {first.kind === 'video' && (
        <span className="entry-thumb-play" aria-hidden="true">
          <Play size={14} fill="currentColor" />
        </span>
      )}
      {media.length > 1 && <span className="entry-thumb-n">+{media.length - 1}</span>}
    </span>
  )
}
