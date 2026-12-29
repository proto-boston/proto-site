import { api, ApiError } from '../lib/api'

/** What the picker offers. HEIC (iPhone photos) opens only where the browser can read it. */
export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif'
/** The largest file to open: past this a phone can run out of memory drawing it. */
const MOST = 20 * 1024 * 1024

/** The side of a headshot's square, and the long side of a project's picture, in pixels. */
const SIDE = 640
const LONG = 1200

/**
 * The picture at the size it's kept: a headshot cut to a square around its middle, a little above it
 * when it's tall, since that's where a face is; a project whole. Drawn afresh, so where and when it
 * was taken doesn't go along with it.
 */
export async function drawn(file: File, square: boolean): Promise<Blob> {
  if (file.size > MOST) throw new ApiError(413, { error: 'That file is over 20 MB. Try a smaller one.' })
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null)
  if (!bitmap) throw new ApiError(400, { error: 'This browser can’t open that file. Try a JPEG or PNG.' })
  const { width, height } = bitmap
  const [fromWide, fromHigh] = square ? [Math.min(width, height), Math.min(width, height)] : [width, height]
  const scale = Math.min(1, (square ? SIDE : LONG) / Math.max(fromWide, fromHigh))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(fromWide * scale))
  canvas.height = Math.max(1, Math.round(fromHigh * scale))
  const context = canvas.getContext('2d')
  if (context) {
    context.imageSmoothingQuality = 'high'
    // Anything see-through ends up on white rather than a JPEG's black.
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, (width - fromWide) / 2, (height - fromHigh) * 0.35, fromWide, fromHigh, 0, 0, canvas.width, canvas.height)
  }
  bitmap.close()
  const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', square ? 0.86 : 0.82))
  if (!jpeg) throw new ApiError(400, { error: 'Couldn’t prepare that picture. Try another one.' })
  return jpeg
}

export async function uploadPhoto(file: File): Promise<void> {
  const form = new FormData()
  form.append('file', await drawn(file, true), 'photo.jpg')
  await api('/home/photo', { method: 'PUT', body: form })
}

export const removePhoto = () => api('/home/photo', { method: 'DELETE' })

/** A new project, or a change to the one with this id. Without a picture (`drawn`) it keeps the picture it has. */
export async function saveProject(id: number | null, words: { title: string; link: string }, picture: Blob | null): Promise<void> {
  const form = new FormData()
  form.append('title', words.title)
  form.append('link', words.link)
  if (picture) form.append('file', picture, 'project.jpg')
  await api(id === null ? '/home/projects' : `/home/projects/${id}`, { method: id === null ? 'POST' : 'PUT', body: form })
}
