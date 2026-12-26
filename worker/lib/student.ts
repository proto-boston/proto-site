import type { Context, MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { STUDENT_DOMAINS } from '../../shared/constants'
import type { Student } from '../../shared/home'
import type { Prompt } from '../../shared/match'
import type { AppEnv } from '../types'
import { randomToken, sha256 } from './crypto'
import { ApiError } from './http'
import { isAllowed, isLocalDev, sqliteTime } from './session'
import { PHOTO_SQL } from './studentPhotos'
import { listOf } from './teams'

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

interface Profile {
  sub: string
  email: string
  name: string | null
  avatarUrl: string | null
}

/** Start a session, making the student's row the first time. Call only after mayUseHome. */
export async function createStudentSession(c: Context<AppEnv>, profile: Profile): Promise<void> {
  const email = profile.email.toLowerCase()
  // Someone who joined Proto has told us their year already. Their own edits to the profile stay.
  const student = await c.env.DB.prepare(
    `INSERT INTO students (email, google_sub, avatar_url, name, year)
     VALUES (?1, ?2, ?3, ?4, COALESCE((SELECT year FROM members WHERE email = ?1), ''))
     ON CONFLICT (email) DO UPDATE SET google_sub = excluded.google_sub, avatar_url = excluded.avatar_url
     RETURNING id`,
  )
    .bind(email, profile.sub, profile.avatarUrl, profile.name?.trim().slice(0, 60) || email.split('@')[0])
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

export async function destroyStudentSession(c: Context<AppEnv>): Promise<void> {
  const token = getCookie(c, COOKIE)
  if (token) await c.env.DB.prepare('DELETE FROM student_sessions WHERE token_hash = ?').bind(await sha256(token)).run()
  deleteCookie(c, COOKIE, { path: '/', secure: true })
}

interface StudentRow {
  id: number
  email: string
  avatar_url: string | null
  uploaded: number
  show_photo: number
  name: string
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
}

/** Every /api/home route: 401 without a live session. Sets `c.var.student`. */
export const requireStudent: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getCookie(c, COOKIE)
  const row = token
    ? await c.env.DB.prepare(
        `SELECT s.id, s.email, ${PHOTO_SQL}, EXISTS (SELECT 1 FROM student_photos p WHERE p.student_id = s.id) AS uploaded, s.show_photo, s.name, s.year, s.major, s.pronouns, s.bio, s.icebreaker, s.answer, s.skills, s.brings, s.discord, s.linkedin, s.github
         FROM student_sessions x JOIN students s ON s.id = x.student_id
         WHERE x.token_hash = ? AND x.expires_at > datetime('now')`,
      )
        .bind(await sha256(token))
        .first<StudentRow>()
    : null
  // Checked on every request, so taking a domain off the list or someone out of the portal holds at once.
  if (!row || !(await mayUseHome(c.env, row.email, c.req.url))) throw new ApiError(401, 'Sign in to continue.')
  const brings = listOf(row.brings)
  const student: Student = {
    id: row.id,
    email: row.email,
    name: row.name,
    avatarUrl: row.avatar_url,
    uploadedPhoto: row.uploaded === 1,
    showPhoto: row.show_photo === 1,
    year: row.year,
    major: row.major,
    pronouns: row.pronouns,
    icebreaker: row.icebreaker,
    answer: row.answer,
    bio: row.bio,
    skills: listOf(row.skills),
    brings,
    discord: row.discord,
    linkedin: row.linkedin,
    github: row.github,
    ready: row.year !== '' && row.major !== '' && brings.length > 0,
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
