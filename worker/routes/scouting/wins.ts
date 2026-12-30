import { Hono } from 'hono'
import { winApprovalInput, winConsentInput, winVerifyInput } from '../../../shared/scouting.ts'
import { ApiError, idParam, readBody } from '../../lib/http.ts'
import { requireScout } from '../../lib/scouting/access.ts'
import { scouting } from '../../lib/scouting/context.ts'
import { approveSql, consentGone, winCheck, winMarks } from '../../lib/scouting/wins.ts'
import type { AppEnv } from '../../types.ts'

// The checks on a win: whether it's been verified, who has agreed to be on it, and the two approvals.
// Putting it on the site is still the Wins editor's Published switch, which asks for all of them.

const app = new Hono<AppEnv>()

const STALE = 'Someone changed this win while you were looking. Reload it and read it again.'

app.get('/wins', async (c) => {
  const ctx = await scouting(c)
  return c.json({ items: await winMarks(ctx.db, ctx.team) })
})
app.get('/wins/:id', async (c) => {
  const ctx = await scouting(c)
  return c.json({ item: await winCheck(ctx.db, ctx.access, c.var.admin, ctx.team, idParam(c)) })
})

/** Someone who scouts looked into it, and says how they know. It says nothing about publishing. */
app.put('/wins/:id/verification', async (c) => {
  const ctx = await scouting(c)
  requireScout(ctx.access)
  const id = idParam(c)
  const input = await readBody(c, winVerifyInput)
  const now = await winCheck(ctx.db, ctx.access, c.var.admin, ctx.team, id)
  if (now.version !== input.version) throw new ApiError(409, STALE)
  if (input.verified && !input.evidence) throw new ApiError(400, 'Say how you know.', { evidence: 'A results page, a photo, who confirmed it' })
  const commit = await ctx.commit()
  commit.first(
    input.verified
      ? `INSERT INTO win_reviews (win_id, verified_by, verified_at, verified_evidence) SELECT id, ?1, datetime('now'), ?2 FROM wins WHERE id = ?3 AND (?4 = 0 OR EXISTS (SELECT 1 FROM win_reviews WHERE win_id = ?3))
         ON CONFLICT (win_id) DO UPDATE SET verified_by = excluded.verified_by, verified_at = excluded.verified_at, verified_evidence = excluded.verified_evidence WHERE version = ?4`
      : `UPDATE win_reviews SET verified_by = NULL, verified_at = NULL, verified_evidence = '' WHERE ?1 = ?1 AND ?2 = ?2 AND win_id = ?3 AND version = ?4 AND verified_by IS NOT NULL`,
    [ctx.me, input.evidence, id, input.version],
    { entity: 'win', id, action: input.verified ? 'verified' : 'unverified' },
  )
  await commit.run()
  return c.json({ item: await winCheck(ctx.db, ctx.access, c.var.admin, ctx.team, id) })
})

app.put('/wins/:id/consents', async (c) => {
  const ctx = await scouting(c)
  const id = idParam(c)
  const input = await readBody(c, winConsentInput)
  if (input.status === 'given' && !input.evidence) throw new ApiError(400, 'Say how they agreed.', { evidence: 'An email, a message, in person on a day' })
  await winCheck(ctx.db, ctx.access, c.var.admin, ctx.team, id)
  const commit = await ctx.commit()
  commit.first(
    `INSERT INTO win_consents (win_id, person_name, status, evidence, recorded_by) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (win_id, person_name) DO UPDATE SET status = excluded.status, evidence = CASE WHEN excluded.evidence = '' THEN evidence ELSE excluded.evidence END, recorded_by = excluded.recorded_by, updated_at = datetime('now')`,
    [id, input.name, input.status, input.evidence, ctx.me],
    { entity: 'win', id, action: 'consent', to: input.status },
  )
  if (input.status !== 'given') commit.add(consentGone(ctx.db, String(id), commit.gate))
  await commit.run()
  return c.json({ item: await winCheck(ctx.db, ctx.access, c.var.admin, ctx.team, id) })
})

app.post('/wins/:id/approvals', async (c) => {
  const ctx = await scouting(c)
  const { access, me, db } = ctx
  const id = idParam(c)
  const input = await readBody(c, winApprovalInput)
  // Any scout's will do, the Head and admins included. The last word is an actual admin's or owner's.
  if (input.as === 'scout') requireScout(access)
  else if (access.role !== 'admin') throw new ApiError(403, 'An admin or owner gives the final approval.')
  const now = await winCheck(db, access, c.var.admin, ctx.team, id)
  if (now.version !== input.version) throw new ApiError(409, STALE)
  if (now.published) throw new ApiError(409, 'It’s on the site. Switch Published off first.')
  const commit = await ctx.commit()
  if (!input.give) {
    if (!now[input.as]) throw new ApiError(409, 'There’s nothing to take back.')
    commit.first(
      `UPDATE win_reviews SET ${input.as === 'scout' ? 'scout_by = NULL, scout_at = NULL, ' : ''}admin_by = NULL, admin_at = NULL WHERE win_id = ? AND version = ? AND ${input.as}_by IS NOT NULL`,
      [id, input.version],
      { entity: 'win', id, action: 'approval_withdrawn', to: input.as },
    )
  } else {
    if (now[input.as]) throw new ApiError(409, 'It already has that approval.')
    if (input.as === 'admin') {
      if (!now.consented) throw new ApiError(422, 'Everyone named has to have agreed first.')
      if (!now.scout) throw new ApiError(422, 'A scout approves it first.')
      if (now.scout.by.email === me) throw new ApiError(403, 'You gave the scout’s approval, so another admin gives the final one.')
    }
    commit.first(approveSql(input.as), [me, id, input.version], { entity: 'win', id, action: 'approved', to: input.as })
  }
  await commit.run()
  return c.json({ item: await winCheck(db, access, c.var.admin, ctx.team, id) })
})

export default app
