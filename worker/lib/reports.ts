// Reporting a student's card, and what the board can do about one: hide a picture, or take the whole
// profile down. Either is undone the same way. Reported Protoverse posts, replies and speech are listed
// and dealt with here too (sending one is lib/verse.ts, and live/speech.ts).

import type { StudentReport, VerseReport } from '../../shared/reports.ts'
import type { ReportReason } from '../../shared/match.ts'
import { bostonDay } from './dates.ts'
import { ApiError } from './http.ts'
import { listOf } from './studentProfile.ts'

const NOW = `datetime('now')`
/** Where the portal reads a student's picture: hidden ones too, which nobody else gets. */
const ADMIN_PHOTOS = '/api/admin/student-photos/'

/** Report someone. Another from the same person, while the first is open, takes its place. */
export async function report(db: D1Database, input: { from: number; about: number; reason: ReportReason; note: string }): Promise<void> {
  if (input.from === input.about) throw new ApiError(400, 'That’s you.')
  const { meta } = await db
    .prepare(
      `INSERT INTO student_reports (student_id, reporter_id, reason, note) SELECT id, ?2, ?3, ?4 FROM students WHERE id = ?1 AND published_at IS NOT NULL
       ON CONFLICT (student_id, reporter_id) WHERE closed_at IS NULL DO UPDATE SET reason = excluded.reason, note = excluded.note, created_at = ${NOW}`,
    )
    .bind(input.about, input.from, input.reason, input.note)
    .run()
  if (!meta.changes) throw new ApiError(404, 'That profile isn’t there any more.')
}

interface Row {
  id: number
  reason: ReportReason
  note: string
  created_at: string
  closed_by: string | null
  reporter: string | null
  reporter_email: string | null
  student_id: number
  name: string
  email: string
  pronouns: string
  bio: string
  hopes: string
  wants: string
  skills: string
  discord: string
  instagram: string
  x: string
  linkedin: string
  github: string
  devpost: string
  down: number
  photo_key: string | null
  photo_hidden: number | null
  projects: string
  awards: string
}

/** Every report, the open ones first, then newest first. */
export async function reports(db: D1Database): Promise<StudentReport[]> {
  const { results } = await db
    .prepare(
      `SELECT r.id, r.reason, r.note, r.created_at, r.closed_by, f.name AS reporter, f.email AS reporter_email,
         s.id AS student_id, s.name, s.email, s.pronouns, s.bio, s.hopes, s.wants, s.skills, s.discord, s.instagram, s.x, s.linkedin, s.github, s.devpost,
         s.taken_down_at IS NOT NULL AS down, p.key AS photo_key, p.hidden AS photo_hidden,
         (SELECT json_group_array(json_object('id', j.id, 'title', j.title, 'link', j.link, 'key', j.key, 'cover', j.cover, 'hidden', j.hidden)) FROM student_projects j WHERE j.student_id = s.id) AS projects,
         (SELECT json_group_array(a.prize || ', ' || a.hackathon) FROM student_awards a WHERE a.student_id = s.id AND NOT a.removed) AS awards
       FROM student_reports r JOIN students s ON s.id = r.student_id LEFT JOIN students f ON f.id = r.reporter_id LEFT JOIN student_photos p ON p.student_id = s.id
       ORDER BY r.closed_at IS NOT NULL, r.id DESC LIMIT 200`,
    )
    .all<Row>()
  return results.map((row) => ({
    id: row.id,
    reason: row.reason,
    note: row.note,
    day: bostonDay(row.created_at),
    reporter: row.reporter_email ? { name: row.reporter ?? '', email: row.reporter_email } : null,
    closedBy: row.closed_by,
    student: {
      id: row.student_id,
      name: row.name,
      email: row.email,
      pronouns: row.pronouns,
      bio: row.bio,
      hopes: row.hopes,
      wants: row.wants,
      skills: listOf(row.skills),
      discord: row.discord,
      instagram: row.instagram,
      x: row.x,
      linkedin: row.linkedin,
      github: row.github,
      devpost: row.devpost,
      down: row.down === 1,
      photo: row.photo_key ? { picture: ADMIN_PHOTOS + row.photo_key, hidden: row.photo_hidden === 1 } : null,
      projects: (JSON.parse(row.projects) as { id: number; title: string; link: string; key: string | null; cover: string; hidden: number }[])
        .toSorted((a, b) => a.id - b.id)
        .map(({ key, cover, hidden, ...project }) => ({ ...project, picture: key ? ADMIN_PHOTOS + key : cover, hidden: hidden === 1 })),
      awards: listOf(row.awards),
    },
  }))
}

/** Dealt with, or open again. */
export async function closeReport(db: D1Database, id: number, by: string | null): Promise<void> {
  const { meta } = await db
    .prepare(`UPDATE OR IGNORE student_reports SET closed_at = CASE WHEN ?2 IS NULL THEN NULL ELSE ${NOW} END, closed_by = ?2 WHERE id = ?1`)
    .bind(id, by)
    .run()
  if (!meta.changes) throw new ApiError(409, 'That report is gone, or the same person has sent a newer one.')
}

/** Take the profile down or put it back up. Down, its open invites go both ways; its team, if any, stays. */
export async function setDown(db: D1Database, studentId: number, down: boolean): Promise<void> {
  const known = await db.prepare('SELECT 1 FROM students WHERE id = ?').bind(studentId).first()
  if (!known) throw new ApiError(404, 'That student has deleted their account.')
  await db.batch([
    db.prepare(`UPDATE students SET taken_down_at = ${down ? `COALESCE(taken_down_at, ${NOW})` : 'NULL'} WHERE id = ?`).bind(studentId),
    ...(down ? [db.prepare(`UPDATE team_requests SET status = 'withdrawn', answered_at = ${NOW} WHERE status = 'pending' AND (from_id = ?1 OR to_id = ?1)`).bind(studentId)] : []),
  ])
}

const GONE = 'That picture isn’t there any more.'

export async function hidePhoto(db: D1Database, studentId: number, hidden: boolean): Promise<void> {
  const { meta } = await db.prepare('UPDATE student_photos SET hidden = ? WHERE student_id = ?').bind(hidden ? 1 : 0, studentId).run()
  if (!meta.changes) throw new ApiError(404, GONE)
}

export async function hideProject(db: D1Database, id: number, hidden: boolean): Promise<void> {
  const { meta } = await db.prepare('UPDATE student_projects SET hidden = ? WHERE id = ?').bind(hidden ? 1 : 0, id).run()
  if (!meta.changes) throw new ApiError(404, GONE)
}

interface VerseRow {
  id: number
  reason: ReportReason
  note: string
  created_at: string
  closed_at: string | null
  closed_by: string | null
  reporter: string | null
  reporter_email: string | null
  what: VerseReport['what']
  thing: number
  text: string
  drawing: string | null
  hidden: number
  removed: number
  deleted: number
  author_id: number
  author: string
  author_email: string
  muted: number
}

/** Where each kind is kept. Speech was gone from the world in seconds, so it has nothing to hide or remove. */
const TABLES = { post: 'protoverse_posts', reply: 'protoverse_replies', speech: 'protoverse_speech' } as const

const verseRows = (what: VerseReport['what'], drawing: string) =>
  `SELECT r.id, r.reason, r.note, r.created_at, r.closed_at, r.closed_by, f.name AS reporter, f.email AS reporter_email,
     '${what}' AS what, x.id AS thing, x.text, ${drawing} AS drawing, ${what === 'speech' ? '0 AS hidden, 0 AS removed, 0 AS deleted' : 'x.hidden_at IS NOT NULL AS hidden, x.removed_at IS NOT NULL AS removed, x.deleted_at IS NOT NULL AS deleted'},
     s.id AS author_id, s.name AS author, s.email AS author_email, s.muted_at IS NOT NULL AS muted
   FROM protoverse_reports r JOIN ${TABLES[what]} x ON x.id = r.${what}_id
   JOIN students s ON s.id = x.student_id LEFT JOIN students f ON f.id = r.reporter_id`

/** Every reported post, reply and spoken line once, the ones still open first, then by the newest report. */
export async function verseReports(db: D1Database): Promise<VerseReport[]> {
  const { results } = await db
    .prepare(`SELECT * FROM (${verseRows('post', 'x.drawing')} UNION ALL ${verseRows('reply', 'NULL')} UNION ALL ${verseRows('speech', 'NULL')}) ORDER BY closed_at IS NOT NULL, id DESC LIMIT 400`)
    .all<VerseRow>()
  const things = new Map<string, VerseReport>()
  for (const row of results) {
    const key = `${row.what} ${row.thing}`
    const item: VerseReport = things.get(key) ?? {
      what: row.what,
      id: row.thing,
      text: row.text,
      drawing: row.drawing,
      author: { id: row.author_id, name: row.author, email: row.author_email, muted: row.muted === 1 },
      hidden: row.hidden === 1,
      removed: row.removed === 1,
      deleted: row.deleted === 1,
      // Open ones come first, so the first row says whether anything is still open.
      closedBy: row.closed_at === null ? null : row.closed_by,
      reports: [],
    }
    item.reports.push({
      id: row.id,
      reason: row.reason,
      note: row.note,
      day: bostonDay(row.created_at),
      reporter: row.reporter_email ? { name: row.reporter ?? '', email: row.reporter_email } : null,
    })
    things.set(key, item)
  }
  return [...things.values()]
}

/** Take a post or reply down, or keep it, which also undoes either way it was out of sight. For speech, only mark its reports done. */
export async function moderateVerse(db: D1Database, what: VerseReport['what'], id: number, removed: boolean, by: string): Promise<void> {
  // Their reports first, and both at once: one that comes in after counts from nothing, and can't hide what's just been kept.
  const close = db.prepare(`UPDATE protoverse_reports SET closed_at = ${NOW}, closed_by = ? WHERE ${what}_id = ? AND closed_at IS NULL`).bind(by, id)
  if (what === 'speech') return void (await close.run())
  const [, { meta }] = await db.batch([
    close,
    removed
      ? db.prepare(`UPDATE ${TABLES[what]} SET removed_at = COALESCE(removed_at, ${NOW}), removed_by = ? WHERE id = ?`).bind(by, id)
      : db.prepare(`UPDATE ${TABLES[what]} SET hidden_at = NULL, removed_at = NULL, removed_by = NULL WHERE id = ?`).bind(id),
  ])
  if (!meta.changes) throw new ApiError(404, what === 'post' ? 'That post isn’t there any more.' : 'That reply isn’t there any more.')
}

/** Stop them posting and replying, or let them again. */
export async function setMuted(db: D1Database, studentId: number, muted: boolean): Promise<void> {
  const { meta } = await db.prepare(`UPDATE students SET muted_at = ${muted ? `COALESCE(muted_at, ${NOW})` : 'NULL'} WHERE id = ?`).bind(studentId).run()
  if (!meta.changes) throw new ApiError(404, 'That student has deleted their account.')
}
