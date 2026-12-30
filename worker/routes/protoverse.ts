import { Hono, type Context } from 'hono'
import { readInput } from '../../shared/announcements'
import { likeInput, lookInput, postInput, publicInput, replyInput, solvedInput } from '../../shared/protoverse'
import { reportInput, verseModeration, postingPatch } from '../../shared/reports'
import { requireGate } from '../lib/access'
import { PUBLIC_ROWS } from '../lib/content'
import { ApiError, idParam, readBody } from '../lib/http'
import { moderateVerse, setMuted } from '../lib/reports'
import { requireStudent } from '../lib/student'
import { addPost, addReply, deletePost, deleteReply, like, newsOf, publicPicture, readNews, reportVerse, setLook, setPublic, setSolved, verseOf } from '../lib/verse'
import type { AppEnv } from '../types'

// The Protoverse (.plans/protoverse-spec.md): the world anyone can watch, and what a student does in
// it. The writes are under /api/home, so requireStudent (index.ts) guards them; the rules are
// lib/verse.ts.

const app = new Hono<AppEnv>()

/** The student asking, or null: a session is read here and never required. */
async function viewer(c: Context<AppEnv>) {
  try {
    await requireStudent(c, async () => {})
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
  return c.var.student
}

app.get('/api/protoverse', async (c) => {
  const student = await viewer(c)
  // A link to one post finds it, though the world only carries the newest.
  const verse = await verseOf(c.env.DB, student, { hackathonRows: PUBLIC_ROWS, post: Number(c.req.query('post')) || 0 })
  // A visitor's answer is the same for every visitor. A signed-in one is nobody else's to keep, and
  // signing in changes the cookie, so a browser doesn't go on showing the visitor's.
  c.header('Cache-Control', student ? 'private, no-store' : 'public, max-age=30')
  c.header('Vary', 'Cookie')
  return c.json(verse)
})

// Project pictures for visitors. Signed-in students read theirs under /api/home/photos.
app.get('/api/protoverse/pictures/:key', async (c) => {
  const picture = await publicPicture(c.env.DB, c.req.param('key'))
  if (!picture) throw new ApiError(404, 'Not found.')
  return c.body(picture.bytes, 200, {
    'Content-Type': picture.type,
    'Cache-Control': 'public, max-age=300',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  })
})

/** Counted per student, like the rest of the student home. */
async function limitStudent(c: Context<AppEnv>) {
  const { success } = await c.env.FORM_LIMITER.limit({ key: `home:${c.var.student.id}` })
  if (!success) throw new ApiError(429, 'That’s a lot at once. Wait a minute and try again.')
}

app.post('/api/home/posts', async (c) => c.json(await addPost(c.env.DB, c.var.student, await readBody(c, postInput)), 201))

app.delete('/api/home/posts/:id', async (c) => {
  await deletePost(c.env.DB, c.var.student, idParam(c))
  return c.body(null, 204)
})

app.post('/api/home/posts/:id/replies', async (c) => {
  const { text } = await readBody(c, replyInput)
  return c.json(await addReply(c.env.DB, c.var.student, idParam(c), text), 201)
})

app.delete('/api/home/replies/:id', async (c) => {
  await deleteReply(c.env.DB, c.var.student, idParam(c))
  return c.body(null, 204)
})

app.post('/api/home/posts/:id/solved', async (c) => {
  await setSolved(c.env.DB, c.var.student, idParam(c), await readBody(c, solvedInput))
  return c.body(null, 204)
})

app.post('/api/home/projects/:id/like', async (c) => {
  const { liked } = await readBody(c, likeInput)
  await like(c.env.DB, c.var.student, idParam(c), liked)
  return c.body(null, 204)
})

app.put('/api/home/look', async (c) => {
  await setLook(c.env.DB, c.var.student.id, await readBody(c, lookInput))
  return c.body(null, 204)
})

app.put('/api/home/public', async (c) => {
  await setPublic(c.env.DB, c.var.student.id, (await readBody(c, publicInput)).public)
  return c.body(null, 204)
})

app.post('/api/home/posts/:id/report', async (c) => {
  await limitStudent(c)
  await reportVerse(c.env.DB, c.var.student, 'post', idParam(c), await readBody(c, reportInput))
  return c.body(null, 201)
})

app.post('/api/home/replies/:id/report', async (c) => {
  await limitStudent(c)
  await reportVerse(c.env.DB, c.var.student, 'reply', idParam(c), await readBody(c, reportInput))
  return c.body(null, 201)
})

// News names other students, so like the rest of the inside it's only for someone whose own profile is up.
app.get('/api/home/news', async (c) => c.json(c.var.student.stage === 'published' ? await newsOf(c.env.DB, c.var.student.id) : []))

app.post('/api/home/news/read', async (c) => {
  const { ids } = await readBody(c, readInput)
  await readNews(c.env.DB, c.var.student.id, ids)
  return c.body(null, 204)
})

// ---- The portal's side: the list is in routes/reports.ts ---------------------------------------------

app.patch('/api/admin/student-posts/:id', async (c) => {
  requireGate(c, 'community')
  const { removed } = await readBody(c, verseModeration)
  await moderateVerse(c.env.DB, 'post', idParam(c), removed, c.var.admin.email)
  return c.body(null, 204)
})

app.patch('/api/admin/student-replies/:id', async (c) => {
  requireGate(c, 'community')
  const { removed } = await readBody(c, verseModeration)
  await moderateVerse(c.env.DB, 'reply', idParam(c), removed, c.var.admin.email)
  return c.body(null, 204)
})

app.patch('/api/admin/student-posting/:id', async (c) => {
  requireGate(c, 'community')
  await setMuted(c.env.DB, idParam(c), (await readBody(c, postingPatch)).muted)
  return c.body(null, 204)
})

export default app
