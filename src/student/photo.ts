import { api, ApiError } from '../lib/api'

/** What the picker offers. HEIC (iPhone photos) opens only where the browser can read it. */
export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif'

/** The side of the square that's kept, in pixels: sharp at the profile's largest, on a dense screen. */
const SIDE = 640

/**
 * The picture cut to a square around its middle, a little above it when it's tall, since that's
 * where a face is. Drawn afresh, so where and when it was taken doesn't go along with it.
 */
async function square(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null)
  if (!bitmap) throw new ApiError(400, { error: 'This browser can’t open that file. Try a JPEG or PNG.' })
  const from = Math.min(bitmap.width, bitmap.height)
  const side = Math.min(SIDE, from)
  const canvas = document.createElement('canvas')
  canvas.width = side
  canvas.height = side
  const context = canvas.getContext('2d')
  if (context) {
    context.imageSmoothingQuality = 'high'
    // Anything see-through ends up on white rather than a JPEG's black.
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, side, side)
    context.drawImage(bitmap, (bitmap.width - from) / 2, (bitmap.height - from) * 0.35, from, from, 0, 0, side, side)
  }
  bitmap.close()
  const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86))
  if (!jpeg) throw new ApiError(400, { error: 'Couldn’t prepare that photo. Try another one.' })
  return jpeg
}

export async function uploadPhoto(file: File): Promise<void> {
  const form = new FormData()
  form.append('file', await square(file), 'photo.jpg')
  await api('/home/photo', { method: 'PUT', body: form })
}

export const removePhoto = () => api('/home/photo', { method: 'DELETE' })
