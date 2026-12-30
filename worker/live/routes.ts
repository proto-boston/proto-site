import { Hono, type Context, type MiddlewareHandler } from 'hono'
import { anchorOf, LIVE_PATH } from '../../shared/live'
import { reportInput, verseModeration } from '../../shared/reports'
import { requireGate } from '../lib/access'
import { ApiError, idParam, readBody } from '../lib/http'
import { moderateVerse } from '../lib/reports'
import { requireStudent } from '../lib/student'
import type { AppEnv } from '../types'
import type { Who } from './hub'
import { WHO } from './room'
import { reportSpeech } from './speech'
import { roomOf, tellRoom } from './tell'

// The way into the live room (room.ts), and the two things about it that go through the site's own
// database: a report on something said, and the board's answer to one.
//
// index.ts mounts this ahead of the routes `tells` watches. Signing out tells the room itself (routes/auth.ts).

const app = new Hono<AppEnv>()

/** Someone's network, as a number that isn't their address: the first half of a long one, since a home has all of the rest. */
const networkOf = (c: Context<AppEnv>) => {
  const address = c.req.header('CF-Connecting-IP') ?? ''
  return anchorOf(address.includes(':') ? address.split(':').slice(0, 4).join(':') : address)
}

async function whoIs(c: Context<AppEnv>): Promise<Who> {
  try {
    await requireStudent(c, async () => {})
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return { student: null, can: false, inside: false, public: false, from: networkOf(c) }
    throw error
  }
  const { id, stage } = c.var.student
  const row = await c.env.DB.prepare('SELECT public, muted_at FROM students WHERE id = ?').bind(id).first<{ public: number; muted_at: string | null }>()
  const inside = stage === 'published'
  return { student: id, can: inside && row !== null && !row.muted_at, inside, public: row?.public === 1 }
}

app.get(LIVE_PATH, async (c) => {
  if (c.req.header('Upgrade')?.toLowerCase() !== 'websocket') return c.json({ error: 'Connect with a WebSocket.' }, 426)
  // Browsers let any site open a socket here, and send the cookie along, so this is the only check there is.
  if (c.req.header('Origin') !== new URL(c.req.url).origin) throw new ApiError(403, 'Cross-site request blocked.')
  const request = new Request(c.req.raw)
  request.headers.set(WHO, JSON.stringify(await whoIs(c)))
  return roomOf(c.env).fetch(request)
})

app.post('/api/home/speech/:id/report', async (c) => {
  // Counted with their other reports (routes/protoverse.ts).
  const { success } = await c.env.FORM_LIMITER.limit({ key: `home:${c.var.student.id}` })
  if (!success) throw new ApiError(429, 'That’s a lot at once. Wait a minute and try again.')
  const id = idParam(c)
  const report = await readBody(c, reportInput)
  await reportSpeech(c.env.DB, c.var.student, await roomOf(c.env).said(id), report)
  return c.body(null, 201)
})

// It's gone from the world already, so there's nothing to take down: this marks its reports done.
app.patch('/api/admin/student-speech/:id', async (c) => {
  requireGate(c, 'community')
  const { removed } = await readBody(c, verseModeration)
  await moderateVerse(c.env.DB, 'speech', idParam(c), removed, c.var.admin.email)
  return c.body(null, 204)
})

const tells =
  (student: (c: Context<AppEnv>) => number): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    await next()
    if (c.res.ok) await tellRoom(c, student(c))
  }
app.put('/api/home/public', tells((c) => c.var.student.id))
app.delete('/api/home/account', tells((c) => c.var.student.id))
app.patch('/api/admin/student-posting/:id', tells((c) => Number(c.req.param('id'))))
app.patch('/api/admin/student-profiles/:id', tells((c) => Number(c.req.param('id'))))

export default app
