import { Hono, type Context } from 'hono'
import { RESOURCE_SPECS, type Hackathon, type ProtoEvent } from '../../shared/api'
import {
  applicationInput,
  confirmInput,
  entryInput,
  partInput,
  planInput,
  removeInput,
  requestInput,
  studentProfileInput,
  taskInput,
  taskPatch,
  type Entry,
  type HackathonHomeData,
  type HomeData,
  type HomeEvent,
  type IncomingRequest,
} from '../../shared/home'
import { prepNightFor, teamSpots, type Application, type Goal } from '../../shared/match'
import { slugOf } from '../../shared/slug'
import { PUBLIC_ROWS, rowToItem, type DbRow } from '../lib/content'
import { bostonToday } from '../lib/dates'
import { ApiError, bodyFields, idParam, readBody } from '../lib/http'
import { destroyStudentSession } from '../lib/student'
import { PHOTO_MAX_BYTES, PHOTO_SQL, readPhoto, removePhoto, savePhoto } from '../lib/studentPhotos'
import { sendTeamMail } from '../lib/teamMail'
import { accept, answer, ask, SHOWN_SQL, directory, leave, leaveAll, listOf, removeTeammate, requireTeam, savePlan, teamFor } from '../lib/teams'
import type { AppEnv } from '../types'

// The student home: a signed-in student's profile, their card at each hackathon, who else is going,
// the asks between them and the team that comes of it. requireStudent (index.ts) guards every route
// and sets c.var.student. The rules for pairing are lib/teams.ts; this is the plumbing.

const app = new Hono<AppEnv>()

const NOW = `datetime('now')`
const origin = (c: Context<AppEnv>) => new URL(c.req.url).origin

/** Asks are counted per student, not per address: a whole build night shares one. */
async function limitStudent(c: Context<AppEnv>) {
  const { success } = await c.env.FORM_LIMITER.limit({ key: `home:${c.var.student.id}` })
  if (!success) throw new ApiError(429, 'That’s a lot at once. Wait a minute and try again.')
}

// ---- What's on -----------------------------------------------------------------------------------

/** Hackathons that haven't ended, soonest first. */
async function upcomingHackathons(db: D1Database): Promise<Hackathon[]> {
  const { results } = await db
    .prepare(`SELECT * FROM hackathons WHERE ${PUBLIC_ROWS} AND ends >= ? ORDER BY starts, id`)
    .bind(bostonToday())
    .all<DbRow>()
  return results.map((row) => rowToItem(RESOURCE_SPECS.hackathons, row) as unknown as Hackathon)
}

/** Events still to come that anyone can go to, soonest first, with whether this student has RSVP'd. */
async function upcomingEvents(db: D1Database, email: string): Promise<HomeEvent[]> {
  const { results } = await db
    .prepare(
      `SELECT *, EXISTS (SELECT 1 FROM rsvps WHERE rsvps.event_id = events.id AND rsvps.email = ?) AS going
       FROM events WHERE ${PUBLIC_ROWS} AND invite_only = 0 AND date >= ? ORDER BY date, id`,
    )
    .bind(email, bostonToday())
    .all<DbRow>()
  return results.map((row) => {
    const event = rowToItem(RESOURCE_SPECS.events, row) as unknown as ProtoEvent
    const { id, kind, title, date, time, place, text, registerUrl, photo, agenda, placeholder } = event
    return { id, kind, title, date, time, place, text, registerUrl, photo, agenda, placeholder, going: row.going === 1 }
  })
}

interface EntryRow {
  goal: Goal
  building: string
  why: string
  wants: string
  looking: number
  visible: number
  application: Application
}

const toEntry = (row: EntryRow): Entry => ({
  goal: row.goal,
  building: row.building,
  why: row.why,
  wants: row.wants,
  looking: row.looking,
  visible: row.visible === 1,
  application: row.application,
})

/** The hackathon, if it's on the site and hasn't ended. Cards, asks and teams stop when it's over. */
async function openHackathon(c: Context<AppEnv>, id: number): Promise<{ id: number; name: string; team_max: number }> {
  const row = await c.env.DB.prepare(`SELECT id, name, team_max FROM hackathons WHERE id = ? AND ${PUBLIC_ROWS} AND ends >= ?`)
    .bind(id, bostonToday())
    .first<{ id: number; name: string; team_max: number }>()
  if (!row) throw new ApiError(404, 'That hackathon isn’t on the list.')
  return row
}

app.get('/api/home', async (c) => {
  const { DB } = c.env
  const me = c.var.student
  const [hackathons, events, counts, entries, teams, requests] = await Promise.all([
    upcomingHackathons(DB),
    upcomingEvents(DB, me.email),
    DB.prepare(
      `SELECT e.hackathon_id, COUNT(*) AS people,
         SUM(CASE WHEN t.id IS NULL THEN e.looking > 0
             ELSE (SELECT COUNT(*) FROM team_members x WHERE x.team_id = t.id) < t.size_goal END) AS looking
       FROM hackathon_entries e
       LEFT JOIN team_members m ON m.hackathon_id = e.hackathon_id AND m.student_id = e.student_id
       LEFT JOIN teams t ON t.id = m.team_id
       WHERE ${SHOWN_SQL} AND e.student_id <> ? GROUP BY e.hackathon_id`,
    )
      .bind(me.id)
      .all<{ hackathon_id: number; people: number; looking: number }>(),
    DB.prepare('SELECT * FROM hackathon_entries WHERE student_id = ?').bind(me.id).all<EntryRow & { hackathon_id: number }>(),
    DB.prepare(
      `SELECT t.hackathon_id, t.name, t.size_goal, s.id, s.name AS member, s.brings, ${PHOTO_SQL}, s.show_photo, x.confirmed FROM team_members m
       JOIN teams t ON t.id = m.team_id JOIN team_members x ON x.team_id = t.id JOIN students s ON s.id = x.student_id
       WHERE m.student_id = ? ORDER BY x.joined_at, s.id`,
    )
      .bind(me.id)
      .all<{ hackathon_id: number; name: string; size_goal: number; id: number; member: string; brings: string; avatar_url: string | null; show_photo: number; confirmed: number }>(),
    DB.prepare(
      `SELECT r.id, r.note, r.hackathon_id, h.name AS hackathon, s.id AS from_id, s.name, ${PHOTO_SQL}, s.show_photo, s.year, s.major, e.goal
       FROM team_requests r JOIN hackathons h ON h.id = r.hackathon_id JOIN students s ON s.id = r.from_id
       LEFT JOIN hackathon_entries e ON e.hackathon_id = r.hackathon_id AND e.student_id = r.from_id
       WHERE r.to_id = ? AND r.status = 'pending' AND h.published = 1 AND h.ends >= ? ORDER BY r.created_at, r.id`,
    )
      .bind(me.id, bostonToday())
      .all<{ id: number; note: string; hackathon_id: number; hackathon: string; from_id: number; name: string; avatar_url: string | null; show_photo: number; year: string; major: string; goal: Goal | null }>(),
  ])

  const data: HomeData = {
    me,
    events,
    requests: requests.results.map(
      (row): IncomingRequest => ({
        id: row.id,
        hackathon: { id: row.hackathon_id, name: row.hackathon },
        from: { id: row.from_id, name: row.name, photo: row.show_photo ? row.avatar_url : null, year: row.year, major: row.major, goal: row.goal },
        note: row.note,
      }),
    ),
    hackathons: hackathons.map((hackathon) => {
      const count = counts.results.find((row) => row.hackathon_id === hackathon.id)
      const entry = entries.results.find((row) => row.hackathon_id === hackathon.id)
      const team = teams.results.filter((row) => row.hackathon_id === hackathon.id)
      return {
        hackathon,
        people: count?.people ?? 0,
        looking: count?.looking ?? 0,
        entry: entry ? toEntry(entry) : null,
        team: team.length
          ? {
              name: team[0].name,
              members: team.map((row) => ({ id: row.id, name: row.member, photo: row.show_photo ? row.avatar_url : null, brings: listOf(row.brings) })),
              confirmed: team.filter((row) => row.confirmed).length,
              sizeGoal: team[0].size_goal,
            }
          : null,
        prep: prepNightFor(hackathon, events),
      }
    }),
  }
  return c.json(data)
})

// ---- You -----------------------------------------------------------------------------------------

app.put('/api/home/profile', async (c) => {
  const input = await readBody(c, studentProfileInput)
  await c.env.DB.prepare(
    `UPDATE students SET name = ?, year = ?, major = ?, pronouns = ?, bio = ?, icebreaker = ?, answer = ?, skills = ?, brings = ?, discord = ?, linkedin = ?, github = ?, show_photo = ?,
       updated_at = ${NOW} WHERE id = ?`,
  )
    .bind(
      input.name,
      input.year,
      input.major,
      input.pronouns,
      input.bio,
      // A line nobody finished isn't kept.
      input.answer ? input.icebreaker : '',
      input.icebreaker ? input.answer : '',
      JSON.stringify(input.skills),
      JSON.stringify(input.brings),
      input.discord,
      input.linkedin,
      input.github,
      input.showPhoto ? 1 : 0,
      c.var.student.id,
    )
    .run()
  return c.body(null, 204)
})

// Their photo, a multipart form with the picture as `file`. The page has already cut it down.
app.put('/api/home/photo', async (c) => {
  await limitStudent(c)
  const tooBig = 'That photo is too big. Try another one.'
  if (Number(c.req.header('Content-Length') ?? 0) > PHOTO_MAX_BYTES + 16 * 1024) {
    await c.req.raw.body?.cancel().catch(() => {})
    throw new ApiError(413, tooBig)
  }
  const file = (await bodyFields(c))?.file
  if (!(file instanceof File) || file.size === 0) throw new ApiError(400, 'Choose a photo to upload.')
  if (file.size > PHOTO_MAX_BYTES) throw new ApiError(413, tooBig)
  if (!(await savePhoto(c.env.DB, c.var.student.id, new Uint8Array(await file.arrayBuffer())))) throw new ApiError(415, 'That isn’t a JPEG, PNG or WebP picture.')
  return c.body(null, 204)
})

app.delete('/api/home/photo', async (c) => {
  await removePhoto(c.env.DB, c.var.student.id)
  return c.body(null, 204)
})

// Signed-in students only, like everything here, so it's kept in their own browser and nowhere between.
app.get('/api/home/photos/:key', async (c) => {
  const photo = await readPhoto(c.env.DB, c.req.param('key'))
  if (!photo) throw new ApiError(404, 'Not found.')
  return c.body(photo.bytes, 200, {
    'Content-Type': photo.type,
    'Cache-Control': 'private, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  })
})

// Everything they put here goes with them: profile, cards, asks, team places and sessions.
app.delete('/api/home/account', async (c) => {
  await leaveAll(c.env.DB, c.var.student.id)
  await c.env.DB.prepare('DELETE FROM students WHERE id = ?').bind(c.var.student.id).run()
  await destroyStudentSession(c)
  return c.body(null, 204)
})

// ---- One hackathon -------------------------------------------------------------------------------

app.get('/api/home/hackathons/:slug', async (c) => {
  const me = c.var.student
  const slug = c.req.param('slug')
  // By name; a name isn't unique from one year to the next, and the soonest one is the one meant.
  const hackathons = await upcomingHackathons(c.env.DB)
  const hackathon = hackathons.find((item) => slugOf(item.name) === slug)
  if (!hackathon) throw new ApiError(404, 'That hackathon isn’t on the list.')
  const [events, entries, teams, team, people] = await Promise.all([
    upcomingEvents(c.env.DB, me.email),
    c.env.DB.prepare('SELECT * FROM hackathon_entries WHERE student_id = ?').bind(me.id).all<EntryRow & { hackathon_id: number }>(),
    c.env.DB.prepare(
      `SELECT m.hackathon_id, t.size_goal AS goal, (SELECT COUNT(*) FROM team_members x WHERE x.team_id = t.id) AS members
       FROM team_members m JOIN teams t ON t.id = m.team_id WHERE m.student_id = ?`,
    )
      .bind(me.id)
      .all<{ hackathon_id: number; goal: number; members: number }>(),
    teamFor(c.env.DB, hackathon.id, me.id),
    directory(c.env.DB, hackathon.id, me.id),
  ])
  const entryAt = (id: number) => entries.results.find((row) => row.hackathon_id === id)
  const entry = entryAt(hackathon.id)
  const mine = hackathons.flatMap((item) => {
    const card = entryAt(item.id)
    if (!card) return []
    const on = teams.results.find((row) => row.hackathon_id === item.id)
    return {
      id: item.id,
      name: item.name,
      application: card.application,
      prep: prepNightFor(item, events),
      team: teamSpots(on ? { members: on.members, goal: on.goal } : null, card.looking),
    }
  })
  const data: HackathonHomeData = { me, hackathon, prep: prepNightFor(hackathon, events), mine, entry: entry ? toEntry(entry) : null, team, people }
  return c.json(data)
})

app.put('/api/home/hackathons/:id/entry', async (c) => {
  const hackathon = await openHackathon(c, idParam(c))
  if (!c.var.student.ready) throw new ApiError(409, 'Fill in your profile first.')
  const input = await readBody(c, entryInput)
  await c.env.DB.prepare(
    `INSERT INTO hackathon_entries (hackathon_id, student_id, goal, building, why, wants, looking, visible) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (hackathon_id, student_id) DO UPDATE SET goal = excluded.goal,
       building = excluded.building, why = excluded.why, wants = excluded.wants, looking = excluded.looking, visible = excluded.visible, updated_at = ${NOW}`,
  )
    .bind(
      hackathon.id,
      c.var.student.id,
      input.goal,
      input.building,
      input.why,
      input.wants,
      Math.min(input.looking, hackathon.team_max - 1),
      input.visible ? 1 : 0,
    )
    .run()
  return c.body(null, 204)
})

// Theirs to keep up to date: the hackathon answers them, not us. Nobody else is shown it.
app.put('/api/home/hackathons/:id/application', async (c) => {
  const { application } = await readBody(c, applicationInput)
  const { meta } = await c.env.DB.prepare(`UPDATE hackathon_entries SET application = ?, updated_at = ${NOW} WHERE hackathon_id = ? AND student_id = ?`)
    .bind(application, idParam(c), c.var.student.id)
    .run()
  if (!meta.changes) throw new ApiError(409, 'Add your card for this hackathon first.')
  return c.body(null, 204)
})

// Not going after all: the card and every open ask go. A team has to be left first, on purpose.
app.delete('/api/home/hackathons/:id/entry', async (c) => {
  const id = idParam(c)
  const me = c.var.student.id
  if (await teamFor(c.env.DB, id, me)) throw new ApiError(409, 'Leave your team first.')
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE team_requests SET status = 'withdrawn', answered_at = ${NOW} WHERE hackathon_id = ?1 AND status = 'pending' AND (from_id = ?2 OR to_id = ?2)`,
    ).bind(id, me),
    c.env.DB.prepare('DELETE FROM hackathon_entries WHERE hackathon_id = ? AND student_id = ?').bind(id, me),
  ])
  return c.body(null, 204)
})

// ---- Asking and answering ------------------------------------------------------------------------

const hackathonPath = (name: string) => `/home/hackathons/${slugOf(name)}`

async function person(db: D1Database, id: number) {
  return db.prepare('SELECT name, email FROM students WHERE id = ?').bind(id).first<{ name: string; email: string }>()
}

/** Tell a team who just joined: the person who asked hears it's a yes, the rest hear there's someone new. */
async function mailJoined(c: Context<AppEnv>, teamId: number, answerer: number, name: string) {
  const { results } = await c.env.DB.prepare(
    'SELECT s.id, s.name, s.email FROM team_members m JOIN students s ON s.id = m.student_id WHERE m.team_id = ? ORDER BY m.joined_at, s.id',
  )
    .bind(teamId)
    .all<{ id: number; name: string; email: string }>()
  const others = results.filter((member) => member.id !== answerer)
  await sendTeamMail(c.env, origin(c), others, `You have a team for ${name}`, [
    'Your team just grew',
    `On your team for ${name}: ${results.map((member) => member.name).join(', ')}.`,
    `How to reach each other: ${origin(c)}${hackathonPath(name)}`,
  ])
}

app.post('/api/home/hackathons/:id/requests', async (c) => {
  await limitStudent(c)
  const hackathon = await openHackathon(c, idParam(c))
  const me = c.var.student
  const input = await readBody(c, requestInput)
  const result = await ask(c.env.DB, { hackathonId: hackathon.id, from: me.id, to: input.to, note: input.note })
  if (result.kind === 'teamed') c.executionCtx.waitUntil(mailJoined(c, result.teamId, me.id, hackathon.name))
  else {
    const to = await person(c.env.DB, input.to)
    if (to) {
      c.executionCtx.waitUntil(
        sendTeamMail(c.env, origin(c), [to], `${me.name} wants to team up for ${hackathon.name}`, [
          `${me.name} wants to team up`,
          `${me.name} (${[me.year, me.major].filter(Boolean).join(', ')}) asked you to be on a team for ${hackathon.name}.`,
          `See their card and say yes or not this time: ${origin(c)}/home/inbox`,
        ]),
      )
    }
  }
  return c.json(result, 201)
})

app.post('/api/home/requests/:id/accept', async (c) => {
  const me = c.var.student
  const { teamId, hackathonId } = await accept(c.env.DB, idParam(c), me.id)
  const hackathon = await c.env.DB.prepare('SELECT name FROM hackathons WHERE id = ?').bind(hackathonId).first<{ name: string }>()
  if (hackathon) c.executionCtx.waitUntil(mailJoined(c, teamId, me.id, hackathon.name))
  return c.json({ teamId })
})

app.post('/api/home/requests/:id/decline', async (c) => {
  await answer(c.env.DB, idParam(c), c.var.student.id, 'declined')
  return c.body(null, 204)
})

app.post('/api/home/requests/:id/withdraw', async (c) => {
  await answer(c.env.DB, idParam(c), c.var.student.id, 'withdrawn')
  return c.body(null, 204)
})

// ---- The team ------------------------------------------------------------------------------------

app.put('/api/home/teams/:id', async (c) => {
  await savePlan(c.env.DB, idParam(c), c.var.student.id, await readBody(c, planInput))
  return c.body(null, 204)
})

app.put('/api/home/teams/:id/part', async (c) => {
  const { part } = await readBody(c, partInput)
  const { meta } = await c.env.DB.prepare('UPDATE team_members SET part = ? WHERE team_id = ? AND student_id = ?').bind(part, idParam(c), c.var.student.id).run()
  if (!meta.changes) throw new ApiError(404, 'Not found.')
  return c.body(null, 204)
})

app.put('/api/home/teams/:id/confirm', async (c) => {
  const { confirmed } = await readBody(c, confirmInput)
  const id = idParam(c)
  await requireTeam(c.env.DB, id, c.var.student.id)
  await c.env.DB.prepare('UPDATE team_members SET confirmed = ? WHERE team_id = ? AND student_id = ?').bind(confirmed ? 1 : 0, id, c.var.student.id).run()
  return c.body(null, 204)
})

/** Who else is on a team and what it's for, read before the change that might end it. */
async function teamContext(c: Context<AppEnv>, id: number) {
  const { hackathonId } = await requireTeam(c.env.DB, id, c.var.student.id)
  const [hackathon, members] = await Promise.all([
    c.env.DB.prepare('SELECT name FROM hackathons WHERE id = ?').bind(hackathonId).first<{ name: string }>(),
    c.env.DB.prepare('SELECT s.id, s.name, s.email FROM team_members m JOIN students s ON s.id = m.student_id WHERE m.team_id = ?')
      .bind(id)
      .all<{ id: number; name: string; email: string }>(),
  ])
  return { name: hackathon?.name ?? 'the hackathon', members: members.results }
}

app.post('/api/home/teams/:id/leave', async (c) => {
  const id = idParam(c)
  const me = c.var.student
  const { name, members } = await teamContext(c, id)
  await leave(c.env.DB, id, me.id)
  const others = members.filter((member) => member.id !== me.id)
  c.executionCtx.waitUntil(
    sendTeamMail(c.env, origin(c), others, `${me.name} left your team for ${name}`, [
      `${me.name} left your team`,
      others.length > 1
        ? 'The rest of you are still on it.'
        : 'That leaves only you, so the team has ended. Your card is still in the directory.',
      `Who else is looking: ${origin(c)}${hackathonPath(name)}`,
    ]),
  )
  return c.body(null, 204)
})

app.post('/api/home/teams/:id/remove', async (c) => {
  const id = idParam(c)
  const { student } = await readBody(c, removeInput)
  const { name, members } = await teamContext(c, id)
  await removeTeammate(c.env.DB, id, c.var.student.id, student)
  c.executionCtx.waitUntil(
    sendTeamMail(c.env, origin(c), members.filter((member) => member.id === student), `You’re off a team for ${name}`, [
      'Your team went on without you',
      `Your team for ${name} took you off, because you hadn’t confirmed yet. Your card is still in the directory.`,
      `Who else is looking: ${origin(c)}${hackathonPath(name)}`,
    ]),
  )
  return c.body(null, 204)
})

const MAX_TASKS = 60

/** A task's owner has to be on its team. */
async function checkOwner(db: D1Database, teamId: number, owner: number | null | undefined) {
  if (owner == null) return
  const row = await db.prepare('SELECT 1 FROM team_members WHERE team_id = ? AND student_id = ?').bind(teamId, owner).first()
  if (!row) throw new ApiError(400, 'Pick someone on the team.', { owner: 'Pick someone on the team.' })
}

app.post('/api/home/teams/:id/tasks', async (c) => {
  const id = idParam(c)
  await requireTeam(c.env.DB, id, c.var.student.id)
  const input = await readBody(c, taskInput)
  await checkOwner(c.env.DB, id, input.owner)
  const { meta } = await c.env.DB.prepare(
    'INSERT INTO team_tasks (team_id, text, owner_id) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM team_tasks WHERE team_id = ?1) < ?4',
  )
    .bind(id, input.text, input.owner, MAX_TASKS)
    .run()
  if (!meta.changes) throw new ApiError(409, `A team can keep ${MAX_TASKS} to-dos. Clear some first.`)
  return c.body(null, 204)
})

app.patch('/api/home/teams/:id/tasks/:task', async (c) => {
  const id = idParam(c)
  await requireTeam(c.env.DB, id, c.var.student.id)
  const input = await readBody(c, taskPatch)
  await checkOwner(c.env.DB, id, input.owner)
  const { meta } = await c.env.DB.prepare(
    'UPDATE team_tasks SET done = COALESCE(?, done), owner_id = CASE WHEN ? THEN ? ELSE owner_id END WHERE id = ? AND team_id = ?',
  )
    .bind(input.done === undefined ? null : input.done ? 1 : 0, input.owner === undefined ? 0 : 1, input.owner ?? null, idParam(c, 'task'), id)
    .run()
  if (!meta.changes) throw new ApiError(404, 'Not found.')
  return c.body(null, 204)
})

app.delete('/api/home/teams/:id/tasks/:task', async (c) => {
  const id = idParam(c)
  await requireTeam(c.env.DB, id, c.var.student.id)
  await c.env.DB.prepare('DELETE FROM team_tasks WHERE id = ? AND team_id = ?').bind(idParam(c, 'task'), id).run()
  return c.body(null, 204)
})

export default app
