// The pictures a student uploads (routes/home.ts), kept in D1: a headshot, one each, and up to
// MAX_PROJECTS things they've made, with or without a picture. Served only to signed-in students.

import type { Project } from '../../shared/home.ts'
import { MAX_PROJECTS } from '../../shared/match.ts'
import { ApiError } from './http.ts'
import { PICTURE_TYPES, sniffPicture } from './pictures.ts'

/** Plenty for what the page sends (src/student/photo.ts): a 640px square, or a project 1200px across. */
export const PHOTO_MAX_BYTES = 600 * 1024
export const PROJECT_MAX_BYTES = 1000 * 1024

/** The kinds kept: what a browser's canvas makes. */
const KINDS = ['jpg', 'png', 'webp'] as const

/** For a query on `students s`: their headshot, or null without one or when Proto has hidden it. */
export const PHOTO_SQL = `(SELECT '/api/home/photos/' || p.key FROM student_photos p WHERE p.student_id = s.id AND NOT p.hidden) AS photo`

/** For the same: what they've made, as JSON, with ones Proto has hidden marked (profileOf leaves them out). */
export const PROJECTS_SQL = `(SELECT json_group_array(json_object('id', p.id, 'title', p.title, 'link', p.link, 'picture', COALESCE('/api/home/photos/' || p.key, p.cover), 'hidden', p.hidden))
  FROM student_projects p WHERE p.student_id = s.id) AS projects`

/** The picture's type and a fresh address for it, or a 415 when it isn't a picture. */
function checked(bytes: Uint8Array): { key: string; type: string } {
  const kind = KINDS.find((item) => item === sniffPicture(bytes.subarray(0, 16)))
  if (!kind) throw new ApiError(415, 'That isn’t a JPEG, PNG or WebP picture.')
  const key = [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return { key, type: PICTURE_TYPES[kind] }
}

/** Keep this as the student's headshot, in place of the last. */
export async function savePhoto(db: D1Database, studentId: number, bytes: Uint8Array): Promise<void> {
  const { key, type } = checked(bytes)
  await db.batch([
    db.prepare('DELETE FROM student_photos WHERE student_id = ?').bind(studentId),
    db.prepare('INSERT INTO student_photos (student_id, key, content_type, bytes) VALUES (?, ?, ?, ?)').bind(studentId, key, type, bytes),
  ])
}

/** A headshot or a project's picture, by the random end of its address. Hidden ones only for the portal. */
export async function readPhoto(db: D1Database, key: string, hiddenToo = false): Promise<{ type: string; bytes: Uint8Array<ArrayBuffer> } | null> {
  if (!/^[0-9a-f]{32}$/.test(key)) return null
  const row = await db
    .prepare('SELECT content_type, bytes FROM student_photos WHERE key = ?1 AND hidden <= ?2 UNION ALL SELECT content_type, bytes FROM student_projects WHERE key = ?1 AND hidden <= ?2')
    .bind(key, hiddenToo ? 1 : 0)
    .first<{ content_type: string; bytes: ArrayBuffer | number[] }>()
  // D1 hands a BLOB back as an array of bytes; the local one as a buffer. Either becomes bytes.
  return row && { type: row.content_type, bytes: row.bytes instanceof ArrayBuffer ? new Uint8Array(row.bytes) : Uint8Array.from(row.bytes) }
}

export const removePhoto = (db: D1Database, studentId: number) => db.prepare('DELETE FROM student_photos WHERE student_id = ?').bind(studentId).run()

type Words = Pick<Project, 'title' | 'link'>

export async function addProject(db: D1Database, studentId: number, { title, link }: Words, bytes: Uint8Array | null): Promise<void> {
  const picture = bytes && checked(bytes)
  // Counted as it's written, so two at once can't both take the last place.
  const { meta } = await db
    .prepare(
      `INSERT INTO student_projects (student_id, title, link, key, content_type, bytes)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM student_projects WHERE student_id = ?1) < ${MAX_PROJECTS}`,
    )
    .bind(studentId, title, link, picture?.key ?? null, picture?.type ?? null, bytes)
    .run()
  if (!meta.changes) throw new ApiError(409, `You can show ${MAX_PROJECTS}. Take one down first.`)
}

/** Its words, and its picture too when there's a new one. */
export async function saveProject(db: D1Database, studentId: number, id: number, { title, link }: Words, bytes: Uint8Array | null): Promise<void> {
  const picture = bytes && checked(bytes)
  const { meta } = await (picture
    ? db.prepare('UPDATE student_projects SET title = ?, link = ?, key = ?, content_type = ?, bytes = ?, hidden = 0 WHERE id = ? AND student_id = ?').bind(title, link, picture.key, picture.type, bytes, id, studentId)
    : db.prepare(`UPDATE student_projects SET title = ?1, link = ?2, cover = CASE WHEN link = ?2 THEN cover ELSE '' END WHERE id = ?3 AND student_id = ?4`).bind(title, link, id, studentId)
  ).run()
  if (!meta.changes) throw new ApiError(404, 'Not found.')
}

export async function removeProject(db: D1Database, studentId: number, id: number): Promise<void> {
  const { meta } = await db.prepare('DELETE FROM student_projects WHERE id = ? AND student_id = ?').bind(id, studentId).run()
  if (!meta.changes) throw new ApiError(404, 'Not found.')
}
