import { useEffect, useMemo, useState } from 'react'
import { Camera, ImagePlus, Send, Target, X } from 'lucide-react'
import Avatar from './Avatar'
import Img from './Img'
import MentionField, { useMentions } from './MentionField'
import { encodeMentions, splitMentions } from '../lib/mentions'
import { challengeOf } from '../lib/rules'
import { keepMedia, updatePost } from '../lib/api'
import { MAX_MEDIA, VIDEO_MAX_MB, VIDEO_MAX_SECONDS, addFiles, clock, firstImage, mediaOf } from '../lib/media'
import CameraSheet, { cameraSupported } from './CameraSheet'
import { Video } from './PostMedia'
import { optimistic } from '../lib/notice'

export const POST_MAX = 300

export async function editPostIn(setList, list, userId, post, { body, media }) {
  const kept = await keepMedia(media)
  const next = list.map((p) => (p.id === post.id ? { ...p, text: body, image_url: firstImage(kept), media: kept.length ? kept : null, edited_at: new Date().toISOString() } : p))
  return optimistic(setList, list, next, () => updatePost({ id: post.id, userId, text: body, media: kept }))
}

export function draftFromPost(post) {
  const parts = splitMentions(post.text || '')
  return {
    text: parts.map((p) => (p.id ? `@${p.name}` : p.text)).join(''),
    picked: parts.filter((p) => p.id).map((p) => ({ id: p.id, name: p.name })),
    media: mediaOf(post),
  }
}

export default function PostComposer({ profile, goals = [], initial = {}, submitLabel = 'Postar', onSubmit, onChange }) {
  const [text, setText] = useState(initial.text || '')
  const mentions = useMentions(initial.picked)
  const [goalId, setGoalId] = useState(initial.goalId || '')
  const [media, setMedia] = useState(initial.media || [])
  const [mediaError, setMediaError] = useState('')
  const [pickingGoal, setPickingGoal] = useState(false)
  const [camera, setCamera] = useState(false)

  useEffect(() => onChange?.({ text, picked: mentions.picked, goalId, media }), [text, mentions.picked, goalId, media])

  const ended = (g) => challengeOf(g.group_goals)?.status === 'ended'
  const postable = useMemo(() => [...goals.filter((g) => !ended(g)), ...goals.filter(ended)], [goals])
  const chosen = postable.find((g) => g.id === goalId)
  const left = POST_MAX - text.length
  const empty = !text.trim() && !media.length
  const full = media.length >= MAX_MEDIA

  async function pickFiles(list) {
    const r = await addFiles(media, [...list])
    setMedia((now) => (now === media ? r.items : now))
    setMediaError(r.error)
  }

  const nativeCamera = (label) => (
    <label className={`${label ? 'btn' : 'icon-btn file-icon'}${full ? ' off' : ''}`} title="Tirar foto">
      {label ? 'Usar a câmera do celular' : <Camera size={22} aria-hidden="true" />}
      {!label && <span className="sr-only">Tirar foto com a câmera</span>}
      <input className="sr-only" type="file" accept="image/*" capture="environment" disabled={full} onChange={(e) => { setCamera(false); pickFiles(e.target.files); e.target.value = '' }} />
    </label>
  )

  function removeAt(i) {
    setMedia(media.filter((_, j) => j !== i))
    setMediaError('')
  }

  function submit(e) {
    e.preventDefault()
    if (empty) return
    onSubmit({
      body: encodeMentions(text.trim(), mentions.picked),
      goalId: chosen ? goalId : '',
      media,
      draft: { text, picked: mentions.picked, goalId, media },
    })
  }

  return (
    <form className="composer" onSubmit={submit}>
      <div className="composer-top">
        <Avatar profile={profile} size={40} />
        <div className="composer-main">
          <strong className="composer-name">{profile?.name}</strong>
          {chosen && (
            <button type="button" className="composer-goal" style={{ '--c': chosen.color }} aria-label={`Tirar a meta ${chosen.title} do post`} onClick={() => setGoalId('')}>
              <span className="gc-dot" aria-hidden="true" />
              <span className="composer-goal-name">{chosen.title}</span>
              <X size={14} aria-hidden="true" />
            </button>
          )}
          <MentionField
            as="textarea"
            aria-label="Texto do post"
            rows={6}
            maxLength={POST_MAX}
            placeholder="Como foi hoje? Use @ para marcar alguém"
            value={text}
            onChange={setText}
            mentions={mentions}
          />
        </div>
      </div>

      {media.length > 0 && (
        <div className="composer-media">
          {media.map((m, i) => (
            <div key={m.url} className="photo-preview composer-photo">
              {m.kind === 'video' ? <Video src={m.url} muted playsInline preload="metadata" aria-label={`Vídeo ${i + 1}`} /> : <Img src={m.url} alt={`Foto ${i + 1} do post`} />}
              {m.kind === 'video' && m.duration && <span className="media-time">{clock(m.duration)}</span>}
              <button type="button" className="icon-btn" aria-label={m.kind === 'video' ? `Remover vídeo ${i + 1}` : `Remover foto ${i + 1}`} onClick={() => removeAt(i)}>
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
      {mediaError && (
        <div className="composer-media-error small" role="alert">
          {mediaError}
        </div>
      )}

      {pickingGoal && postable.length > 0 && (
        <div className="goal-pick" role="group" aria-label="Ligar o post a uma meta">
          <span className="goal-pick-title muted small">Ligar a uma meta</span>
          {postable.map((g) => (
            <button
              type="button"
              key={g.id}
              className={`pick${goalId === g.id ? ' on' : ''}`}
              style={{ '--c': g.color }}
              aria-pressed={goalId === g.id}
              onClick={() => {
                setGoalId(goalId === g.id ? '' : g.id)
                setPickingGoal(false)
              }}
            >
              <span className="gc-dot" aria-hidden="true" />
              {g.title}
              {ended(g) && <span className="pick-note">encerrado</span>}
            </button>
          ))}
        </div>
      )}

      <div className="composer-bar">
        {cameraSupported() ? (
          <button type="button" className="icon-btn camera-open" title="Câmera" aria-label="Abrir a câmera" disabled={full} onClick={() => setCamera(true)}>
            <Camera size={22} aria-hidden="true" />
          </button>
        ) : (
          nativeCamera(false)
        )}
        <label className={`icon-btn file-icon${full ? ' off' : ''}`} title={`Fotos ou vídeos da galeria (até ${MAX_MEDIA}, vídeo até ${VIDEO_MAX_SECONDS} s e ${VIDEO_MAX_MB} MB)`}>
          <ImagePlus size={22} aria-hidden="true" />
          <span className="sr-only">{`Escolher fotos ou vídeos da galeria, até ${MAX_MEDIA} no total`}</span>
          <input className="sr-only" type="file" accept="image/*,video/*" multiple disabled={full} onChange={(e) => { pickFiles(e.target.files); e.target.value = '' }} />
        </label>
        {postable.length > 0 && (
          <button
            type="button"
            className={`icon-btn goal-toggle${pickingGoal || chosen ? ' on' : ''}`}
            style={chosen ? { '--c': chosen.color } : undefined}
            title="Ligar a uma meta"
            aria-label="Ligar a uma meta"
            aria-expanded={pickingGoal}
            onClick={() => setPickingGoal((v) => !v)}
          >
            <Target size={22} aria-hidden="true" />
          </button>
        )}
        <span className={`composer-count${left <= 20 ? ' low' : ''}`} aria-label={`${text.length} de ${POST_MAX} caracteres`}>
          {text.length}/{POST_MAX}
        </span>
        <button className="btn primary post-btn" disabled={empty}>
          <Send size={16} aria-hidden="true" /> {submitLabel}
        </button>
      </div>
      {camera && (
        <CameraSheet
          onClose={() => setCamera(false)}
          fallback={nativeCamera(true)}
          onConfirm={(shot) => {
            setCamera(false)
            pickFiles([shot])
          }}
        />
      )}
    </form>
  )
}
