import { Hono } from 'hono'
import { pictureModeration, profileModeration, reportPatch } from '../../shared/reports'
import { ApiError, idParam, readBody } from '../lib/http'
import { closeReport, hidePhoto, hideProject, reports, setDown, verseReports } from '../lib/reports'
import { readPhoto } from '../lib/studentPhotos'
import type { AppEnv } from '../types'

// The portal's list of reported cards, and what can be done about one. Sending a report is in routes/home.ts.

const app = new Hono<AppEnv>()

app.get('/api/admin/student-reports', async (c) => c.json({ items: await reports(c.env.DB), posts: await verseReports(c.env.DB) }))

app.patch('/api/admin/student-reports/:id', async (c) => {
  const { closed } = await readBody(c, reportPatch)
  await closeReport(c.env.DB, idParam(c), closed ? c.var.admin.email : null)
  return c.body(null, 204)
})

app.patch('/api/admin/student-profiles/:id', async (c) => {
  const { down, photoHidden } = await readBody(c, profileModeration)
  if (down !== undefined) await setDown(c.env.DB, idParam(c), down)
  if (photoHidden !== undefined) await hidePhoto(c.env.DB, idParam(c), photoHidden)
  return c.body(null, 204)
})

app.patch('/api/admin/student-projects/:id', async (c) => {
  await hideProject(c.env.DB, idParam(c), (await readBody(c, pictureModeration)).hidden)
  return c.body(null, 204)
})

// Hidden ones too, so whoever reads a report can see what it's about.
app.get('/api/admin/student-photos/:key', async (c) => {
  const photo = await readPhoto(c.env.DB, c.req.param('key'), true)
  if (!photo) throw new ApiError(404, 'Not found.')
  return c.body(photo.bytes, 200, {
    'Content-Type': photo.type,
    'Cache-Control': 'private, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  })
})

export default app
