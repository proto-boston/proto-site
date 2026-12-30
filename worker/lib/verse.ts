// The Protoverse (.plans/protoverse-spec.md): who's in the world and what each viewer may see of
// them, posts and replies, likes, reports and the news for someone's mail. routes/protoverse.ts is
// the plumbing.
//
// Imports carry their .ts extension so `npm test` can load this file straight from Node.

import { HIDE_AT, lookInput, type Look, type PostInput, type PostKind, type Verse, type VerseNews, type VersePost, type VerseReply, type VerseTeam } from '../../shared/protoverse.ts'
import type { ReportReason, Stage } from '../../shared/match.ts'
import { hasBlockedWord } from './blockedWords.ts'
import { bostonDay, bostonToday } from './dates.ts'
import { ApiError } from './http.ts'
import { PHOTO_SQL } from './studentPhotos.ts'
import { listOf } from './studentProfile.ts'
import { LOOKING_SQL, SHOWN_SQL } from './teams.ts'

const NOW = `datetime('now')`
/** Likes it takes for the world to show a project. */
export const BRIGHT_AT = 3
export const POSTS_AN_HOUR = 10
export const REPLIES_AN_HOUR = 30
const UNKIND = 'Let’s keep it kind. Reword that and try again.'
const GONE = 'That post isn’t there any more.'

/** The signed-in student asking, as far as the Protoverse cares. */
export interface Member {
  id: number
  stage: Stage
}

/** Student `s` is in the world at all. A visitor (`inside` false) sees only the ones who are public. */
const seen = (inside: boolean) => `(s.published_at IS NOT NULL AND s.taken_down_at IS NULL${inside ? '' : ' AND s.public = 1'})`

/** Post or reply `x` as this viewer gets it: hidden by reports, only its author still does. `me` is a parameter. */
const up = (x: string, me: string) => `(${x}.removed_at IS NULL AND ${x}.deleted_at IS NULL AND (${x}.hidden_at IS NULL OR ${x}.student_id = ${me}))`

interface PostRow {
  id: number
  student_id: number
  kind: PostKind
  text: string
  project_id: number | null
  topics: string
  drawing: string | null
  created_at: string
  solved_at: string | null
  helper_id: number | null
}

interface ReplyRow {
  id: number
  post_id: number
  student_id: number
  text: string
  created_at: string
}

/** SQLite's `yyyy-mm-dd hh:mm:ss` is UTC. */
const iso = (time: string) => `${time.replace(' ', 'T')}Z`

const replyOf = (row: ReplyRow): VerseReply => ({ id: row.id, person: row.student_id, text: row.text, at: iso(row.created_at) })

const postOf = (row: PostRow, replies: VerseReply[], project: number | null, helper: number | null): VersePost => ({
  id: row.id,
  person: row.student_id,
  kind: row.kind,
  text: row.text,
  topics: listOf(row.topics),
  project,
  drawing: row.drawing,
  at: iso(row.created_at),
  replies,
  solved: row.solved_at !== null,
  helper,
})

function lookOf(json: string | null): Look | null {
  if (!json) return null
  try {
    return lookInput.safeParse(JSON.parse(json)).data ?? null
  } catch {
    return null
  }
}

/** Fewer people than this going somewhere, and a visitor isn't told how many. */
const FEW = 5

/**
 * The world as one viewer gets it. Only a student whose own profile is up sees inside: anyone else,
 * a draft included, gets what a visitor does. `hackathonRows` is the site's own rule for which
 * hackathons are public (lib/content.ts).
 */
export async function verseOf(db: D1Database, viewer: Member | null, { today = bostonToday(), hackathonRows = 'published = 1 AND placeholder = 0', post = 0 } = {}): Promise<Verse> {
  const inside = viewer?.stage === 'published'
  const me = viewer?.id ?? 0
  const visible = seen(inside)
  const open = `SELECT id FROM hackathons WHERE ${hackathonRows} AND ends >= ?1`

  const [own, people, going, hackathons, projects, posts, asked] = await Promise.all([
    db.prepare('SELECT public, muted_at FROM students WHERE id = ?').bind(me).first<{ public: number; muted_at: string | null }>(),
    db.prepare(`SELECT s.id, s.name, s.look, s.brings, s.skills FROM students s WHERE ${visible} ORDER BY s.id`).all<{ id: number; name: string; look: string | null; brings: string; skills: string }>(),
    db
      .prepare(
        `SELECT e.hackathon_id, e.student_id, e.application <> '' AS applied, t.id AS team_id, t.name AS team, t.size_goal, (SELECT COUNT(*) FROM team_members x WHERE x.team_id = t.id) AS size, ${LOOKING_SQL} AS looking
         FROM hackathon_entries e JOIN students s ON s.id = e.student_id
         LEFT JOIN team_members m ON m.hackathon_id = e.hackathon_id AND m.student_id = e.student_id
         LEFT JOIN teams t ON t.id = m.team_id
         -- Your own card is yours to see even while it's hidden from everyone else.
         WHERE ${visible} AND (${SHOWN_SQL} OR e.student_id = ?2) AND e.hackathon_id IN (${open}) ORDER BY e.hackathon_id, e.student_id`,
      )
      .bind(today, me)
      .all<{ hackathon_id: number; student_id: number; applied: number; team_id: number | null; team: string | null; size_goal: number | null; size: number; looking: number }>(),
    db.prepare(`SELECT id, name, starts, ends FROM hackathons WHERE id IN (${open}) ORDER BY starts, id`).bind(today).all<Verse['hackathons'][number]>(),
    db
      .prepare(
        `SELECT p.id, p.title, p.link, p.key, p.cover, p.student_id,
           (SELECT COUNT(*) FROM protoverse_likes l WHERE l.project_id = p.id) AS likes,
          (SELECT COUNT(*) FROM protoverse_likes l WHERE l.project_id = p.id AND l.created_at > datetime('now', '-7 days')) AS rising,
           EXISTS (SELECT 1 FROM protoverse_likes l WHERE l.project_id = p.id AND l.student_id = ?1) AS liked
         FROM student_projects p JOIN students s ON s.id = p.student_id WHERE ${visible} AND NOT p.hidden ORDER BY p.id`,
      )
      .bind(me)
      .all<{ id: number; title: string; link: string; key: string | null; cover: string; student_id: number; likes: number; rising: number; liked: number }>(),
    db
      .prepare(`SELECT p.* FROM protoverse_posts p JOIN students s ON s.id = p.student_id WHERE ${visible} AND ${up('p', '?1')} ORDER BY p.id DESC LIMIT 100`)
      .bind(me)
      .all<PostRow>(),
    db.prepare(`SELECT hackathon_id AS hackathon, to_id AS person FROM team_requests WHERE from_id = ? AND status = 'pending' ORDER BY id`).bind(me).all<{ hackathon: number; person: number }>(),
  ])
  // One that was asked for by its address, and is older than those.
  if (post > 0 && !posts.results.some(({ id }) => id === post)) {
    const old = await db.prepare(`SELECT p.* FROM protoverse_posts p JOIN students s ON s.id = p.student_id WHERE p.id = ?2 AND ${visible} AND ${up('p', '?1')}`).bind(me, post).first<PostRow>()
    if (old) posts.results.push(old)
  }
  const { results: replies } = await db
    .prepare(`SELECT r.* FROM protoverse_replies r JOIN students s ON s.id = r.student_id WHERE ${visible} AND ${up('r', '?1')} AND r.post_id IN (SELECT value FROM json_each(?2)) ORDER BY r.id`)
    .bind(me, JSON.stringify(posts.results.map((post) => post.id)))
    .all<ReplyRow>()

  const ids = new Set(people.results.map((person) => person.id))
  const projectIds = new Set(projects.results.map((project) => project.id))
  // Uploaded pictures are read where students' are, or, for everyone else, where only public ones are.
  const pictures = inside ? '/api/home/photos/' : '/api/protoverse/pictures/'

  const teams = new Map<number, VerseTeam>()
  if (inside) {
    for (const row of going.results) {
      if (row.team_id === null) continue
      const team = teams.get(row.team_id) ?? { id: row.team_id, hackathon: row.hackathon_id, name: row.team ?? '', people: [], room: Math.max(0, (row.size_goal ?? 0) - row.size) }
      team.people.push(row.student_id)
      teams.set(row.team_id, team)
    }
  }

  const ahead = hackathons.results.filter(({ starts }) => starts >= today)
  const next = ahead.find(({ id }) => going.results.some((row) => row.hackathon_id === id)) ?? ahead[0]
  const coming = going.results.filter((row) => row.hackathon_id === next?.id)
  const told = inside || coming.length >= FEW

  return {
    me: viewer && own ? { id: viewer.id, can: inside && !own.muted_at, stopped: own.muted_at !== null, public: own.public === 1, asked: asked.results } : null,
    people: people.results.map((person) => ({
      id: person.id,
      name: inside ? person.name : person.name.trim().split(/\s+/)[0],
      look: lookOf(person.look),
      interests: listOf(person.brings),
      // Where someone will be on a weekend isn't for strangers.
      going: going.results
        .filter((row) => inside && row.student_id === person.id)
        .map((row) => ({
          hackathon: row.hackathon_id,
          team: row.team_id,
          open: row.team_id === null ? row.looking > 0 : row.size < (row.size_goal ?? 0),
        })),
      skills: inside ? listOf(person.skills) : [],
    })),
    projects: projects.results.map((project) => ({
      id: project.id,
      title: project.title,
      link: project.link,
      picture: project.key ? pictures + project.key : project.cover,
      person: project.student_id,
      likes: project.likes,
      rising: project.rising,
      bright: project.likes >= BRIGHT_AT,
      liked: project.liked === 1,
    })),
    posts: posts.results.map((post) =>
      postOf(
        post,
        replies.filter((reply) => reply.post_id === post.id).map(replyOf),
        post.project_id !== null && projectIds.has(post.project_id) ? post.project_id : null,
        post.helper_id !== null && ids.has(post.helper_id) ? post.helper_id : null,
      ),
    ),
    hackathons: inside ? hackathons.results : [],
    departure: next ? { id: next.id, name: next.name, starts: next.starts, going: told ? coming.length : null, applied: told ? coming.filter((row) => row.applied).length : null } : null,
    teams: [...teams.values()],
  }
}

/** A project's picture for someone outside: only one the public world shows. */
export async function publicPicture(db: D1Database, key: string): Promise<{ type: string; bytes: Uint8Array<ArrayBuffer> } | null> {
  if (!/^[0-9a-f]{32}$/.test(key)) return null
  const row = await db
    .prepare(`SELECT p.content_type, p.bytes FROM student_projects p JOIN students s ON s.id = p.student_id WHERE p.key = ? AND NOT p.hidden AND ${seen(false)}`)
    .bind(key)
    .first<{ content_type: string; bytes: ArrayBuffer | number[] }>()
  return row && { type: row.content_type, bytes: row.bytes instanceof ArrayBuffer ? new Uint8Array(row.bytes) : Uint8Array.from(row.bytes) }
}

// ---- Posting -------------------------------------------------------------------------------------

/** Anything others will see takes a published profile, and the board not having stopped them. */
export async function takePart(db: D1Database, me: Member): Promise<void> {
  published(me)
  const row = await db.prepare('SELECT muted_at FROM students WHERE id = ?').bind(me.id).first<{ muted_at: string | null }>()
  if (row?.muted_at) throw new ApiError(403, 'Proto has stopped you posting. Write to us if that’s wrong.')
}

function published(me: Member): void {
  if (me.stage !== 'published') throw new ApiError(409, 'Publish your profile first.')
}

export async function addPost(db: D1Database, me: Member, post: PostInput): Promise<VersePost> {
  await takePart(db, me)
  if (hasBlockedWord(post.text)) throw new ApiError(400, UNKIND)
  if (post.project !== null) {
    const theirs = await db
      .prepare(`SELECT p.student_id FROM student_projects p JOIN students s ON s.id = p.student_id WHERE p.id = ? AND NOT p.hidden AND ${seen(true)}`)
      .bind(post.project)
      .first<{ student_id: number }>()
    // Anybody can talk about a project. Only its maker says how it's going, or asks for help with it.
    if (!theirs || (post.kind !== 'talk' && theirs.student_id !== me.id)) {
      const issue = theirs ? 'Pick one of your own projects.' : 'That project isn’t there any more.'
      throw new ApiError(400, issue, { project: issue })
    }
  }
  // Counted as it's written, so two at once can't both take the last place.
  const row = await db
    .prepare(
      `INSERT INTO protoverse_posts (student_id, kind, text, project_id, topics, drawing)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM protoverse_posts WHERE student_id = ?1 AND created_at > datetime('now', '-1 hour')) < ${POSTS_AN_HOUR}
       RETURNING *`,
    )
    .bind(me.id, post.kind, post.text, post.project, JSON.stringify(post.topics), post.drawing)
    .first<PostRow>()
  if (!row) throw new ApiError(429, `That’s ${POSTS_AN_HOUR} posts this hour. Try again later.`)
  // Whoever has the project on their card hears about it: news of a reply with no reply to it, since the post is what was said.
  if (row.kind === 'talk' && row.project_id !== null) {
    await db
      .prepare(
        `INSERT INTO protoverse_news (student_id, kind, post_id, from_id)
         SELECT DISTINCT p.student_id, 'reply', ?1, ?2 FROM student_projects p JOIN students s ON s.id = p.student_id WHERE ${seen(true)} AND (p.id = ?3 OR (p.link <> '' AND p.link = (SELECT link FROM student_projects WHERE id = ?3))) AND NOT p.hidden AND p.student_id <> ?2`,
      )
      .bind(row.id, me.id, row.project_id)
      .run()
  }
  return postOf(row, [], row.project_id, null)
}

/** A post this student can see, by its id, or a 404. */
async function postFor(db: D1Database, id: number, me: number): Promise<PostRow> {
  const row = await db
    .prepare(`SELECT p.* FROM protoverse_posts p JOIN students s ON s.id = p.student_id WHERE p.id = ?1 AND ${seen(true)} AND ${up('p', '?2')}`)
    .bind(id, me)
    .first<PostRow>()
  if (!row) throw new ApiError(404, GONE)
  return row
}

export async function addReply(db: D1Database, me: Member, postId: number, text: string): Promise<VerseReply> {
  await takePart(db, me)
  const post = await postFor(db, postId, me.id)
  if (hasBlockedWord(text)) throw new ApiError(400, UNKIND)
  const row = await db
    .prepare(
      `INSERT INTO protoverse_replies (post_id, student_id, text)
       SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM protoverse_replies WHERE student_id = ?2 AND created_at > datetime('now', '-1 hour')) < ${REPLIES_AN_HOUR}
       RETURNING *`,
    )
    .bind(postId, me.id, text)
    .first<ReplyRow>()
  if (!row) throw new ApiError(429, `That’s ${REPLIES_AN_HOUR} replies this hour. Try again later.`)
  if (post.student_id !== me.id) {
    await db.prepare(`INSERT INTO protoverse_news (student_id, kind, post_id, from_id, reply_id) VALUES (?, 'reply', ?, ?, ?)`).bind(post.student_id, postId, me.id, row.id).run()
  }
  return replyOf(row)
}

/** Their own post. Its words go with it, unless someone reported it and the board may need them. */
export async function deletePost(db: D1Database, me: Member, id: number): Promise<void> {
  published(me)
  const { meta } = await db.prepare(`UPDATE protoverse_posts SET deleted_at = ${NOW} WHERE id = ? AND student_id = ? AND deleted_at IS NULL`).bind(id, me.id).run()
  if (!meta.changes) throw new ApiError(404, GONE)
  await db
    .prepare(`UPDATE protoverse_posts SET text = '', drawing = NULL, topics = '[]', project_id = NULL WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM protoverse_reports WHERE post_id = ?1)`)
    .bind(id)
    .run()
}

/** Their own reply, or any reply on their own post. */
export async function deleteReply(db: D1Database, me: Member, id: number): Promise<void> {
  published(me)
  const { meta } = await db
    .prepare(
      `UPDATE protoverse_replies SET deleted_at = ${NOW} WHERE id = ?1 AND deleted_at IS NULL
         AND (student_id = ?2 OR EXISTS (SELECT 1 FROM protoverse_posts p WHERE p.id = post_id AND p.student_id = ?2))`,
    )
    .bind(id, me.id)
    .run()
  if (!meta.changes) throw new ApiError(404, 'That reply isn’t there any more.')
  await db.prepare(`UPDATE protoverse_replies SET text = '' WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM protoverse_reports WHERE reply_id = ?1)`).bind(id).run()
}

/** Mark their question answered, and thank one of the people who replied, or nobody. */
export async function setSolved(db: D1Database, me: Member, postId: number, { solved, helper }: { solved: boolean; helper: number | null }): Promise<void> {
  await takePart(db, me)
  const post = await postFor(db, postId, me.id)
  if (post.student_id !== me.id) throw new ApiError(403, 'Only whoever asked can mark it solved.')
  if (post.kind !== 'help') throw new ApiError(400, 'Only a question can be marked solved.')
  const thanked = solved ? helper : null
  if (thanked !== null) {
    const replied = await db
      .prepare(`SELECT 1 FROM protoverse_replies r JOIN students s ON s.id = r.student_id WHERE r.post_id = ?1 AND r.student_id = ?2 AND r.student_id <> ?3 AND ${seen(true)} AND ${up('r', '?3')}`)
      .bind(postId, thanked, me.id)
      .first()
    if (!replied) throw new ApiError(400, 'Pick someone who replied.')
  }
  await db.batch([
    db.prepare(`UPDATE protoverse_posts SET solved_at = ${solved ? `COALESCE(solved_at, ${NOW})` : 'NULL'}, helper_id = ? WHERE id = ?`).bind(thanked, postId),
    // Thanking the same person again tells them nothing new, so theirs stays as it is.
    db.prepare(`DELETE FROM protoverse_news WHERE post_id = ?1 AND kind = 'thanks' AND student_id IS NOT ?2`).bind(postId, thanked),
    ...(thanked === null
      ? []
      : [db.prepare(`INSERT INTO protoverse_news (student_id, kind, post_id, from_id) VALUES (?, 'thanks', ?, ?) ON CONFLICT DO NOTHING`).bind(thanked, postId, me.id)]),
  ])
}

// ---- Liking, and their own settings ----------------------------------------------------------------

export async function like(db: D1Database, me: Member, projectId: number, liked: boolean): Promise<void> {
  await takePart(db, me)
  const project = await db
    .prepare(`SELECT p.student_id FROM student_projects p JOIN students s ON s.id = p.student_id WHERE p.id = ? AND NOT p.hidden AND ${seen(true)}`)
    .bind(projectId)
    .first<{ student_id: number }>()
  if (!project) throw new ApiError(404, 'That project isn’t there any more.')
  if (project.student_id === me.id) throw new ApiError(400, 'That one’s yours.')
  await db
    .prepare(liked ? "INSERT INTO protoverse_likes (project_id, student_id, created_at) VALUES (?, ?, datetime('now')) ON CONFLICT DO NOTHING" : 'DELETE FROM protoverse_likes WHERE project_id = ? AND student_id = ?')
    .bind(projectId, me.id)
    .run()
}

export async function setLook(db: D1Database, studentId: number, look: Look): Promise<void> {
  await db.prepare('UPDATE students SET look = ? WHERE id = ?').bind(JSON.stringify(look), studentId).run()
}

export async function setPublic(db: D1Database, studentId: number, shown: boolean): Promise<void> {
  await db.prepare('UPDATE students SET public = ? WHERE id = ?').bind(shown ? 1 : 0, studentId).run()
}

// ---- Reporting -------------------------------------------------------------------------------------

/** Report a post or a reply. Another from the same person, while the first is open, takes its place. */
export async function reportVerse(db: D1Database, me: Member, what: 'post' | 'reply', id: number, { reason, note }: { reason: ReportReason; note: string }): Promise<void> {
  await takePart(db, me)
  const table = what === 'post' ? 'protoverse_posts' : 'protoverse_replies'
  const thing = await db.prepare(`SELECT student_id FROM ${table} WHERE id = ? AND removed_at IS NULL AND deleted_at IS NULL`).bind(id).first<{ student_id: number }>()
  if (!thing) throw new ApiError(404, what === 'post' ? GONE : 'That reply isn’t there any more.')
  if (thing.student_id === me.id) throw new ApiError(400, 'That one’s yours.')
  const column = `${what}_id`
  await db
    .prepare(
      `INSERT INTO protoverse_reports (${column}, reporter_id, reason, note) VALUES (?, ?, ?, ?)
       ON CONFLICT (${column}, reporter_id) WHERE closed_at IS NULL AND ${column} IS NOT NULL DO UPDATE SET reason = excluded.reason, note = excluded.note, created_at = ${NOW}`,
    )
    .bind(id, me.id, reason, note)
    .run()
  await db
    .prepare(`UPDATE ${table} SET hidden_at = COALESCE(hidden_at, ${NOW}) WHERE id = ?1 AND (SELECT COUNT(DISTINCT reporter_id) FROM protoverse_reports WHERE ${column} = ?1 AND closed_at IS NULL) >= ${HIDE_AT}`)
    .bind(id)
    .run()
}

// ---- Their mail ------------------------------------------------------------------------------------

/** The newest 30. One about something that's since been taken down isn't there. */
export async function newsOf(db: D1Database, studentId: number): Promise<VerseNews[]> {
  const { results } = await db
    .prepare(
      `SELECT n.id, n.kind, n.post_id, p.kind AS about, n.created_at, n.read_at, n.reply_id, s.id AS from_id, s.name, ${PHOTO_SQL}, COALESCE(r.text, p.text) AS text
       FROM protoverse_news n JOIN students s ON s.id = n.from_id JOIN protoverse_posts p ON p.id = n.post_id LEFT JOIN protoverse_replies r ON r.id = n.reply_id
       WHERE n.student_id = ?1 AND ${seen(true)} AND ${up('p', '?1')} AND (n.reply_id IS NULL OR ${up('r', '?1')})
       ORDER BY n.id DESC LIMIT 30`,
    )
    .bind(studentId)
    .all<{ id: number; kind: VerseNews['kind']; post_id: number; about: PostKind; created_at: string; read_at: string | null; reply_id: number | null; from_id: number; name: string; photo: string | null; text: string }>()
  return results.map((row) => ({
    id: row.id,
    kind: row.kind === 'reply' && row.reply_id === null ? 'feedback' : row.kind,
    post: row.post_id,
    question: row.about === 'help',
    person: { id: row.from_id, name: row.name, photo: row.photo },
    text: row.text,
    day: bostonDay(row.created_at),
    read: row.read_at !== null,
  }))
}

export async function readNews(db: D1Database, studentId: number, ids: readonly number[]): Promise<void> {
  await db
    .prepare(`UPDATE protoverse_news SET read_at = COALESCE(read_at, ${NOW}) WHERE student_id = ? AND id IN (SELECT value FROM json_each(?))`)
    .bind(studentId, JSON.stringify(ids))
    .run()
}
