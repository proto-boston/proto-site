import { Hono } from 'hono'
import { announcementInput, announcementPost, type AnnouncementList } from '../../shared/announcements'
import { audience, mailingList, posted } from '../lib/announcements'
import { PUBLIC_ROWS } from '../lib/content'
import { bostonToday } from '../lib/dates'
import { renderEmail } from '../lib/emailTemplate'
import { ApiError, idParam, readBody } from '../lib/http'
import { sendEmails } from '../lib/resend'
import type { AppEnv } from '../types'

// The portal's announcements: writing to the students on the student home. lib/announcements.ts says
// who each one reaches; what a student does with theirs is in routes/home.ts.

const app = new Hono<AppEnv>()

/** The hackathon one's for has to be on the site and not over. */
async function checkHackathon(db: D1Database, id: number | null) {
  if (id === null) return
  const row = await db.prepare(`SELECT 1 FROM hackathons WHERE id = ? AND ${PUBLIC_ROWS} AND ends >= ?`).bind(id, bostonToday()).first()
  if (!row) throw new ApiError(400, 'That hackathon is over, or isn’t on the site.', { hackathonId: 'Pick another one' })
}

app.get('/api/admin/announcements', async (c) => {
  const [items, hackathons] = await Promise.all([
    posted(c.env.DB),
    c.env.DB.prepare(`SELECT id, name FROM hackathons WHERE ${PUBLIC_ROWS} AND ends >= ? ORDER BY starts, id`).bind(bostonToday()).all<{ id: number; name: string }>(),
  ])
  return c.json({ items, hackathons: hackathons.results } satisfies AnnouncementList)
})

app.get('/api/admin/announcements/audience', async (c) => {
  const id = Number(c.req.query('hackathon') ?? 0)
  if (!Number.isInteger(id) || id < 0) throw new ApiError(400, 'Choose who it’s for.')
  return c.json(await audience(c.env.DB, id || null))
})

app.post('/api/admin/announcements', async (c) => {
  const { email, ...input } = await readBody(c, announcementPost)
  if (input.ends && input.ends < bostonToday()) throw new ApiError(400, 'Check the highlighted fields.', { ends: 'That day is over' })
  await checkHackathon(c.env.DB, input.hackathonId)
  const list = email ? await mailingList(c.env.DB, input.hackathonId) : []
  if (email && !list.length) throw new ApiError(400, 'There’s nobody to email. Turn the email off to post it on the site.')

  const row = await c.env.DB.prepare('INSERT INTO announcements (title, body, picture, link, hackathon_id, ends, created_by) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id')
    .bind(input.title, input.body, input.picture, input.link, input.hackathonId, input.ends, c.var.admin.email)
    .first<{ id: number }>()
  if (!row) throw new ApiError(500, 'Could not save the announcement.')

  let failed = 0
  if (email) {
    const { origin } = new URL(c.req.url)
    // Braces are how the portal's emails take variables; here they stay out.
    const plain = (text: string) => text.replace(/\{\{|\}\}/g, '')
    const body = [plain(input.body), ...(input.link ? [new URL(input.link, origin).href] : [])].join('\n\n')
    const emails = list.map((recipient) => ({ to: recipient.email, ...renderEmail({ subject: plain(input.title), body, recipient, reason: { kind: 'announcement' }, origin }) }))
    const result = await sendEmails(c.env, emails, `announcement-${row.id}`)
    failed = result.failed
    await c.env.DB.prepare('UPDATE announcements SET emailed = ? WHERE id = ?').bind(result.logged ? 0 : result.sent, row.id).run()
  }
  const [item] = await posted(c.env.DB, row.id)
  return c.json({ item, failed }, 201)
})

// Who it's for is settled once it's out: some of them have read it, or been emailed.
app.put('/api/admin/announcements/:id', async (c) => {
  const id = idParam(c)
  const { title, body, picture, link, ends } = await readBody(c, announcementInput.omit({ hackathonId: true }))
  const { meta } = await c.env.DB.prepare('UPDATE announcements SET title = ?, body = ?, picture = ?, link = ?, ends = ? WHERE id = ?').bind(title, body, picture, link, ends, id).run()
  if (!meta.changes) throw new ApiError(404, 'That announcement isn’t there any more.')
  const [item] = await posted(c.env.DB, id)
  return c.json({ item })
})

app.delete('/api/admin/announcements/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM announcements WHERE id = ?').bind(idParam(c)).run()
  return c.body(null, 204)
})

export default app
