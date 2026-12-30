// Where uploaded media goes. Content only knows this interface, so review, consent and publishing
// work the same whether or not uploads are on.
//
// Uploads need a private R2 bucket bound as SCOUT_MEDIA. Without one, the page offers links and Trov
// artifacts instead. The bucket is never public: a file only comes back through a route that checks
// who's asking.

export interface MediaStore {
  /** False: this environment takes links only. */
  readonly uploads: boolean
  put: (key: string, body: ReadableStream | ArrayBuffer, type: string) => Promise<{ size: number }>
  /** `range` is the request's own Range header, so video can seek. */
  open: (key: string, range?: Headers) => Promise<Response | null>
  remove: (key: string) => Promise<void>
}

/** Cloudflare's own limit on one request is 100 MB on the smaller plans, so this stays under it. */
export const MAX_UPLOAD = 95 * 1024 * 1024
/** What can be uploaded, with the first bytes each really starts with. Archives stay links: what's in one can't be checked. */
const TYPES: Record<string, (bytes: Uint8Array) => boolean> = {
  'image/jpeg': (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8,
  'image/png': (bytes) => bytes[0] === 0x89 && ascii(bytes, 1, 3) === 'PNG',
  'image/webp': (bytes) => ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP',
  'video/mp4': (bytes) => ascii(bytes, 4, 4) === 'ftyp',
  'video/quicktime': (bytes) => ascii(bytes, 4, 4) === 'ftyp',
  'video/webm': (bytes) => bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3,
  'application/pdf': (bytes) => ascii(bytes, 0, 4) === '%PDF',
}
const ascii = (bytes: Uint8Array, start: number, length: number) => String.fromCharCode(...bytes.subarray(start, start + length))
export const UPLOAD_TYPES = Object.keys(TYPES)
export const looksLike = (type: string, bytes: Uint8Array) => Boolean(TYPES[type]?.(bytes))

const linkOnly: MediaStore = {
  uploads: false,
  put: () => Promise.reject(new Error('Uploads are off.')),
  open: () => Promise.resolve(null),
  remove: () => Promise.resolve(),
}

const privateR2 = (bucket: R2Bucket): MediaStore => ({
  uploads: true,
  async put(key, body, type) {
    const object = await bucket.put(key, body, { httpMetadata: { contentType: type } })
    return { size: object.size }
  },
  async open(key, range) {
    const object = await bucket.get(key, range?.has('Range') ? { range } : undefined)
    if (!object || !('body' in object)) return null
    const headers = new Headers({
      'Content-Type': object.httpMetadata?.contentType ?? 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      // Never cached by anything between here and the person allowed to see it, never run as a page.
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    })
    const part = object.range as { offset?: number; length?: number } | undefined
    if (range?.has('Range') && part) {
      const start = part.offset ?? 0
      const length = part.length ?? object.size - start
      headers.set('Content-Range', `bytes ${start}-${start + length - 1}/${object.size}`)
      headers.set('Content-Length', String(length))
      return new Response(object.body, { status: 206, headers })
    }
    headers.set('Content-Length', String(object.size))
    return new Response(object.body, { headers })
  },
  remove: (key) => bucket.delete(key),
})

export function mediaStore(env: Env): MediaStore {
  const bucket = (env as { SCOUT_MEDIA?: R2Bucket }).SCOUT_MEDIA
  return bucket ? privateR2(bucket) : linkOnly
}
