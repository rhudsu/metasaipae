import { useEffect, useMemo, useState } from 'react'
import { Camera, ImagePlus, Send, Target, X } from 'lucide-react'
import Avatar from './Avatar'
import Img from './Img'
import MentionField, { useMentions } from './MentionField'
import { encodeMentions, splitMentions } from '../lib/mentions'
import { challengeOf } from '../lib/rules'
import { keepPhoto, updatePost } from '../lib/api'
import { optimistic } from '../lib/notice'

export const POST_MAX = 1000

export async function editPostIn(setList, list, userId, post, { body, file, image }) {
  const image_url = file ? await keepPhoto(file) : image
  const next = list.map((p) => (p.id === post.id ? { ...p, text: body, image_url, edited_at: new Date().toISOString() } : p))
  return optimistic(setList, list, next, () => updatePost({ id: post.id, userId, text: body, imageUrl: image_url }))
}

export function draftFromPost(post) {
  const parts = splitMentions(post.text || '')
  return {
    text: parts.map((p) => (p.id ? `@${p.name}` : p.text)).join(''),
    picked: parts.filter((p) => p.id).map((p) => ({ id: p.id, name: p.name })),
    image: post.image_url || null,
  }
}

export default function PostComposer({ profile, goals = [], initial = {}, submitLabel = 'Postar', onSubmit, onChange }) {
  const [text, setText] = useState(initial.text || '')
  const mentions = useMentions(initial.picked)
  const [goalId, setGoalId] = useState(initial.goalId || '')
  const [file, setFile] = useState(initial.file || null)
  const [image, setImage] = useState(initial.image || null)
  const [pickingGoal, setPickingGoal] = useState(false)

  useEffect(() => onChange?.({ text, picked: mentions.picked, goalId, file, image }), [text, mentions.picked, goalId, file, image])

  const ended = (g) => challengeOf(g.group_goals)?.status === 'ended'
  const postable = useMemo(() => [...goals.filter((g) => !ended(g)), ...goals.filter(ended)], [goals])
  const chosen = postable.find((g) => g.id === goalId)
  const left = POST_MAX - text.length
  const empty = !text.trim() && !image

  function pickFile(f) {
    setFile(f || null)
    setImage(f ? URL.createObjectURL(f) : null)
  }

  function submit(e) {
    e.preventDefault()
    if (empty) return
    onSubmit({
      body: encodeMentions(text.trim(), mentions.picked),
      goalId: chosen ? goalId : '',
      file,
      image,
      draft: { text, picked: mentions.picked, goalId, file, image },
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

      {image && (
        <div className="photo-preview composer-photo">
          <Img src={image} alt="Foto do post" />
          <button type="button" className="icon-btn" aria-label="Remover foto" onClick={() => pickFile(null)}>
            <X size={14} />
          </button>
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
        <label className="icon-btn file-icon" title="Tirar foto">
          <Camera size={22} aria-hidden="true" />
          <span className="sr-only">Tirar foto com a câmera</span>
          <input className="sr-only" type="file" accept="image/*" capture="environment" onChange={(e) => { pickFile(e.target.files[0]); e.target.value = '' }} />
        </label>
        <label className="icon-btn file-icon" title={image ? 'Trocar foto' : 'Escolher da galeria'}>
          <ImagePlus size={22} aria-hidden="true" />
          <span className="sr-only">{image ? 'Trocar foto pela galeria' : 'Escolher foto da galeria'}</span>
          <input className="sr-only" type="file" accept="image/*" onChange={(e) => { pickFile(e.target.files[0]); e.target.value = '' }} />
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
    </form>
  )
}
