export const MAX_MEDIA = 3
export const VIDEO_MAX_MB = 25

export const isVideo = (file) => file?.type?.startsWith('video/')

export function mediaOf(post) {
  if (post?.media?.length) return post.media
  return post?.image_url ? [{ url: post.image_url, kind: 'image' }] : []
}

export const firstImage = (media) => media.find((m) => m.kind === 'image')?.url || null

export function addFiles(items, files) {
  let next = [...items]
  let error = ''
  for (const file of files) {
    const kind = isVideo(file) ? 'video' : file.type?.startsWith('image/') ? 'image' : null
    if (!kind) continue
    if (next.length >= MAX_MEDIA) error = `Dá para pôr no máximo ${MAX_MEDIA} fotos ou vídeos por post.`
    else if (kind === 'video' && file.size > VIDEO_MAX_MB * 1024 * 1024) error = `Cada vídeo pode ter no máximo ${VIDEO_MAX_MB} MB.`
    else next.push({ kind, file, url: URL.createObjectURL(file) })
  }
  return { items: next, error }
}

export const sameMedia = (a, b) => a.length === b.length && a.every((m, i) => !m.file && m.url === b[i].url)
