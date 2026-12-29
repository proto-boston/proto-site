// Which hackathons a student is going to. Going to one puts their card in its directory, so it takes
// a published profile; not going after all takes the card and every open ask with it.

import { ApiError } from './http.ts'

const NOW = `datetime('now')`

const withdrawAsks = (db: D1Database, hackathonId: number, studentId: number) =>
  db
    .prepare(`UPDATE team_requests SET status = 'withdrawn', answered_at = ${NOW} WHERE hackathon_id = ?1 AND status = 'pending' AND (from_id = ?2 OR to_id = ?2)`)
    .bind(hackathonId, studentId)

const takeDown = (db: D1Database, hackathonId: number, studentId: number) => [
  withdrawAsks(db, hackathonId, studentId),
  db.prepare('DELETE FROM hackathon_entries WHERE hackathon_id = ? AND student_id = ?').bind(hackathonId, studentId),
]

/** Not going to one after all. A team has to be left first, on purpose. */
export async function notGoing(db: D1Database, hackathonId: number, studentId: number): Promise<void> {
  const team = await db.prepare('SELECT 1 FROM team_members WHERE hackathon_id = ? AND student_id = ?').bind(hackathonId, studentId).first()
  if (team) throw new ApiError(409, 'Leave your team first.')
  await db.batch(takeDown(db, hackathonId, studentId))
}

/** Going to one, or a change to how. `looking` null goes by their profile's number. */
export async function goTo(db: D1Database, hackathonId: number, studentId: number, { looking, visible }: { looking: number | null; visible: boolean }): Promise<void> {
  await db
    .prepare(
      `INSERT INTO hackathon_entries (hackathon_id, student_id, looking, visible)
       SELECT id, ?2, MIN(?3, team_max - 1), ?4 FROM hackathons WHERE id = ?1
       ON CONFLICT (hackathon_id, student_id) DO UPDATE SET looking = excluded.looking, visible = excluded.visible, updated_at = ${NOW}`,
    )
    .bind(hackathonId, studentId, looking, visible ? 1 : 0)
    .run()
}

/**
 * The second step of setting up, and the page it can be changed on later: exactly these hackathons,
 * and how they go at one. `open` is every one on the site still to come: ones that are over keep
 * their cards. What they've set for a hackathon they were already going to stays.
 */
export async function savePlans(
  db: D1Database,
  studentId: number,
  plans: { hackathons: readonly number[]; pace: string; looking: number; wants: string },
  open: readonly { id: number; name: string }[],
): Promise<void> {
  const [entries, teams] = await Promise.all([
    db.prepare('SELECT hackathon_id AS id FROM hackathon_entries WHERE student_id = ?').bind(studentId).all<{ id: number }>(),
    db.prepare('SELECT hackathon_id AS id FROM team_members WHERE student_id = ?').bind(studentId).all<{ id: number }>(),
  ])
  if (plans.hackathons.some((id) => !open.some((row) => row.id === id))) throw new ApiError(404, 'One of those hackathons isn’t on the list any more. Reload and try again.')
  const dropped = open.filter(({ id }) => entries.results.some((row) => row.id === id) && !plans.hackathons.includes(id))
  const held = dropped.find(({ id }) => teams.results.some((row) => row.id === id))
  if (held) throw new ApiError(409, `You’re on a team for ${held.name}. Leave it first.`)
  await db.batch([
    db
      .prepare(`UPDATE students SET pace = ?, looking = ?, wants = ?, planned_at = COALESCE(planned_at, ${NOW}), updated_at = ${NOW} WHERE id = ?`)
      .bind(plans.pace, plans.looking, plans.wants, studentId),
    ...dropped.flatMap(({ id }) => takeDown(db, id, studentId)),
    ...plans.hackathons.map((id) => db.prepare('INSERT INTO hackathon_entries (hackathon_id, student_id) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(id, studentId)),
  ])
}
