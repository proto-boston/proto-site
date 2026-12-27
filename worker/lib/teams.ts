// How two students become a team, and how a team changes. A team only ever comes from one person
// asking and the other saying yes. Each write is one D1 batch (a transaction), and the schema holds
// the line when two happen at once: one team per person per hackathon, one team per request.
//
// Imports carry their .ts extension so `npm test` can load this file straight from Node.

import type { Person, Standing, Team } from '../../shared/home.ts'
import type { Goal, Prompt } from '../../shared/match.ts'
import { PHOTO_SQL } from './studentPhotos.ts'
import { ApiError } from './http.ts'

/** The most asks one person can have waiting at one hackathon, so nobody asks the whole room. */
export const MAX_OPEN_REQUESTS = 12

/** A JSON list column. A hand-edited row with bad JSON reads as empty. */
export function listOf(value: unknown): string[] {
  try {
    const parsed: unknown = JSON.parse(String(value))
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

/**
 * For a query on `hackathon_entries e`: whether the directory shows this card. Off when they've hidden
 * it, and when the hackathon turned them down, so nobody plans on someone who can't go.
 */
export const SHOWN_SQL = `(e.visible AND e.application <> 'rejected')`

/** Where one person stands at one hackathon: their card, and their team if they have one. */
interface Place {
  looking: number
  visible: number
  team_id: number | null
  size: number
  size_goal: number | null
}

async function placeOf(db: D1Database, hackathonId: number, studentId: number): Promise<Place | null> {
  return db
    .prepare(
      `SELECT e.looking, ${SHOWN_SQL} AS visible, t.id AS team_id, t.size_goal,
         (SELECT COUNT(*) FROM team_members x WHERE x.team_id = t.id) AS size
       FROM hackathon_entries e
       LEFT JOIN team_members m ON m.hackathon_id = e.hackathon_id AND m.student_id = e.student_id
       LEFT JOIN teams t ON t.id = m.team_id
       WHERE e.hackathon_id = ? AND e.student_id = ?`,
    )
    .bind(hackathonId, studentId)
    .first<Place>()
}

const roomOf = (place: Place) => (place.team_id === null ? place.looking : Math.max(0, (place.size_goal ?? 0) - place.size))

const BOTH_TEAMED = 'You’re both on teams already. One of you has to leave theirs first.'
const TEAM_FULL = 'That team is full now.'

interface RequestRow {
  id: number
  hackathon_id: number
  from_id: number
  to_id: number
  status: string
}

export type AskResult = { kind: 'sent'; requestId: number } | { kind: 'teamed'; teamId: number }

/**
 * Ask someone to team up. If they've already asked you, that's a yes from both sides, so it makes
 * the team there and then.
 */
export async function ask(db: D1Database, input: { hackathonId: number; from: number; to: number; note: string }): Promise<AskResult> {
  const { hackathonId, from, to, note } = input
  if (from === to) throw new ApiError(400, 'That’s you.')
  const [mine, theirs] = await Promise.all([placeOf(db, hackathonId, from), placeOf(db, hackathonId, to)])
  if (!mine) throw new ApiError(409, 'Add your card for this hackathon first, so they can see who’s asking.')

  const theirAsk = await db
    .prepare(`SELECT id FROM team_requests WHERE hackathon_id = ? AND from_id = ? AND to_id = ? AND status = 'pending'`)
    .bind(hackathonId, to, from)
    .first<{ id: number }>()
  if (theirAsk) return { kind: 'teamed', teamId: (await accept(db, theirAsk.id, from)).teamId }

  if (!theirs || !theirs.visible) throw new ApiError(404, 'They’re not in this directory any more.')
  if (mine.team_id !== null && theirs.team_id !== null) {
    throw new ApiError(409, mine.team_id === theirs.team_id ? 'You’re already on a team together.' : BOTH_TEAMED)
  }
  if (mine.team_id !== null && roomOf(mine) === 0) throw new ApiError(409, 'Your team is full. Make it bigger on your team page first.')
  if (roomOf(theirs) === 0) throw new ApiError(409, 'They’re not looking for anyone else right now.')

  const past = await db
    .prepare(
      `SELECT SUM(from_id = ?1 AND to_id = ?2 AND status = 'pending') AS waiting,
              SUM(from_id = ?1 AND to_id = ?2 AND status = 'declined') AS declined,
              SUM(from_id = ?1 AND status = 'pending') AS open
       FROM team_requests WHERE hackathon_id = ?3`,
    )
    .bind(from, to, hackathonId)
    .first<{ waiting: number | null; declined: number | null; open: number | null }>()
  if (past?.waiting) throw new ApiError(409, 'You’ve already asked them.')
  // A no stands for that hackathon. They can still ask you.
  if (past?.declined) throw new ApiError(409, 'They said not this time. They can still ask you.')
  if ((past?.open ?? 0) >= MAX_OPEN_REQUESTS) {
    throw new ApiError(409, `You have ${MAX_OPEN_REQUESTS} asks waiting. Take one back before you send another.`)
  }

  const row = await db
    .prepare(`INSERT INTO team_requests (hackathon_id, from_id, to_id, note) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING id`)
    .bind(hackathonId, from, to, note)
    .first<{ id: number }>()
  if (!row) throw new ApiError(409, 'You’ve already asked them.')
  return { kind: 'sent', requestId: row.id }
}

async function openRequest(db: D1Database, id: number): Promise<RequestRow> {
  const row = await db.prepare('SELECT id, hackathon_id, from_id, to_id, status FROM team_requests WHERE id = ?').bind(id).first<RequestRow>()
  if (!row) throw new ApiError(404, 'Not found.')
  return row
}

/**
 * Close what can't be answered any more: asks to or from a team that's now full, and asks between
 * two people who each have a team.
 */
const closeStale = (db: D1Database, hackathonId: number) =>
  db
    .prepare(
      `UPDATE team_requests SET status = 'closed', answered_at = datetime('now')
       WHERE hackathon_id = ?1 AND status = 'pending' AND (
         (from_id IN (SELECT student_id FROM team_members WHERE hackathon_id = ?1)
           AND to_id IN (SELECT student_id FROM team_members WHERE hackathon_id = ?1))
         OR EXISTS (
           SELECT 1 FROM team_members m JOIN teams t ON t.id = m.team_id
           WHERE m.hackathon_id = ?1 AND m.student_id IN (from_id, to_id)
             AND (SELECT COUNT(*) FROM team_members x WHERE x.team_id = t.id) >= t.size_goal))`,
    )
    .bind(hackathonId)

/**
 * Say yes to an ask. With no team on either side it makes one; with one, the other person joins it.
 * Everyone's confirmation is cleared, since the roster they said yes to has changed.
 */
export async function accept(db: D1Database, requestId: number, studentId: number): Promise<{ teamId: number; hackathonId: number; joined: number[] }> {
  const request = await openRequest(db, requestId)
  if (request.to_id !== studentId) throw new ApiError(404, 'Not found.')
  if (request.status !== 'pending') throw new ApiError(409, 'This one isn’t open any more.')
  const { hackathon_id: hackathonId, from_id: from, to_id: to } = request

  const [asker, answerer] = await Promise.all([placeOf(db, hackathonId, from), placeOf(db, hackathonId, to)])
  if (!asker) throw new ApiError(409, 'They’re not going to this one any more.')
  if (!answerer) throw new ApiError(409, 'Add your card for this hackathon first.')
  if (asker.team_id !== null && answerer.team_id !== null) {
    if (asker.team_id !== answerer.team_id) throw new ApiError(409, BOTH_TEAMED)
  }

  const accepted = (condition: string, ...params: number[]) =>
    db
      .prepare(`UPDATE team_requests SET status = 'accepted', answered_at = datetime('now') WHERE id = ? AND status = 'pending' AND ${condition}`)
      .bind(requestId, ...params)

  try {
    const teamId = asker.team_id ?? answerer.team_id
    if (teamId !== null) {
      const joiner = asker.team_id === null ? from : to
      const [inserted] = await db.batch<{ student_id: number }>([
        db
          .prepare(
            `INSERT INTO team_members (team_id, student_id, hackathon_id)
             SELECT t.id, ?2, t.hackathon_id FROM teams t
             WHERE t.id = ?1 AND (SELECT COUNT(*) FROM team_members x WHERE x.team_id = t.id) < t.size_goal
             RETURNING student_id`,
          )
          .bind(teamId, joiner),
        db
          .prepare(
            `UPDATE team_members SET confirmed = 0 WHERE team_id = ?1
             AND EXISTS (SELECT 1 FROM team_members x WHERE x.team_id = ?1 AND x.student_id = ?2)`,
          )
          .bind(teamId, joiner),
        accepted('EXISTS (SELECT 1 FROM team_members WHERE team_id = ? AND student_id = ?)', teamId, joiner),
        closeStale(db, hackathonId),
      ])
      if (inserted.results.length === 0) throw new ApiError(409, TEAM_FULL)
      return { teamId, hackathonId, joined: [joiner] }
    }

    const [, , , , found] = await db.batch<{ id: number }>([
      // As big as the keener of the two wants, inside the hackathon's own limit.
      db
        .prepare(
          `INSERT INTO teams (hackathon_id, request_id, size_goal)
           SELECT id, ?2, MIN(team_max, MAX(2, 1 + ?3)) FROM hackathons WHERE id = ?1`,
        )
        .bind(hackathonId, requestId, Math.max(asker.looking, answerer.looking)),
      db
        .prepare(
          `INSERT INTO team_members (team_id, student_id, hackathon_id)
           SELECT t.id, s.id, t.hackathon_id FROM teams t JOIN students s ON s.id IN (?2, ?3) WHERE t.request_id = ?1`,
        )
        .bind(requestId, from, to),
      accepted('1 = 1'),
      closeStale(db, hackathonId),
      db.prepare('SELECT id FROM teams WHERE request_id = ?').bind(requestId),
    ])
    return { teamId: found.results[0].id, hackathonId, joined: [from, to] }
  } catch (error) {
    // A UNIQUE constraint: one of them joined another team between the read and the write.
    if (error instanceof Error && /UNIQUE constraint/i.test(error.message)) throw new ApiError(409, 'One of you just joined a team. Reload to see where things stand.')
    throw error
  }
}

/** Say no to an ask, or take back your own. */
export async function answer(db: D1Database, requestId: number, studentId: number, status: 'declined' | 'withdrawn'): Promise<void> {
  const request = await openRequest(db, requestId)
  if (studentId !== (status === 'declined' ? request.to_id : request.from_id)) throw new ApiError(404, 'Not found.')
  const row = await db
    .prepare(`UPDATE team_requests SET status = ?, answered_at = datetime('now') WHERE id = ? AND status = 'pending' RETURNING id`)
    .bind(status, requestId)
    .first()
  if (!row) throw new ApiError(409, 'This one isn’t open any more.')
}

/** The team, for someone on it. Anyone else gets a 404, so a team's plan stays its own. */
export async function requireTeam(db: D1Database, teamId: number, studentId: number): Promise<{ hackathonId: number; size: number; teamMax: number }> {
  const row = await db
    .prepare(
      `SELECT t.hackathon_id, h.team_max, (SELECT COUNT(*) FROM team_members x WHERE x.team_id = t.id) AS size
       FROM teams t JOIN hackathons h ON h.id = t.hackathon_id
       JOIN team_members m ON m.team_id = t.id AND m.student_id = ?2
       WHERE t.id = ?1`,
    )
    .bind(teamId, studentId)
    .first<{ hackathon_id: number; team_max: number; size: number }>()
  if (!row) throw new ApiError(404, 'Not found.')
  return { hackathonId: row.hackathon_id, size: row.size, teamMax: row.team_max }
}

/** Save the plan. If it changed, everyone else has to say yes to it again. */
export async function savePlan(
  db: D1Database,
  teamId: number,
  studentId: number,
  plan: { name: string; idea: string; prizes: string[]; sizeGoal: number },
): Promise<void> {
  const { hackathonId, size, teamMax } = await requireTeam(db, teamId, studentId)
  if (plan.sizeGoal > teamMax) throw new ApiError(400, `Teams here can be up to ${teamMax} people.`, { sizeGoal: `Up to ${teamMax}` })
  if (plan.sizeGoal < size) throw new ApiError(400, `There are ${size} of you already.`, { sizeGoal: `At least ${size}` })
  const prizes = JSON.stringify(plan.prizes)
  await db.batch([
    db
      .prepare(
        `UPDATE team_members SET confirmed = 0 WHERE team_id = ?1 AND student_id <> ?2
         AND EXISTS (SELECT 1 FROM teams WHERE id = ?1 AND (idea <> ?3 OR prizes <> ?4))`,
      )
      .bind(teamId, studentId, plan.idea, prizes),
    db
      .prepare(`UPDATE teams SET name = ?, idea = ?, prizes = ?, size_goal = ?, updated_at = datetime('now') WHERE id = ?`)
      .bind(plan.name, plan.idea, prizes, plan.sizeGoal, teamId),
    closeStale(db, hackathonId),
  ])
}

/** Take someone off a team, clear the confirmations, and end the team when that leaves one person. */
const takeOff = (db: D1Database, teamId: number, studentId: number) => [
  db.prepare('DELETE FROM team_members WHERE team_id = ? AND student_id = ?').bind(teamId, studentId),
  db.prepare('UPDATE team_tasks SET owner_id = NULL WHERE team_id = ? AND owner_id = ?').bind(teamId, studentId),
  db.prepare('UPDATE team_members SET confirmed = 0 WHERE team_id = ?').bind(teamId),
  db.prepare('DELETE FROM teams WHERE id = ?1 AND (SELECT COUNT(*) FROM team_members WHERE team_id = ?1) < 2').bind(teamId),
]

export async function leave(db: D1Database, teamId: number, studentId: number): Promise<void> {
  await requireTeam(db, teamId, studentId)
  await db.batch(takeOff(db, teamId, studentId))
}

/**
 * Take a teammate off, which any member can do while that person hasn't confirmed: it's for someone
 * who went quiet. Once they've said they're in, only they can leave.
 */
export async function removeTeammate(db: D1Database, teamId: number, studentId: number, other: number): Promise<void> {
  await requireTeam(db, teamId, studentId)
  if (other === studentId) throw new ApiError(400, 'To go yourself, leave the team.')
  const member = await db.prepare('SELECT confirmed FROM team_members WHERE team_id = ? AND student_id = ?').bind(teamId, other).first<{ confirmed: number }>()
  if (!member) throw new ApiError(404, 'They’re not on this team.')
  if (member.confirmed) throw new ApiError(409, 'They’ve confirmed, so only they can leave.')
  await db.batch(takeOff(db, teamId, other))
}

/** Leave every team, before an account goes. */
export async function leaveAll(db: D1Database, studentId: number): Promise<void> {
  const { results } = await db.prepare('SELECT team_id FROM team_members WHERE student_id = ?').bind(studentId).all<{ team_id: number }>()
  if (results.length) await db.batch(results.flatMap((row) => takeOff(db, row.team_id, studentId)))
}

interface MemberRow {
  id: number
  name: string
  email: string
  avatar_url: string | null
  show_photo: number
  discord: string
  brings: string
  part: string
  confirmed: number
}

const photoOf = (row: { avatar_url: string | null; show_photo: number }) => (row.show_photo ? row.avatar_url : null)

/** Someone's team at a hackathon in full, teammates' emails included, or null. */
export async function teamFor(db: D1Database, hackathonId: number, studentId: number): Promise<Team | null> {
  const team = await db
    .prepare(
      `SELECT t.id, t.name, t.idea, t.prizes, t.size_goal FROM teams t
       JOIN team_members m ON m.team_id = t.id WHERE m.hackathon_id = ? AND m.student_id = ?`,
    )
    .bind(hackathonId, studentId)
    .first<{ id: number; name: string; idea: string; prizes: string; size_goal: number }>()
  if (!team) return null
  const [members, tasks] = await Promise.all([
    db
      .prepare(
        `SELECT s.id, s.name, s.email, ${PHOTO_SQL}, s.show_photo, s.discord, s.brings, m.part, m.confirmed
         FROM team_members m JOIN students s ON s.id = m.student_id WHERE m.team_id = ? ORDER BY m.joined_at, s.id`,
      )
      .bind(team.id)
      .all<MemberRow>(),
    db
      .prepare('SELECT id, text, owner_id, done FROM team_tasks WHERE team_id = ? ORDER BY id')
      .bind(team.id)
      .all<{ id: number; text: string; owner_id: number | null; done: number }>(),
  ])
  return {
    id: team.id,
    name: team.name,
    idea: team.idea,
    prizes: listOf(team.prizes),
    sizeGoal: team.size_goal,
    members: members.results.map((row) => ({
      id: row.id,
      name: row.name,
      photo: photoOf(row),
      email: row.email,
      discord: row.discord,
      brings: listOf(row.brings),
      part: row.part,
      confirmed: row.confirmed === 1,
    })),
    tasks: tasks.results.map((row) => ({ id: row.id, text: row.text, owner: row.owner_id, done: row.done === 1 })),
  }
}

interface PersonRow {
  id: number
  name: string
  avatar_url: string | null
  show_photo: number
  year: string
  major: string
  pronouns: string
  bio: string
  icebreaker: Prompt | ''
  answer: string
  skills: string
  brings: string
  discord: string
  linkedin: string
  github: string
  goal: Goal
  needs: string
  building: string
  why: string
  wants: string
  looking: number
  visible: number
  team_id: number | null
  size_goal: number | null
  size: number
}

/**
 * Everyone in a hackathon's directory but the person looking, with where the two stand. A hidden
 * card still shows to that person's teammates and to anyone they've got an ask open with. The email
 * isn't even selected, so it can't slip out.
 */
export async function directory(db: D1Database, hackathonId: number, studentId: number): Promise<Person[]> {
  const [people, asks, mine] = await Promise.all([
    db
      .prepare(
        `SELECT s.id, s.name, ${PHOTO_SQL}, s.show_photo, s.year, s.major, s.pronouns, s.bio, s.icebreaker, s.answer, s.skills, s.brings, s.discord, s.linkedin, s.github,
           e.goal, e.needs, e.building, e.why, e.wants, e.looking, ${SHOWN_SQL} AS visible, t.id AS team_id, t.size_goal,
           (SELECT COUNT(*) FROM team_members x WHERE x.team_id = t.id) AS size
         FROM hackathon_entries e JOIN students s ON s.id = e.student_id
         LEFT JOIN team_members m ON m.hackathon_id = e.hackathon_id AND m.student_id = e.student_id
         LEFT JOIN teams t ON t.id = m.team_id
         WHERE e.hackathon_id = ? AND e.student_id <> ? ORDER BY s.name, s.id`,
      )
      .bind(hackathonId, studentId)
      .all<PersonRow>(),
    db
      .prepare(
        `SELECT id, from_id, to_id, note, status FROM team_requests
         WHERE hackathon_id = ?1 AND (from_id = ?2 OR to_id = ?2) AND status IN ('pending', 'declined') ORDER BY id`,
      )
      .bind(hackathonId, studentId)
      .all<{ id: number; from_id: number; to_id: number; note: string; status: string }>(),
    db.prepare('SELECT team_id FROM team_members WHERE hackathon_id = ? AND student_id = ?').bind(hackathonId, studentId).first<{ team_id: number }>(),
  ])

  const standings = new Map<number, Standing>()
  for (const row of asks.results) {
    if (row.status === 'declined') {
      // Only the one who asked sees a no, and an ask that's still open says more than an old no.
      if (row.from_id === studentId && !standings.has(row.to_id)) standings.set(row.to_id, { state: 'declined' })
    } else if (row.to_id === studentId) standings.set(row.from_id, { state: 'received', requestId: row.id, note: row.note })
    else if (standings.get(row.to_id)?.state !== 'received') standings.set(row.to_id, { state: 'sent', requestId: row.id })
  }

  return people.results.flatMap((row): Person[] => {
    const teammate = mine !== null && row.team_id === mine.team_id
    const standing: Standing = teammate ? { state: 'teammate' } : (standings.get(row.id) ?? { state: 'none' })
    if (!row.visible && !['teammate', 'sent', 'received'].includes(standing.state)) return []
    return [
      {
        id: row.id,
        name: row.name,
        photo: photoOf(row),
        year: row.year,
        major: row.major,
        pronouns: row.pronouns,
        icebreaker: row.icebreaker,
        answer: row.answer,
        bio: row.bio,
        skills: listOf(row.skills),
        brings: listOf(row.brings),
        discord: row.discord,
        linkedin: row.linkedin,
        github: row.github,
        goal: row.goal,
        needs: listOf(row.needs),
        building: row.building,
        why: row.why,
        wants: row.wants,
        teamSize: row.team_id === null ? 1 : row.size,
        teammates: row.team_id === null ? [] : people.results.filter((other) => other.team_id === row.team_id && other.id !== row.id && other.visible).map((other) => other.name),
        room: roomOf(row),
        standing,
      },
    ]
  })
}
