import { Hono, type Context } from 'hono'
import { readInput } from '../../shared/announcements'
import { RESOURCE_SPECS, type Hackathon, type ProtoEvent } from '../../shared/api'
import {
  applicationInput,
  awardInput,
  confirmInput,
  devpostInput,
  entryInput,
  featureInput,
  partInput,
  planInput,
  paceInput,
  projectInput,
  publishInput,
  removeInput,
  againInput,
  requestInput,
  resultInput,
  socialInput,
  studentDraftInput,
  studentProfileInput,
  taskInput,
  taskPatch,
  type Entry,
  type HackathonHomeData,
  type HomeData,
  type HomeEvent,
  type IncomingRequest,
} from '../../shared/home'
import { MAX_PROJECTS, prepNightFor, type Application, type Pace } from '../../shared/match'
import { reportInput } from '../../shared/reports'
import { slugOf } from '../../shared/slug'
import { mailOf, markRead } from '../lib/announcements'
import { PUBLIC_ROWS, rowToItem, type DbRow } from '../lib/content'
import { bostonDay, bostonToday } from '../lib/dates'
import { ApiError, bodyFields, idParam, issuesOf, parseInput, readBody } from '../lib/http'
import { nameOf, pictureOf } from '../lib/linkPage'
import { goTo, notGoing, savePace } from '../lib/plans'
import { report } from '../lib/reports'
import { openResult, saveResult } from '../lib/results'
import { destroyStudentSession, requirePublished } from '../lib/student'
import { addOwnAward, connectDevpost, disconnectDevpost, feature, findHackathons, removeAward, takeProtoWins } from '../lib/studentDevpost'
import { addProject, PHOTO_MAX_BYTES, PHOTO_SQL, PROJECT_MAX_BYTES, readPhoto, removePhoto, removeProject, savePhoto, saveProject } from '../lib/studentPhotos'
import { listOf } from '../lib/studentProfile'
import { sendTeamMail } from '../lib/teamMail'
import { accept, answer, ask, askAgain, type AskResult, directory, leave, leaveAll, LOOKING_SQL, pastTeams, removeTeammate, requireTeam, savePlan, SHOWN_SQL, teamFor } from '../lib/teams'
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

/** The lookups a form makes as it's filled in, counted apart so they never stop it being sent. */
async function limitLookups(c: Context<AppEnv>) {
  const { success } = await c.env.FORM_LIMITER.limit({ key: `home-lookup:${c.var.student.id}` })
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
  hackathon_id: number
  looking: number
  own_looking: number
  visible: number
  application: Application
}

/** This student's cards, one for each hackathon they're going to. */
const entriesOf = (db: D1Database, studentId: number) =>
  db
    .prepare(
      `SELECT e.hackathon_id, ${LOOKING_SQL} AS looking, e.looking IS NOT NULL AS own_looking, e.visible, e.application
       FROM hackathon_entries e JOIN students s ON s.id = e.student_id WHERE e.student_id = ?`,
    )
    .bind(studentId)
    .all<EntryRow>()

const toEntry = (row: EntryRow): Entry => ({ looking: row.looking, ownLooking: row.own_looking === 1, visible: row.visible === 1, application: row.application })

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
  // A win the board has added since shows up by their next page. After the answer, so nobody waits for it.
  if (me.devpost) c.executionCtx.waitUntil(takeProtoWins(DB, me.id, me.devpost).catch((error) => console.warn('devpost: could not match wins:', error)))
  const [own, result, announcements, hackathons, events, counts, entries, teams, requests] = await Promise.all([
    DB.prepare('SELECT public FROM students WHERE id = ?').bind(me.id).first<{ public: number }>(),
    openResult(DB, me.id),
    mailOf(DB, me.id, bostonToday()),
    upcomingHackathons(DB),
    upcomingEvents(DB, me.email),
    DB.prepare(
      `SELECT e.hackathon_id, COUNT(*) AS people,
         SUM(CASE WHEN t.id IS NULL THEN ${LOOKING_SQL} > 0
             ELSE (SELECT COUNT(*) FROM team_members x WHERE x.team_id = t.id) < t.size_goal END) AS looking
       FROM hackathon_entries e JOIN students s ON s.id = e.student_id
       LEFT JOIN team_members m ON m.hackathon_id = e.hackathon_id AND m.student_id = e.student_id
       LEFT JOIN teams t ON t.id = m.team_id
       WHERE ${SHOWN_SQL} AND e.student_id <> ? GROUP BY e.hackathon_id`,
    )
      .bind(me.id)
      .all<{ hackathon_id: number; people: number; looking: number }>(),
    entriesOf(DB, me.id),
    DB.prepare(
      `SELECT t.hackathon_id, t.name, t.size_goal, s.id, s.name AS member, s.brings, ${PHOTO_SQL}, x.confirmed FROM team_members m
       JOIN teams t ON t.id = m.team_id JOIN team_members x ON x.team_id = t.id JOIN students s ON s.id = x.student_id
       WHERE m.student_id = ? ORDER BY x.joined_at, s.id`,
    )
      .bind(me.id)
      .all<{ hackathon_id: number; name: string; size_goal: number; id: number; member: string; brings: string; photo: string | null; confirmed: number }>(),
    DB.prepare(
      `SELECT r.id, r.note, r.created_at, r.hackathon_id, h.name AS hackathon, h.starts, h.ends, s.id AS from_id, s.name, ${PHOTO_SQL}, s.year, s.major, s.pace, s.brings,
         EXISTS (SELECT 1 FROM hackathon_entries e WHERE e.hackathon_id = r.hackathon_id AND e.student_id = r.to_id) AS going
       FROM team_requests r JOIN hackathons h ON h.id = r.hackathon_id JOIN students s ON s.id = r.from_id
       WHERE r.to_id = ? AND r.status = 'pending' AND h.published = 1 AND h.ends >= ? ORDER BY r.created_at DESC, r.id DESC`,
    )
      .bind(me.id, bostonToday())
      .all<{ id: number; note: string; created_at: string; hackathon_id: number; hackathon: string; starts: string; ends: string; from_id: number; name: string; photo: string | null; year: string; major: string; pace: Pace; brings: string; going: number }>(),
  ])

  const data: HomeData = {
    me,
    shown: own?.public !== 0,
    result,
    announcements,
    events,
    requests: requests.results.map(
      (row): IncomingRequest => ({
        id: row.id,
        hackathon: { id: row.hackathon_id, name: row.hackathon, starts: row.starts, ends: row.ends },
        from: { id: row.from_id, name: row.name, photo: row.photo, year: row.year, major: row.major, pace: row.pace, brings: listOf(row.brings) },
        note: row.note,
        day: bostonDay(row.created_at),
        going: row.going === 1,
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
              members: team.map((row) => ({ id: row.id, name: row.member, photo: row.photo, brings: listOf(row.brings) })),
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

/** They've closed the banner, or had these open in their mail. */
app.post('/api/home/announcements/read', async (c) => {
  const { ids } = await readBody(c, readInput)
  await markRead(c.env.DB, c.var.student.id, ids)
  return c.body(null, 204)
})

// ---- You -----------------------------------------------------------------------------------------

/**
 * Their profile. A draft may leave anything empty; publishing it, or saving one that's published
 * already, takes everything another student needs to see. Whatever's missing comes back at once.
 */
app.put('/api/home/profile', async (c) => {
  const me = c.var.student
  const { publish } = await readBody(c, publishInput)
  // One Proto took down is held to the same, so it's whole if it goes back up. Only Proto puts it there.
  const whole = publish || me.stage === 'published' || me.stage === 'down'
  const { data, error } = (whole ? studentProfileInput : studentDraftInput).safeParse(await bodyFields(c))
  const issues = { ...(whole && !me.photo && { photo: 'Upload a headshot' }), ...(error && issuesOf(error)) }
  if (!data || Object.keys(issues).length) throw new ApiError(400, whole ? 'Something’s missing above.' : 'Something above needs fixing.', issues)
  await c.env.DB.prepare(
    `UPDATE students SET name = ?, year = ?, major = ?, pronouns = ?, bio = ?, skills = ?, brings = ?, hopes = ?, discord = ?, instagram = ?, x = ?, linkedin = ?, github = ?,
       saved_at = COALESCE(saved_at, ${NOW}), published_at = ${publish && me.stage !== 'down' ? `COALESCE(published_at, ${NOW})` : 'published_at'}, updated_at = ${NOW} WHERE id = ?`,
  )
    .bind(
      data.name || me.name,
      data.year,
      data.major,
      data.pronouns,
      data.bio,
      JSON.stringify(data.skills),
      JSON.stringify(data.brings),
      data.hopes,
      data.discord,
      data.instagram,
      data.x,
      data.linkedin,
      data.github,
      me.id,
    )
    .run()
  return c.body(null, 204)
})

/** The second step of setting up: how they go at a hackathon. Which ones is said on Events. */
app.put('/api/home/pace', async (c) => {
  requirePublished(c.var.student)
  await savePace(c.env.DB, c.var.student.id, await readBody(c, paceInput))
  return c.body(null, 204)
})

app.put('/api/home/social', async (c) => {
  const { social } = await readBody(c, socialInput)
  await c.env.DB.prepare(`UPDATE students SET social = ?, updated_at = ${NOW} WHERE id = ?`).bind(social, c.var.student.id).run()
  return c.body(null, 204)
})

// ---- Pictures: their headshot, and what they've made ------------------------------------------------

const TOO_BIG = 'That picture is too big. Try another one.'

/** A multipart form with the picture as `file`, which the page has already cut down, and any words with it. */
async function pictureForm(c: Context<AppEnv>, max: number): Promise<{ fields: Record<string, unknown>; bytes: Uint8Array | null }> {
  await limitStudent(c)
  if (Number(c.req.header('Content-Length') ?? 0) > max + 16 * 1024) {
    await c.req.raw.body?.cancel().catch(() => {})
    throw new ApiError(413, TOO_BIG)
  }
  const { file, ...fields } = (await bodyFields(c)) ?? {}
  if (!(file instanceof File) || file.size === 0) return { fields, bytes: null }
  if (file.size > max) throw new ApiError(413, TOO_BIG)
  return { fields, bytes: new Uint8Array(await file.arrayBuffer()) }
}

app.put('/api/home/photo', async (c) => {
  const { bytes } = await pictureForm(c, PHOTO_MAX_BYTES)
  if (!bytes) throw new ApiError(400, 'Choose a photo to upload.')
  await savePhoto(c.env.DB, c.var.student.id, bytes)
  return c.body(null, 204)
})

// A profile others see keeps one, so there it's swapped, never taken down.
app.delete('/api/home/photo', async (c) => {
  if (c.var.student.stage === 'published' || c.var.student.stage === 'down') throw new ApiError(409, 'Your profile needs a headshot. Upload a new one to replace it.')
  await removePhoto(c.env.DB, c.var.student.id)
  return c.body(null, 204)
})

/** What a link is called, for the form as it's pasted. Empty when the page won't say. */
app.get('/api/home/link', async (c) => {
  await limitLookups(c)
  const { link } = parseInput(projectInput, { title: 'x', link: c.req.query('url') ?? '' })
  return c.json({ title: await nameOf(link) })
})

app.post('/api/home/projects', async (c) => {
  const { fields, bytes } = await pictureForm(c, PROJECT_MAX_BYTES)
  const words = parseInput(projectInput, fields)
  await addProject(c.env.DB, c.var.student.id, words, bytes ?? (await pictureOf(words.link)))
  return c.body(null, 201)
})

app.put('/api/home/projects/:id', async (c) => {
  const { fields, bytes } = await pictureForm(c, PROJECT_MAX_BYTES)
  await saveProject(c.env.DB, c.var.student.id, idParam(c), parseInput(projectInput, fields), bytes)
  return c.body(null, 204)
})

app.delete('/api/home/projects/:id', async (c) => {
  await removeProject(c.env.DB, c.var.student.id, idParam(c))
  return c.body(null, 204)
})

// ---- Their Devpost, and what they've won ----------------------------------------------------------

/** Connect it, read it again, or with nothing, disconnect it. `read` false: Devpost wouldn't answer. */
app.put('/api/home/devpost', async (c) => {
  await limitStudent(c)
  const { devpost } = await readBody(c, devpostInput)
  if (!devpost) {
    await disconnectDevpost(c.env.DB, c.var.student.id)
    return c.json({ read: false })
  }
  return c.json({ read: await connectDevpost(c.env.DB, c.var.student.id, devpost) })
})

app.post('/api/home/devpost/feature', async (c) => {
  const { url } = await readBody(c, featureInput)
  if (!(await feature(c.env.DB, c.var.student.id, url))) throw new ApiError(409, `You can show ${MAX_PROJECTS}. Take one down first.`)
  return c.body(null, 201)
})

/** Hackathons by name, to say where a win was. None when Devpost doesn't answer: they can type it whole. */
app.get('/api/home/hackathon-search', async (c) => {
  await limitLookups(c)
  const name = (c.req.query('q') ?? '').trim().slice(0, 100)
  return c.json({ hackathons: name.length < 2 ? [] : (await findHackathons(name).catch(() => [])).filter(({ day }) => day <= bostonToday()).toSorted((a, b) => b.day.localeCompare(a.day)).slice(0, 8) })
})

app.post('/api/home/awards', async (c) => {
  await limitStudent(c)
  await addOwnAward(c.env.DB, c.var.student.id, await readBody(c, awardInput))
  return c.body(null, 201)
})

/** How one that's over went. A win goes on the whole team's cards. */
app.post('/api/home/results/:id', async (c) => {
  await limitStudent(c)
  await saveResult(c.env.DB, c.var.student.id, idParam(c), await readBody(c, resultInput))
  return c.body(null, 204)
})

app.delete('/api/home/awards/:id', async (c) => {
  await removeAward(c.env.DB, c.var.student.id, idParam(c))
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

// Something's wrong with someone's card. It goes to the portal's Student reports; they aren't told.
app.post('/api/home/people/:id/report', async (c) => {
  await limitStudent(c)
  const input = await readBody(c, reportInput)
  await report(c.env.DB, { from: c.var.student.id, about: idParam(c), ...input })
  return c.body(null, 201)
})

// ---- One hackathon -------------------------------------------------------------------------------

app.get('/api/home/hackathons/:slug', async (c) => {
  const me = c.var.student
  const slug = c.req.param('slug')
  const [hackathons, entries] = await Promise.all([upcomingHackathons(c.env.DB), entriesOf(c.env.DB, me.id)])
  const entryAt = (id: number) => entries.results.find((row) => row.hackathon_id === id)
  // By name; a name isn't unique from one year to the next, and the soonest one is the one meant.
  // A dash is the one they're going to next, or else the next there is.
  const hackathon =
    slug === '-'
      ? (hackathons.find(({ id }) => (entryAt(id)?.application ?? 'rejected') !== 'rejected') ?? hackathons[0])
      : hackathons.find((item) => slugOf(item.name) === slug)
  if (!hackathon) throw new ApiError(404, 'That hackathon isn’t on the list.')
  const [team, people] = await Promise.all([teamFor(c.env.DB, hackathon.id, me.id), directory(c.env.DB, hackathon.id, me.id)])
  const before = await pastTeams(c.env.DB, hackathon.id, me.id, people)
  const entry = entryAt(hackathon.id)
  const data: HackathonHomeData = {
    me,
    hackathon,
    hackathons: hackathons.map(({ id, name, starts, ends }) => ({ id, name, starts, ends })),
    entry: entry ? toEntry(entry) : null,
    team,
    people,
    before,
  }
  return c.json(data)
})

app.put('/api/home/hackathons/:id/entry', async (c) => {
  const hackathon = await openHackathon(c, idParam(c))
  requirePublished(c.var.student)
  await goTo(c.env.DB, hackathon.id, c.var.student.id, await readBody(c, entryInput))
  return c.body(null, 204)
})

// Theirs to keep up to date: the hackathon answers them, not us. Nobody else is shown it.
app.put('/api/home/hackathons/:id/application', async (c) => {
  const { application } = await readBody(c, applicationInput)
  const { meta } = await c.env.DB.prepare(`UPDATE hackathon_entries SET application = ?, updated_at = ${NOW} WHERE hackathon_id = ? AND student_id = ?`)
    .bind(application, idParam(c), c.var.student.id)
    .run()
  if (!meta.changes) throw new ApiError(409, 'Say you’re going to this hackathon first.')
  return c.body(null, 204)
})

app.delete('/api/home/hackathons/:id/entry', async (c) => {
  await notGoing(c.env.DB, idParam(c), c.var.student.id)
  return c.body(null, 204)
})

// ---- Asking and answering ------------------------------------------------------------------------

const hackathonPath = (name: string) => `/home/directory/${slugOf(name)}`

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

/** What an ask came to: a team at once if they'd asked first, or else an email that says who's asking. */
async function mailAsked(c: Context<AppEnv>, hackathon: { id: number; name: string }, to: number, result: AskResult) {
  const me = c.var.student
  if (result.kind === 'teamed') return mailJoined(c, result.teamId, me.id, hackathon.name)
  const them = await person(c.env.DB, to)
  if (!them) return
  const going = await c.env.DB.prepare('SELECT 1 FROM hackathon_entries WHERE hackathon_id = ? AND student_id = ?').bind(hackathon.id, to).first()
  await sendTeamMail(c.env, origin(c), [them], `${me.name} wants to team up for ${hackathon.name}`, [
    `${me.name} wants to team up`,
    `${me.name} (${[me.year, me.major].filter(Boolean).join(', ')}) asked you to be on a team for ${hackathon.name}.${going ? '' : ' You’re not down for it yet. Saying yes puts you down.'}`,
    `See their card and say yes or not this time: ${origin(c)}/home/inbox`,
  ])
}

app.post('/api/home/hackathons/:id/requests', async (c) => {
  requirePublished(c.var.student)
  await limitStudent(c)
  const hackathon = await openHackathon(c, idParam(c))
  const me = c.var.student
  const input = await readBody(c, requestInput)
  const result = await ask(c.env.DB, { hackathonId: hackathon.id, from: me.id, to: input.to, note: input.note })
  c.executionCtx.waitUntil(mailAsked(c, hackathon, input.to, result))
  return c.json(result, 201)
})

// Everyone from an old team at once: whoever can be asked is, and it says how many that was.
app.post('/api/home/hackathons/:id/requests/again', async (c) => {
  requirePublished(c.var.student)
  await limitStudent(c)
  const hackathon = await openHackathon(c, idParam(c))
  const { hackathon: past } = await readBody(c, againInput)
  const asked = await askAgain(c.env.DB, { hackathonId: hackathon.id, from: c.var.student.id, past })
  c.executionCtx.waitUntil(Promise.all(asked.map(({ to, result }) => mailAsked(c, hackathon, to, result))))
  return c.json({ asked: asked.length }, 201)
})

app.post('/api/home/requests/:id/accept', async (c) => {
  const me = c.var.student
  requirePublished(me)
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
