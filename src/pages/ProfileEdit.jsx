import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Camera, ImagePlus, Trash2 } from 'lucide-react'
import { useAuth } from '../auth'
import Avatar from '../components/Avatar'
import BackButton from '../components/BackButton'
import ImageCropper from '../components/ImageCropper'
import Img from '../components/Img'
import { MedalIcon } from '../components/Medals'
import Skeleton from '../components/Skeleton'
import { getCheckins, getFeed, getFollowCounts, getGoals, getProjects, updateProfile, uploadCanvas } from '../lib/api'
import { readCache, writeCache } from '../lib/cache'
import { medalsOf, profileStats, TIERS } from '../lib/medals'
import { fail, notify, undone } from '../lib/notice'

const LIMITS = { name: 40, bio: 160, focus: 80, location: 60, link: 200 }

export function normalizeLink(v) {
  const t = (v || '').trim()
  if (!t) return null
  return /^https?:\/\//i.test(t) ? t : `https://${t}`
}

export default function ProfileEdit() {
  const { user, profile, patchProfile } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState(null)
  const [crop, setCrop] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const [stats, setStats] = useState(() => readCache(`profile:${user.id}`) || null)
  useEffect(() => {
    if (stats) return
    Promise.all([getGoals(user.id), getCheckins({ userId: user.id }), getProjects(user.id).catch(() => []), getFeed({ userId: user.id }).catch(() => []), getFollowCounts(user.id).catch(() => null)])
      .then(([goals, checkins, projects, posts, counts]) => setStats({ goals, checkins, projects, posts, counts }))
      .catch(() => {})
  }, [user.id])
  const earned = useMemo(() => (stats ? medalsOf(profileStats(stats)).filter((m) => m.tier > 0) : []), [stats])

  useEffect(() => {
    if (profile && !form)
      setForm({
        name: profile.name || '',
        bio: profile.bio || '',
        focus: profile.focus || '',
        location: profile.location || '',
        link: profile.link || '',
        featured_badge: profile.featured_badge || null,
        avatar_url: profile.avatar_url || null,
        cover_url: profile.cover_url || null,
      })
  }, [profile])

  if (!profile || !form) return <Skeleton />

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value.slice(0, LIMITS[k]) })

  function pick(kind) {
    return (e) => {
      const f = e.target.files?.[0]
      e.target.value = ''
      if (f) setCrop({ kind, file: f })
    }
  }

  async function cropped(canvas) {
    const kind = crop.kind
    setCrop(null)
    const field = kind === 'cover' ? 'cover_url' : 'avatar_url'
    const before = form[field]
    setForm((f) => ({ ...f, [field]: canvas.toDataURL('image/jpeg', 0.85) }))
    setBusy(true)
    try {
      const url = await uploadCanvas(user.id, canvas, kind === 'cover' ? 'capa-perfil' : 'avatar')
      setForm((f) => ({ ...f, [field]: url }))
    } catch (e) {
      setForm((f) => ({ ...f, [field]: before }))
      undone(e)
    }
    setBusy(false)
  }

  async function save(e) {
    e.preventDefault()
    const link = normalizeLink(form.link)
    if (link && !/^https?:\/\/[^\s.]+\.[^\s]+$/i.test(link)) return setError('Esse link não parece um endereço válido.')
    setBusy(true)
    setError('')
    const fields = {
      name: form.name.trim(),
      bio: form.bio.trim() || null,
      focus: form.focus.trim() || null,
      location: form.location.trim() || null,
      link,
      featured_badge: form.featured_badge,
      avatar_url: form.avatar_url,
      cover_url: form.cover_url,
    }
    try {
      await updateProfile(user.id, fields)
      patchProfile(fields)
      const page = readCache(`profile:${user.id}`)
      if (page?.profile) writeCache(`profile:${user.id}`, { ...page, profile: { ...page.profile, ...fields } })
      notify('Perfil atualizado.', 'info')
      navigate(`/perfil/${user.id}`, { replace: true })
    } catch (err) {
      fail(err, setError)
    }
    setBusy(false)
  }

  const preview = { ...profile, name: form.name || profile.name, avatar_url: form.avatar_url }

  return (
    <form className="form" onSubmit={save}>
      <header className="page-head">
        <BackButton />
        <h1 className="grow">Editar perfil</h1>
      </header>

      <ImageCropper
        file={crop?.file || null}
        aspect={crop?.kind === 'cover' ? 16 / 9 : 1}
        round={crop?.kind === 'avatar'}
        outWidth={crop?.kind === 'cover' ? 1280 : 400}
        title={crop?.kind === 'cover' ? 'Capa do perfil' : 'Foto de perfil'}
        onCancel={() => setCrop(null)}
        onDone={cropped}
      />

      <label className="edit-cover" title="Trocar capa">
        {form.cover_url ? <Img src={form.cover_url} alt="Capa do perfil" /> : (
          <span className="row"><ImagePlus size={20} aria-hidden="true" /> Pôr uma capa</span>
        )}
        {form.cover_url && <span className="cover-edit" aria-hidden="true"><Camera size={18} /></span>}
        <input type="file" accept="image/*" className="sr-only" aria-label="Trocar capa do perfil" disabled={busy} onChange={pick('cover')} />
      </label>

      <div className="edit-avatar">
        <label className={`avatar-edit${busy ? ' busy' : ''}`} title="Trocar foto de perfil">
          <Avatar profile={preview} size={84} />
          <span className="avatar-cam" aria-hidden="true"><Camera size={16} /></span>
          <input type="file" accept="image/*" className="sr-only" aria-label="Trocar foto de perfil" disabled={busy} onChange={pick('avatar')} />
        </label>
        <div className="row">
          {form.avatar_url && (
            <button type="button" className="btn ghost small" onClick={() => setForm({ ...form, avatar_url: null })}>
              <Trash2 size={16} aria-hidden="true" /> Foto
            </button>
          )}
          {form.cover_url && (
            <button type="button" className="btn ghost small" onClick={() => setForm({ ...form, cover_url: null })}>
              <Trash2 size={16} aria-hidden="true" /> Capa
            </button>
          )}
        </div>
      </div>

      <label>
        Nome
        <input value={form.name} onChange={set('name')} required autoComplete="name" />
      </label>
      <label>
        Bio
        <textarea rows={3} value={form.bio} onChange={set('bio')} placeholder="Quem é você, o que te move…" />
        <span className="char-count">{form.bio.length}/{LIMITS.bio}</span>
      </label>
      <label>
        Foco atual
        <input value={form.focus} onChange={set('focus')} placeholder="Ex.: correr minha primeira meia maratona" />
      </label>
      <label>
        Cidade
        <input value={form.location} onChange={set('location')} placeholder="Ex.: Belo Horizonte" autoComplete="address-level2" />
      </label>
      <label>
        Link
        <input value={form.link} onChange={set('link')} placeholder="instagram.com/voce" inputMode="url" autoCapitalize="off" autoCorrect="off" />
      </label>

      <div className="label" id="medalha-label">Medalha em destaque</div>
      {earned.length ? (
        <div className="badge-pick" role="radiogroup" aria-labelledby="medalha-label">
          <button type="button" role="radio" aria-checked={!form.featured_badge} className={!form.featured_badge ? 'on' : ''} onClick={() => setForm({ ...form, featured_badge: null })}>
            Nenhuma
          </button>
          {earned.map((m) => (
            <button type="button" role="radio" key={m.key} aria-checked={form.featured_badge === m.key} className={form.featured_badge === m.key ? 'on' : ''} onClick={() => setForm({ ...form, featured_badge: m.key })}>
              <MedalIcon medal={m} size={16} /> {m.title} · {TIERS[m.tier - 1]}
            </button>
          ))}
        </div>
      ) : (
        <p className="muted small">Quando você ganhar medalhas, escolhe aqui qual aparece ao lado do seu nome.</p>
      )}

      {error && <div className="error small-error">{error}</div>}
      <button className="btn primary big" disabled={busy || !form.name.trim()}>
        {busy ? 'Salvando…' : 'Salvar'}
      </button>
    </form>
  )
}
