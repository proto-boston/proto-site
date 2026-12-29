// Announcements: who each one is for, what's in a student's mail, and who it can be emailed to.

import type { Announcement, AnnouncementAudience, PostedAnnouncement } from '../../shared/announcements.ts'
import { bostonDay } from './dates.ts'

/** Announcement `a` is for student `s`: for everyone, or for a hackathon they're going to. */
const FOR_SQL = `(a.hackathon_id IS NULL OR EXISTS (
  SELECT 1 FROM hackathon_entries e WHERE e.hackathon_id = a.hackathon_id AND e.student_id = s.id AND e.application <> 'rejected'))`

/** A new account isn't handed old news: only what's still up, and what's posted from then on. */
const inMail = (today: string) => `${FOR_SQL} AND (a.created_at >= s.created_at OR a.ends >= ${today})`

/** Off the list here, or off the members' one with the same address. */
const EMAILED_SQL = `s.unsubscribed = 0 AND NOT EXISTS (SELECT 1 FROM members m WHERE m.email = s.email AND m.unsubscribed = 1)`

interface Row {
  id: number
  title: string
  body: string
  picture: string
  link: string
  hackathon_id: number | null
  hackathon: string | null
  ends: string
  emailed: number | null
  created_by: string
  created_at: string
}

const shown = (row: Row) => ({
  id: row.id,
  title: row.title,
  body: row.body,
  picture: row.picture,
  link: row.link,
  hackathon: row.hackathon,
  ends: row.ends,
  day: bostonDay(row.created_at),
})

/** A student's announcements, newest first. */
export async function mailOf(db: D1Database, studentId: number, today: string): Promise<Announcement[]> {
  const { results } = await db
    .prepare(
      `SELECT a.*, h.name AS hackathon, EXISTS (SELECT 1 FROM announcement_reads r WHERE r.announcement_id = a.id AND r.student_id = s.id) AS read
       FROM students s JOIN announcements a ON ${inMail('?2')} LEFT JOIN hackathons h ON h.id = a.hackathon_id
       WHERE s.id = ?1 ORDER BY a.id DESC LIMIT 50`,
    )
    .bind(studentId, today)
    .all<Row & { read: number }>()
  return results.map((row) => ({ ...shown(row), read: row.read === 1 }))
}

/** They've read these. One that isn't theirs is left out. */
export async function markRead(db: D1Database, studentId: number, ids: readonly number[]): Promise<void> {
  await db
    .prepare(
      `INSERT INTO announcement_reads (announcement_id, student_id)
       SELECT a.id, s.id FROM students s JOIN announcements a ON ${FOR_SQL}
       WHERE s.id = ?1 AND a.id IN (SELECT value FROM json_each(?2)) ON CONFLICT DO NOTHING`,
    )
    .bind(studentId, JSON.stringify(ids))
    .run()
}

/** Every one posted, newest first, with how it's done; or only one of them. */
export async function posted(db: D1Database, id: number | null = null): Promise<PostedAnnouncement[]> {
  const { results } = await db
    .prepare(
      `SELECT a.*, h.name AS hackathon, (SELECT COUNT(*) FROM students s WHERE ${FOR_SQL}) AS students,
         (SELECT COUNT(*) FROM announcement_reads r WHERE r.announcement_id = a.id) AS reads
       FROM announcements a LEFT JOIN hackathons h ON h.id = a.hackathon_id WHERE ?1 IS NULL OR a.id = ?1 ORDER BY a.id DESC LIMIT 200`,
    )
    .bind(id)
    .all<Row & { students: number; reads: number }>()
  return results.map((row) => ({ ...shown(row), hackathonId: row.hackathon_id, students: row.students, reads: row.reads, emailed: row.emailed, createdBy: row.created_by }))
}

/** How many one would reach, for everyone (null) or for one hackathon. */
export async function audience(db: D1Database, hackathonId: number | null): Promise<AnnouncementAudience> {
  const row = await db
    .prepare(`SELECT COUNT(*) AS students, COALESCE(SUM(${EMAILED_SQL}), 0) AS emails FROM (SELECT ?1 AS hackathon_id) a JOIN students s ON ${FOR_SQL}`)
    .bind(hackathonId)
    .first<AnnouncementAudience>()
  return { students: row?.students ?? 0, emails: row?.emails ?? 0 }
}

/** Who to email one to, each with the token for their way off the list. */
export async function mailingList(db: D1Database, hackathonId: number | null): Promise<{ email: string; name: string; unsubscribeToken: string }[]> {
  await db.prepare('UPDATE students SET unsubscribe_token = lower(hex(randomblob(24))) WHERE unsubscribe_token IS NULL').run()
  const { results } = await db
    .prepare(`SELECT s.email, s.name, s.unsubscribe_token AS unsubscribeToken FROM (SELECT ?1 AS hackathon_id) a JOIN students s ON ${FOR_SQL} WHERE ${EMAILED_SQL} ORDER BY s.id`)
    .bind(hackathonId)
    .all<{ email: string; name: string; unsubscribeToken: string }>()
  return results
}

/** The link at an email's foot: off the members' list and off this one, whichever the token came from. */
export async function unsubscribe(db: D1Database, token: string): Promise<void> {
  const person = `(unsubscribe_token = ?1 OR email IN (SELECT email FROM members WHERE unsubscribe_token = ?1 UNION SELECT email FROM students WHERE unsubscribe_token = ?1))`
  await db.batch([
    db.prepare(`UPDATE members SET unsubscribed = 1, updated_at = datetime('now') WHERE unsubscribed = 0 AND ${person}`).bind(token),
    db.prepare(`UPDATE students SET unsubscribed = 1 WHERE unsubscribed = 0 AND ${person}`).bind(token),
  ])
}
