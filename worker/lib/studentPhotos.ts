// The photo a student uploads for their card (routes/home.ts): one each, kept in D1.

import { PICTURE_TYPES, sniffPicture } from './pictures.ts'

/** Plenty for the 640px square the page sends (src/student/photo.ts). */
export const PHOTO_MAX_BYTES = 600 * 1024

/** The kinds kept: what a browser's canvas makes. */
const KINDS = ['jpg', 'png', 'webp'] as const

/** For a query on `students s`: the photo they uploaded, else their Google one, else null. */
export const PHOTO_SQL = `COALESCE((SELECT '/api/home/photos/' || p.key FROM student_photos p WHERE p.student_id = s.id), s.avatar_url) AS avatar_url`

/** Keep this as the student's photo, in place of the last, and show it. False when it isn't a picture. */
export async function savePhoto(db: D1Database, studentId: number, bytes: Uint8Array): Promise<boolean> {
  const kind = KINDS.find((item) => item === sniffPicture(bytes.subarray(0, 16)))
  if (!kind) return false
  const key = [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  await db.batch([
    db.prepare('DELETE FROM student_photos WHERE student_id = ?').bind(studentId),
    db.prepare('INSERT INTO student_photos (student_id, key, content_type, bytes) VALUES (?, ?, ?, ?)').bind(studentId, key, PICTURE_TYPES[kind], bytes),
    db.prepare('UPDATE students SET show_photo = 1 WHERE id = ?').bind(studentId),
  ])
  return true
}

export async function readPhoto(db: D1Database, key: string): Promise<{ type: string; bytes: Uint8Array<ArrayBuffer> } | null> {
  if (!/^[0-9a-f]{32}$/.test(key)) return null
  const row = await db.prepare('SELECT content_type, bytes FROM student_photos WHERE key = ?').bind(key).first<{ content_type: string; bytes: ArrayBuffer | number[] }>()
  // D1 hands a BLOB back as an array of bytes; the local one as a buffer. Either becomes bytes.
  return row && { type: row.content_type, bytes: row.bytes instanceof ArrayBuffer ? new Uint8Array(row.bytes) : Uint8Array.from(row.bytes) }
}

export const removePhoto = (db: D1Database, studentId: number) => db.prepare('DELETE FROM student_photos WHERE student_id = ?').bind(studentId).run()
