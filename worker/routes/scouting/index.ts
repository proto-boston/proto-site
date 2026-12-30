import { Hono } from 'hono'
import type { ScoutingMe } from '../../../shared/scouting.ts'
import { ApiError } from '../../lib/http.ts'
import { approvedTypes, permissionsOf, scoutingOn } from '../../lib/scouting/access.ts'
import { scouting } from '../../lib/scouting/context.ts'
import { mediaStore } from '../../lib/scouting/media.ts'
import { unreadCount } from '../../lib/scouting/notifications.ts'
import type { AppEnv } from '../../types.ts'
import campus from './campus.ts'
import content from './content.ts'
import directory from './directory.ts'
import engagement, { checkinHook } from './engagement.ts'
import fit from './fit.ts'
import opportunities from './opportunities.ts'
import reports from './reports.ts'
import requests from './requests.ts'
import wins from './wins.ts'
import work from './work.ts'

// Talent Scouting: everything under /api/admin/scouting, plus the check-in form's hook. The portal's
// own checks (signed in, same origin) have already run. Each route then asks lib/scouting/access.ts.

const PATH = '/api/admin/scouting'
const app = new Hono<AppEnv>()

app.use(`${PATH}/*`, async (c, next) => {
  if (!scoutingOn(c.env)) throw new ApiError(404, 'Not found.')
  await next()
  // Private by nature: nothing between the Worker and the person keeps a copy.
  c.res.headers.set('Cache-Control', 'private, no-store')
})

app.get(`${PATH}/me`, async (c) => {
  const ctx = await scouting(c)
  const { access } = ctx
  const helper = await ctx.db.prepare('SELECT 1 FROM event_checkin_helpers WHERE email = ? LIMIT 1').bind(ctx.me).first()
  const me: ScoutingMe = {
    email: access.email,
    role: access.role,
    can: permissionsOf(access),
    reviewer: access.reviewer,
    publisher: access.publisher,
    checkin: access.checkin || helper !== null,
    approves: approvedTypes(access),
    uploads: mediaStore(c.env).uploads,
    unread: await unreadCount(ctx),
    settings: access.settings,
  }
  return c.json(me)
})

for (const part of [directory, requests, campus, engagement, opportunities, work, fit, content, reports, wins]) app.route(PATH, part)
app.route('/', checkinHook)

export default app
