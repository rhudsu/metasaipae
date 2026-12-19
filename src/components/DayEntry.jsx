import { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, Send, X } from 'lucide-react'
import { createPost, keepMedia } from '../lib/api'
import { shortDate } from '../lib/dates'
import { formatAmount, typeOf } from '../lib/goalTypes'
import { isSlipMode } from '../lib/avoid'
import { fail } from '../lib/notice'
import { usePrefs } from '../lib/prefs'
import { MAX_MEDIA, VIDEO_MAX_MB, VIDEO_MAX_SECONDS, addFiles, clock, firstImage } from '../lib/media'
import { useAuth } from '../auth'
import Avatar from './Avatar'
import BottomSheet from './BottomSheet'
import CameraSheet, { cameraSupported } from './CameraSheet'
import Img from './Img'
import { Video } from './PostMedia'

export const NOTE_MAX = 300

export const entryMedia = (entry) => (entry?.media?.length ? entry.media : entry?.photo_url ? [{ kind: 'image', url: entry.photo_url }] : [])

export default function DayEntry({ goal, day, entry, pendingValue, userId, onSave, onCancel }) {
  const type = typeOf(goal)
  const { profile } = useAuth()
  const camRef = useRef()
  const [note, setNote] = useState(entry?.note || '')
  const [media, setMedia] = useState(() => entryMedia(entry))
  const [mediaError, setMediaError] = useState('')
  const [camera, setCamera] = useState(false)
  const prefs = usePrefs()
  const [share, setShare] = useState(prefs.share_checkins)
  const slip = isSlipMode(goal)
  const [done, setDone] = useState(pendingValue != null ? pendingValue > 0 : (entry?.value ?? (slip ? 1 : 0)) > 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => () => media.forEach((m) => m.file && URL.revokeObjectURL(m.url)), [])

  const value = pendingValue != null ? pendingValue : type.input === 'toggle' ? (done ? 1 : slip ? -1 : 0) : entry?.value || 0
  const hasPhoto = media.some((m) => m.kind === 'image')
  const needsPhoto = goal.require_photo && value > 0 && !hasPhoto
  const canShare = value > 0 && !goal.is_hidden
  const posting = canShare && share
  const full = media.length >= MAX_MEDIA

  async function pickFiles(list) {
    const r = await addFiles(media, [...list])
    setMedia(r.items)
    setMediaError(r.error)
  }

  function removeAt(i) {
    setMedia(media.filter((_, j) => j !== i))
    setMediaError('')
  }

  async function save() {
    if (needsPhoto) return setError('Esta meta exige uma foto. Tire ou escolha uma para contar o dia.')
    setBusy(true)
    setError('')
    try {
      const kept = await keepMedia(media)
      const text = note.trim()
      const before = entryMedia(entry)
      const mediaChanged = kept.length !== before.length || kept.some((m, i) => m.url !== before[i]?.url)
      await onSave(value, text || null, firstImage(kept), kept.length ? kept : null)
      const changed = mediaChanged || text !== (entry?.note || '') || !((entry?.value || 0) > 0) || entry?.auto
      if (posting && changed) {
        const shared = prefs.share_photo ? kept : kept.filter((m) => m.kind === 'video')
        await createPost({ userId, goalId: goal.id, text: text || `${goal.title} ✔`, media: shared })
      }
    } catch (e) {
      fail(e, setError)
      setBusy(false)
    }
  }

  const nativeCamera = (
    <input ref={camRef} className="sr-only" type="file" accept="image/*" capture="environment" tabIndex={-1} aria-hidden="true" onChange={(e) => { setCamera(false); pickFiles(e.target.files); e.target.value = '' }} />
  )

  return (
    <BottomSheet open onClose={onCancel} title="Anotar">
      <div className="entry-sheet">
        {type.input === 'toggle' && pendingValue == null && (
          <div className="seg entry-seg" role="group" aria-label={type.seg ? 'Como foi esse dia?' : 'Fez nesse dia?'} style={{ '--c': goal.color }}>
            <button type="button" className={done ? 'on' : ''} aria-pressed={done} onClick={() => setDone(true)}>
              {type.seg?.[0] || 'Fiz'}
            </button>
            <button type="button" className={!done ? 'on off' : ''} aria-pressed={!done} onClick={() => setDone(false)}>
              {type.seg?.[1] || 'Não fiz'}
            </button>
          </div>
        )}

        <div className="composer-top">
          <Avatar profile={profile} size={40} />
          <div className="composer-main">
            <strong className="composer-name">{profile?.name}</strong>
            <div className="composer-goal entry-goal" style={{ '--c': goal.color }}>
              <span className="gc-dot" aria-hidden="true" />
              <span className="entry-goal-name">{goal.title}</span>
              <span className="entry-goal-day">
                {shortDate(day)}
                {type.input === 'amount' && <> · {formatAmount(goal, value)}</>}
              </span>
            </div>
            <label className="sr-only" htmlFor={`note-${goal.id}`}>Anotação</label>
            <textarea
              id={`note-${goal.id}`}
              className="entry-text"
              rows={3}
              maxLength={NOTE_MAX}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={value > 0 ? 'Como foi?' : 'O que aconteceu?'}
            />
          </div>
        </div>

        {media.length > 0 && (
          <div className="composer-media">
            {media.map((m, i) => (
              <div key={m.url} className="photo-preview composer-photo">
                {m.kind === 'video' ? <Video src={m.url} muted playsInline preload="metadata" aria-label={`Vídeo ${i + 1}`} /> : <Img src={m.url} alt={`Foto ${i + 1} da anotação`} />}
                {m.kind === 'video' && m.duration && <span className="media-time">{clock(m.duration)}</span>}
                <button type="button" className="icon-btn" aria-label={m.kind === 'video' ? `Remover vídeo ${i + 1}` : `Remover foto ${i + 1}`} onClick={() => removeAt(i)}>
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
        {mediaError && <div className="composer-media-error small" role="alert">{mediaError}</div>}
        {needsPhoto && <div className="entry-need muted small">Foto obrigatória para contar o dia.</div>}

        <div className="composer-bar">
          <button type="button" className={`icon-btn camera-open${needsPhoto ? ' need' : ''}`} title="Câmera" aria-label="Abrir a câmera" disabled={full} onClick={() => (cameraSupported() ? setCamera(true) : camRef.current?.click())}>
            <Camera size={22} aria-hidden="true" />
          </button>
          <label className={`icon-btn file-icon${full ? ' off' : ''}`} title={`Fotos ou vídeos da galeria (até ${MAX_MEDIA}, vídeo até ${VIDEO_MAX_SECONDS} s e ${VIDEO_MAX_MB} MB)`}>
            <ImagePlus size={22} aria-hidden="true" />
            <span className="sr-only">{`Escolher fotos ou vídeos da galeria, até ${MAX_MEDIA} no total`}</span>
            <input className="sr-only" type="file" accept="image/*,video/*" multiple disabled={full} onChange={(e) => { pickFiles(e.target.files); e.target.value = '' }} />
          </label>
          {nativeCamera}
          <span className={`composer-count${NOTE_MAX - note.length <= 20 ? ' low' : ''}`} aria-label={`${note.length} de ${NOTE_MAX} caracteres`}>
            {note.length}/{NOTE_MAX}
          </span>
        </div>

        {canShare && (
          <button type="button" role="switch" aria-checked={posting} className={`share-box${posting ? ' on' : ''}`} onClick={() => setShare(!share)}>
            <span className="share-text">
              <strong>Postar no feed</strong>
              <span className="small">{posting ? `Vai para o feed ligado à meta ${goal.title}` : 'Fica só na sua meta'}</span>
            </span>
            <span className="share-track" aria-hidden="true">
              <span className="share-knob" />
            </span>
          </button>
        )}

        {error && <div className="error">{error}</div>}
        <button type="button" className="btn primary big entry-save" disabled={busy} onClick={save}>
          {busy ? 'Salvando…' : posting ? <><Send size={18} aria-hidden="true" /> Salvar e postar</> : 'Salvar anotação'}
        </button>
      </div>

      {camera && (
        <CameraSheet
          onClose={() => setCamera(false)}
          onConfirm={(shot) => {
            setCamera(false)
            pickFiles([shot])
          }}
          fallback={
            <button type="button" className="btn" onClick={() => camRef.current?.click()}>
              Usar a câmera do celular
            </button>
          }
        />
      )}
    </BottomSheet>
  )
}
