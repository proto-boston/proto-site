import type { Context, MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { STUDENT_DOMAINS } from '../../shared/constants'
import type { Student } from '../../shared/home'
import type { Social } from '../../shared/match'
import type { AppEnv } from '../types'
import { randomToken, sha256 } from './crypto'
import { ApiError } from './http'
import { isAllowed, isLocalDev, sqliteTime } from './session'
import { PROFILE_SQL, profileOf, type ProfileRow } from './studentProfile'

// The student home's session. It works like the portal's (lib/session.ts): a random token in an
// HttpOnly cookie, its SHA-256 in student_sessions. It's a cookie and a table of its own, so a
// student's session can never open the portal.

const COOKIE = '__Host-proto_student'
const SESSION_DAYS = 30

/**
 * Who may sign in: a Google account at one of STUDENT_DOMAINS, or anyone on the portal's own list
 * (some of the team sign in with Gmail). The directory shows students to each other, so it isn't
 * open to every Google account.
 */
export async function mayUseHome(env: Env, email: string, url: string): Promise<boolean> {
  const domain = email.toLowerCase().split('@').at(-1) ?? ''
  return (STUDENT_DOMAINS as readonly string[]).includes(domain) || isAllowed(env, email, url)
}

interface Account {
  sub: string
  email: string
  name: string | null
}

/** Start a session, making the student's row the first time. Call only after mayUseHome. */
export async function createStudentSession(c: Context<AppEnv>, { sub, name, ...account }: Account): Promise<void> {
  const email = account.email.toLowerCase()
  // Their first name is a start on what they go by, and someone who joined Proto has told us their
  // year already. Their own edits to the profile stay.
  const student = await c.env.DB.prepare(
    `INSERT INTO students (email, google_sub, name, year)
     VALUES (?1, ?2, ?3, COALESCE((SELECT year FROM members WHERE email = ?1), ''))
     ON CONFLICT (email) DO UPDATE SET google_sub = excluded.google_sub
     RETURNING id`,
  )
    .bind(email, sub, name?.trim().split(/\s+/)[0].slice(0, 60) || email.split('@')[0])
    .first<{ id: number }>()
  if (!student) throw new ApiError(500, 'Could not sign you in.')
  const token = randomToken()
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000)
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM student_sessions WHERE expires_at <= datetime('now')`),
    c.env.DB.prepare('INSERT INTO student_sessions (token_hash, student_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), student.id, sqliteTime(expires)),
  ])
  setCookie(c, COOKIE, token, { path: '/', httpOnly: true, secure: true, sameSite: 'Lax', expires })
}

/** Answers with whose it was, or null. */
export async function destroyStudentSession(c: Context<AppEnv>): Promise<number | null> {
  const token = getCookie(c, COOKIE)
  const was = token ? await c.env.DB.prepare('DELETE FROM student_sessions WHERE token_hash = ? RETURNING student_id').bind(await sha256(token)).first<{ student_id: number }>() : null
  deleteCookie(c, COOKIE, { path: '/', secure: true })
  return was?.student_id ?? null
}

interface StudentRow extends ProfileRow {
  id: number
  email: string
  looking: number
  saved_at: string | null
  published_at: string | null
  taken_down_at: string | null
  photo_hidden: number
  planned_at: string | null
  social: Social | ''
  devpost_read_at: string | null
  devpost_projects: string
}

/** Showing up in a directory, and asking or answering anyone there, takes a published profile. */
export function requirePublished(student: Student): void {
  if (student.stage !== 'published') throw new ApiError(409, 'Publish your profile first.')
}

/** Every /api/home route: 401 without a live session. Sets `c.var.student`. */
export const requireStudent: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getCookie(c, COOKIE)
  const row = token
    ? await c.env.DB.prepare(
        `SELECT s.id, s.email, ${PROFILE_SQL}, s.looking, s.saved_at, s.published_at, s.taken_down_at, s.planned_at, s.social, s.devpost_read_at,
           (SELECT json_group_array(json_object('url', d.url, 'title', d.title, 'picture', d.cover)) FROM (SELECT * FROM student_devpost_projects WHERE student_id = s.id ORDER BY position) d) AS devpost_projects,
           EXISTS (SELECT 1 FROM student_photos p WHERE p.student_id = s.id AND p.hidden) AS photo_hidden
         FROM student_sessions x JOIN students s ON s.id = x.student_id
         WHERE x.token_hash = ? AND x.expires_at > datetime('now')`,
      )
        .bind(await sha256(token))
        .first<StudentRow>()
    : null
  // Checked on every request, so taking a domain off the list or someone out of the portal holds at once.
  if (!row || !(await mayUseHome(c.env, row.email, c.req.url))) throw new ApiError(401, 'Sign in to continue.')
  const student: Student = {
    id: row.id,
    email: row.email,
    ...profileOf(row, true),
    looking: row.looking,
    stage: row.taken_down_at ? 'down' : row.published_at ? 'published' : row.saved_at ? 'draft' : 'new',
    photoHidden: row.photo_hidden === 1,
    planned: row.planned_at !== null,
    social: row.social,
    devpostRead: row.devpost_read_at !== null,
    devpostProjects: JSON.parse(row.devpost_projects) as Student['devpostProjects'],
  }
  c.set('student', student)
  c.header('Cache-Control', 'no-store')
  await next()
}

/**
 * Who local sign-in signs in as: `?as=maya@bu.edu` under `vite dev`, so both sides of a pairing can
 * be tried from one machine. Null anywhere else; the branch that calls it is compiled out of builds.
 */
export function localStudent(c: Context<AppEnv>): string | null {
  if (!import.meta.env.DEV || !isLocalDev(c.req.url)) return null
  return c.req.query('as')?.trim().toLowerCase() || 'you@bu.edu'
}
