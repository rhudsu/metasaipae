import { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, X } from 'lucide-react'
import { createPost, keepPhoto } from '../lib/api'
import { shortDate } from '../lib/dates'
import { formatAmount, typeOf } from '../lib/goalTypes'
import { isSlipMode } from '../lib/avoid'
import { fail } from '../lib/notice'
import Img from './Img'
import { usePrefs } from '../lib/prefs'

export default function DayEntry({ goal, day, entry, pendingValue, userId, onSave, onCancel }) {
  const type = typeOf(goal)
  const camRef = useRef()
  const galRef = useRef()
  const [note, setNote] = useState(entry?.note || '')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(entry?.photo_url || null)
  const prefs = usePrefs()
  const [share, setShare] = useState(prefs.share_checkins)
  const slip = isSlipMode(goal)
  const [done, setDone] = useState(pendingValue != null ? pendingValue > 0 : (entry?.value ?? (slip ? 1 : 0)) > 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => () => file && URL.revokeObjectURL(preview), [file])

  const value = pendingValue != null ? pendingValue : type.input === 'toggle' ? (done ? 1 : slip ? -1 : 0) : entry?.value || 0
  const needsPhoto = goal.require_photo && value > 0 && !preview
  const canShare = value > 0 && !goal.is_hidden

  function pick(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setFile(f)
    setPreview(URL.createObjectURL(f))
  }

  async function save() {
    if (needsPhoto) return setError('Esta meta exige uma foto. Tire ou escolha uma para contar o dia.')
    setBusy(true)
    setError('')
    try {
      const photoUrl = file ? await keepPhoto(file) : preview
      await onSave(value, note.trim() || null, photoUrl || null)
      const changed = !!file || note.trim() !== (entry?.note || '') || !((entry?.value || 0) > 0) || entry?.auto
      if (canShare && share && changed) await createPost({ userId, goalId: goal.id, text: note.trim() || `${goal.title} ✔`, imageUrl: file && prefs.share_photo ? photoUrl : null })
    } catch (e) {
      fail(e, setError)
      setBusy(false)
    }
  }

  return (
    <div className="day-entry">
      <div className="day-entry-head">
        <b>{shortDate(day)}</b>
        {type.input === 'toggle' && pendingValue == null && (
          <div className="seg" role="group" aria-label={type.seg ? 'Como foi esse dia?' : 'Fez nesse dia?'}>
            <button type="button" className={done ? 'on' : ''} aria-pressed={done} onClick={() => setDone(true)}>
              {type.seg?.[0] || 'Fiz'}
            </button>
            <button type="button" className={!done ? 'on off' : ''} aria-pressed={!done} onClick={() => setDone(false)}>
              {type.seg?.[1] || 'Não fiz'}
            </button>
          </div>
        )}
        {type.input === 'amount' && (
          <span className="muted small">
            {formatAmount(goal, value)}
          </span>
        )}
      </div>

      {(goal.require_photo || preview || value > 0) && (
        <div className="photo-pick">
          {preview ? (
            <div className="photo-preview">
              <Img src={preview} alt="Foto do registro" />
              <button type="button" className="icon-btn" aria-label="Remover foto" onClick={() => { setFile(null); setPreview(null) }}>
                <X size={18} />
              </button>
            </div>
          ) : (
            <div className="row">
              <button type="button" className={`btn${goal.require_photo ? ' primary' : ''}`} onClick={() => camRef.current.click()}>
                <Camera size={18} aria-hidden="true" /> Câmera
              </button>
              <button type="button" className="btn" onClick={() => galRef.current.click()}>
                <ImagePlus size={18} aria-hidden="true" /> Galeria
              </button>
            </div>
          )}
          {goal.require_photo && !preview && <div className="muted small">Foto obrigatória para contar o dia.</div>}
          <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
          <input ref={galRef} type="file" accept="image/*" hidden onChange={pick} />
        </div>
      )}

      <label className="sr-only" htmlFor={`note-${goal.id}`}>Comentário</label>
      <textarea
        id={`note-${goal.id}`}
        rows={2}
        maxLength={280}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={value > 0 ? 'Como foi? (opcional)' : 'O que aconteceu? Anotar ajuda a entender o padrão'}
      />
      {canShare && (
        <label className="switch small">
          <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
          <span>Postar no feed</span>
        </label>
      )}
      {error && <div className="error">{error}</div>}
      <div className="row">
        <button type="button" className="btn primary" disabled={busy} onClick={save}>
          {busy ? 'Salvando…' : 'Salvar'}
        </button>
        <button type="button" className="btn ghost" disabled={busy} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </div>
  )
}
