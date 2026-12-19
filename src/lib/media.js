export const MAX_MEDIA = 3
export const VIDEO_MAX_MB = 25
export const VIDEO_MAX_SECONDS = 30

export const isVideo = (file) => file?.type?.startsWith('video/')

export function mediaOf(post) {
  if (post?.media?.length) return post.media
  return post?.image_url ? [{ url: post.image_url, kind: 'image' }] : []
}

export const firstImage = (media) => media.find((m) => m.kind === 'image')?.url || null

export const clock = (seconds) => {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function videoDuration(file, timeout = 8000) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const v = document.createElement('video')
    let timer
    const done = (d) => {
      clearTimeout(timer)
      v.removeAttribute('src')
      v.load()
      URL.revokeObjectURL(url)
      resolve(Number.isFinite(d) && d > 0 ? d : null)
    }
    timer = setTimeout(() => done(null), timeout)
    v.preload = 'metadata'
    v.muted = true
    v.onerror = () => done(null)
    v.onloadedmetadata = () => {
      if (Number.isFinite(v.duration)) return done(v.duration)
      v.ondurationchange = () => Number.isFinite(v.duration) && done(v.duration)
      v.currentTime = 1e7
    }
    v.src = url
  })
}

export async function addFiles(items, files, durationOf = videoDuration) {
  let next = [...items]
  let error = ''
  for (const entry of files) {
    const file = entry?.file || entry
    const kind = isVideo(file) ? 'video' : file?.type?.startsWith('image/') ? 'image' : null
    if (!kind) continue
    if (next.length >= MAX_MEDIA) {
      error = `Dá para pôr no máximo ${MAX_MEDIA} fotos ou vídeos por post.`
      continue
    }
    if (kind === 'video' && file.size > VIDEO_MAX_MB * 1024 * 1024) {
      error = `Cada vídeo pode ter no máximo ${VIDEO_MAX_MB} MB.`
      continue
    }
    const duration = kind === 'video' ? entry.duration ?? (await durationOf(file)) : null
    if (duration && duration > VIDEO_MAX_SECONDS + 0.5) {
      error = `Cada vídeo pode ter no máximo ${VIDEO_MAX_SECONDS} segundos.`
      continue
    }
    next.push({ kind, file, url: URL.createObjectURL(file), ...(duration ? { duration } : {}) })
  }
  return { items: next, error }
}

export const sameMedia = (a, b) => a.length === b.length && a.every((m, i) => !m.file && m.url === b[i].url)
