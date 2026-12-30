import { Hono } from 'hono'
import {
  EVIDENCE_FOR,
  interestInput,
  opportunityInput,
  opportunityPatch,
  opportunityStepInput,
  OPPORTUNITY_STATUSES,
  type EvidenceKind,
  type Opportunity,
  type OpportunityStatus,
} from '../../../shared/scouting.ts'
import { bostonToday } from '../../lib/dates.ts'
import { ApiError, idParam, readBody } from '../../lib/http.ts'
import { approvedTypes, detailSql, editableTrack, mineSql, notFound, requireCan } from '../../lib/scouting/access.ts'
import { scouting, type Scouting } from '../../lib/scouting/context.ts'
import { approvableSql, opportunitySelect, toOpportunity, type OpportunityRow } from '../../lib/scouting/rows.ts'
import { assertAssignable } from '../../lib/scouting/team.ts'
import type { AppEnv } from '../../types.ts'

// Opportunities: what someone could be connected to, from first mention to it happening. Which
// kinds need a review, and who gives it, is a setting. Being approved, arranged or connected
// records what people decided and did. It never gives anyone access to anything.

const app = new Hono<AppEnv>()

const visible = (ctx: Scouting) => `(${detailSql(ctx.access)} OR ${approvableSql(approvedTypes(ctx.access))})`

async function rowById(ctx: Scouting, id: number): Promise<OpportunityRow> {
  const row = await ctx.db.prepare(`${opportunitySelect(ctx.access)} WHERE o.id = ? AND ${visible(ctx)}`).bind(id).first<OpportunityRow>()
  if (!row) throw notFound()
  return row
}
const answer = async (ctx: Scouting, id: number): Promise<{ item: Opportunity | null }> => {
  // Someone who only had it to review can't open it once they've decided.
  const row = await ctx.db.prepare(`${opportunitySelect(ctx.access)} WHERE o.id = ? AND ${visible(ctx)}`).bind(id).first<OpportunityRow>()
  return { item: row && toOpportunity(ctx.access, ctx.team)(row) }
}

/** Whoever may approve this kind, to tell them it's waiting. */
async function approversOf(ctx: Scouting, type: OpportunityRow['type']): Promise<string[]> {
  const { approvers } = ctx.access.settings.opportunities[type]
  const areas = approvers.filter((approver) => approver !== 'head')
  const people = approvers.includes('head') ? [...ctx.team.heads] : []
  if (areas.length) {
    const { results } = await ctx.db
      .prepare(
        `SELECT lower(h.email) AS email, r.areas FROM role_holders h JOIN roles r ON r.id = h.role_id WHERE r.tier = 'board' AND h.email IS NOT NULL
         UNION SELECT lower(email), areas FROM admins WHERE level = 'board'`,
      )
      .all<{ email: string; areas: string }>()
    people.push(...results.filter((row) => row.areas.split(',').some((area) => (areas as string[]).includes(area)) && ctx.team.portal.has(row.email)).map((row) => row.email))
  }
  return people
}

app.get('/opportunities', async (c) => {
  const ctx = await scouting(c)
  const { status = '', type = '', scope } = c.req.query()
  if (!ctx.access.scout && !approvedTypes(ctx.access).length) throw notFound()
  const mine = scope === 'team' ? '1' : `(${mineSql(ctx.access)} OR o.owner_email = ? OR ${approvableSql(approvedTypes(ctx.access))})`
  const { results } = await ctx.db
    .prepare(`${opportunitySelect(ctx.access)} WHERE t.archived_at IS NULL AND ${visible(ctx)} AND ${mine} ORDER BY o.status IN ('connected', 'closed'), o.due_on IS NULL, o.due_on, o.id DESC LIMIT 500`)
    .bind(...(scope === 'team' ? [] : [ctx.me]))
    .all<OpportunityRow>()
  const all = results.map(toOpportunity(ctx.access, ctx.team))
  const count = (test: (item: Opportunity) => boolean) => all.filter(test).length
  return c.json({
    items: all.filter((item) => (!(OPPORTUNITY_STATUSES as readonly string[]).includes(status) || item.status === status) && (!type || item.type === type)),
    totals: {
      open: count((item) => item.status !== 'connected' && item.status !== 'closed'),
      awaiting: count((item) => item.status === 'review_requested'),
      arranged: count((item) => item.status === 'arranged'),
      connected: count((item) => item.status === 'connected'),
    },
  })
})

app.get('/opportunities/:id', async (c) => {
  const ctx = await scouting(c)
  return c.json({ item: toOpportunity(ctx.access, ctx.team)(await rowById(ctx, idParam(c))) })
})

app.post('/opportunities', async (c) => {
  const ctx = await scouting(c)
  requireCan(ctx.access, 'create_opportunities')
  const input = await readBody(c, opportunityInput)
  const track = await editableTrack(ctx.db, ctx.access, input.trackId)
  const commit = await ctx.commit()
  const id = await commit
    .first(
      `INSERT INTO scout_opportunities (track_id, type, title, context, owner_email, review_required, next_step, due_on, org_id, target_contact_id, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [track.id, input.type, input.title, input.context, ctx.me, Number(ctx.access.settings.opportunities[input.type].review), input.nextStep, input.dueOn, input.orgId, input.targetContactId, ctx.me],
      { entity: 'opportunity', trackId: track.id, action: 'created', to: input.type },
    )
    .run()
  return c.json(await answer(ctx, id), 201)
})

/** Someone who looks after the person, not only someone reviewing the request. */
async function editable(ctx: Scouting, id: number): Promise<OpportunityRow> {
  const row = await rowById(ctx, id)
  if (!row.detail) throw new ApiError(403, 'Only their scouts and the Head of Scouting can change this.')
  requireCan(ctx.access, 'create_opportunities')
  return row
}

app.patch('/opportunities/:id', async (c) => {
  const ctx = await scouting(c)
  const input = await readBody(c, opportunityPatch)
  const row = await editable(ctx, idParam(c))
  if (input.ownerEmail) {
    // Its owner has to be able to open the person it's about.
    assertAssignable(ctx.team, input.ownerEmail)
    const on = await ctx.db
      .prepare('SELECT 1 FROM scout_tracks t WHERE t.id = ? AND (t.owner_email = ? OR EXISTS (SELECT 1 FROM scout_collaborators s WHERE s.track_id = t.id AND s.email = ?))')
      .bind(row.track_id, input.ownerEmail, input.ownerEmail)
      .first()
    if (!on && !ctx.team.heads.includes(input.ownerEmail)) throw new ApiError(422, 'Share the person with them first.', { ownerEmail: 'Can’t open this person' })
  }
  // What was approved is what goes ahead: a new title or context after a review means asking again.
  if (['review_requested', 'approved'].includes(row.status) && ((input.title && input.title !== row.title) || (input.context !== undefined && input.context !== row.context))) {
    throw new ApiError(422, 'It’s been sent for review as written. Send it back first to change it.')
  }
  const values = { title: input.title, context: input.context, next_step: input.nextStep, due_on: input.dueOn, owner_email: input.ownerEmail }
  const entries = Object.entries(values).filter((entry): entry is [string, string | null] => entry[1] !== undefined)
  const commit = await ctx.commit()
  await commit
    .first(
      `UPDATE scout_opportunities SET ${[...entries.map(([column]) => `${column} = ?`), 'version = version + 1', "updated_at = datetime('now')"].join(', ')} WHERE id = ? AND version = ?`,
      [...entries.map(([, value]) => value), row.id, input.version],
      { entity: 'opportunity', id: row.id, trackId: row.track_id, action: 'updated' },
    )
    .notify([input.ownerEmail], 'assigned', 'opportunity', row.id)
    .run()
  return c.json(await answer(ctx, row.id))
})

app.post('/opportunities/:id/interest', async (c) => {
  const ctx = await scouting(c)
  const input = await readBody(c, interestInput)
  const row = await editable(ctx, idParam(c))
  if (input.on > bostonToday()) throw new ApiError(400, 'That day hasn’t happened yet.', { on: 'Pick today or earlier' })
  if (input.interest === 'confirmed' && !input.scope) throw new ApiError(400, 'Say what they agreed to.', { scope: 'What did they say yes to?' })
  if (input.interest === 'withdrawn' && row.interest !== 'confirmed') throw new ApiError(422, 'They can only withdraw an interest they confirmed.')
  const confirmed = input.interest === 'confirmed'
  // Saying no stops a review or an approval where it stands: it goes back to the start, or stays connected if it already happened.
  const stops = !confirmed && ['review_requested', 'approved'].includes(row.status)
  const commit = await ctx.commit()
  commit.first(
    `UPDATE scout_opportunities SET interest = ?, interest_scope = CASE WHEN ? THEN ? ELSE interest_scope END, interest_on = CASE WHEN ? THEN ? ELSE interest_on END,
       interest_by = CASE WHEN ? THEN ? ELSE interest_by END, withdrawn_on = ?, version = version + 1, updated_at = datetime('now')
       ${stops ? ", status = 'needs_discussion', requested_by = NULL, requested_at = NULL, approved_by = NULL, approved_at = NULL" : ''} WHERE id = ? AND version = ?`,
    [input.interest, Number(confirmed), input.scope, Number(confirmed), input.on, Number(confirmed), ctx.me, input.interest === 'withdrawn' ? input.on : null, row.id, input.version],
    { entity: 'opportunity', id: row.id, trackId: row.track_id, action: 'interest', from: row.interest, to: input.interest, on: input.on },
  )
  if (stops) commit.also({ entity: 'opportunity', id: row.id, trackId: row.track_id, action: 'status', from: row.status, to: 'needs_discussion' })
  await commit.notify([row.owner_email], 'opportunity_update', 'opportunity', row.id).run()
  return c.json(await answer(ctx, row.id))
})

/** Evidence has to be this person's own, not just some row with that number. */
async function checkEvidence(ctx: Scouting, row: OpportunityRow, kind: EvidenceKind, ref: number | null, text: string): Promise<void> {
  if (!EVIDENCE_FOR[row.type].includes(kind)) throw new ApiError(422, 'That doesn’t show this kind of opportunity happened.', { evidenceKind: 'Pick another' })
  if (kind === 'meeting' || kind === 'statement') {
    if (!text) throw new ApiError(400, 'Describe how you know.', { evidenceText: 'Required' })
    return
  }
  const person = 'SELECT id, email, member_id FROM contacts WHERE id = ?'
  const queries: Record<'intro' | 'application' | 'attendance' | 'collaboration', string> = {
    intro: `SELECT 1 FROM intros i, (${person}) c WHERE i.id = ? AND (i.lead_id = c.id OR i.member_id = c.member_id OR i.member_id = (SELECT id FROM members WHERE email = c.email))`,
    application: `SELECT 1 FROM founder_applications a, (${person}) c WHERE a.id = ? AND (a.email = c.email OR a.email = (SELECT email FROM members WHERE id = c.member_id))`,
    attendance: `SELECT 1 FROM event_participation a, (${person}) c WHERE a.id = ? AND a.contact_id = c.id AND a.attendance = 'attended'`,
    collaboration: `SELECT 1 FROM campus_people x JOIN campus_relationships r ON r.id = x.relationship_id AND r.kind = 'collaboration', (${person}) c WHERE x.relationship_id = ? AND x.contact_id = c.id`,
  }
  // The person's id comes first in every query above.
  if (ref === null || !(await ctx.db.prepare(queries[kind]).bind(row.contact_id, ref).first())) throw new ApiError(422, 'That isn’t this person’s.', { evidenceRef: 'Pick one of theirs' })
}

/** What this person has that could show it happened, for the form. */
app.get('/opportunities/:id/evidence', async (c) => {
  const ctx = await scouting(c)
  const row = await editable(ctx, idParam(c))
  const [intros, applications, events, collaborations] = await ctx.db.batch<{ id: number; label: string }>([
    ctx.db
      .prepare(`SELECT i.id, 'Intro to ' || t.name AS label FROM intros i JOIN contacts t ON t.id = i.contact_id JOIN contacts c ON c.id = ? WHERE i.lead_id = c.id OR i.member_id = c.member_id OR i.member_id = (SELECT id FROM members WHERE email = c.email)`)
      .bind(row.contact_id),
    ctx.db.prepare(`SELECT a.id, a.company AS label FROM founder_applications a JOIN contacts c ON c.id = ? WHERE a.email = c.email OR a.email = (SELECT email FROM members WHERE id = c.member_id)`).bind(row.contact_id),
    ctx.db.prepare(`SELECT a.id, e.title || ', ' || e.date AS label FROM event_participation a JOIN events e ON e.id = a.event_id WHERE a.contact_id = ? AND a.attendance = 'attended'`).bind(row.contact_id),
    ctx.db.prepare(`SELECT r.id, r.title AS label FROM campus_people x JOIN campus_relationships r ON r.id = x.relationship_id WHERE x.contact_id = ? AND r.kind = 'collaboration'`).bind(row.contact_id),
  ])
  return c.json({ intro: intros.results, application: applications.results, attendance: events.results, collaboration: collaborations.results })
})

app.post('/opportunities/:id/step', async (c) => {
  const ctx = await scouting(c)
  const { me, access } = ctx
  const input = await readBody(c, opportunityStepInput)
  const row = await rowById(ctx, idParam(c))
  const base = { entity: 'opportunity' as const, id: row.id, trackId: row.track_id }
  const commit = await ctx.commit()
  const move = (to: OpportunityStatus, sets: string, params: (string | number | null)[], extra: { reason?: string; on?: string; credited?: string } = {}) =>
    commit.first(`UPDATE scout_opportunities SET status = ?, ${sets} version = version + 1, updated_at = datetime('now') WHERE id = ? AND version = ?`, [to, ...params, row.id, input.version], { ...base, action: 'status', from: row.status, to, ...extra })

  if (input.step === 'approve' || input.step === 'send_back') {
    if (!access.approves(row.type)) throw new ApiError(403, 'Someone who approves this kind has to decide.')
    if (row.status !== 'review_requested') throw new ApiError(409, 'It isn’t waiting on a review.')
    if (input.step === 'approve') {
      // Not whoever asked, and not whoever has it: a collaborator asking on their behalf doesn't change whose it is.
      if (row.requested_by?.toLowerCase() === me || row.owner_email.toLowerCase() === me || row.track_owner?.toLowerCase() === me) throw new ApiError(403, 'Someone other than whoever asked, or whoever looks after them, has to approve it.')
      move('approved', "approved_by = ?, approved_at = datetime('now'),", [me])
    } else {
      move('needs_discussion', "requested_by = NULL, requested_at = NULL, next_step = ?,", [input.comment.slice(0, 300)])
    }
    commit.notify([row.owner_email, row.requested_by], 'opportunity_decided', 'opportunity', row.id)
  } else {
    if (!row.detail) throw new ApiError(403, 'Only their scouts and the Head of Scouting can change this.')
    requireCan(access, 'create_opportunities')
    // Today's policy decides for anything not yet under way, whatever it was when this was added.
    const review = access.settings.opportunities[row.type].review
    if (input.step === 'request_review') {
      if (row.interest !== 'confirmed') throw new ApiError(422, 'Record that they’re interested first.')
      move('review_requested', "requested_by = ?, requested_at = datetime('now'), review_required = 1,", [me])
      commit.notify(await approversOf(ctx, row.type), 'opportunity_review', 'opportunity', row.id)
    } else if (input.step === 'arrange') {
      if (row.status === 'needs_discussion' && review) throw new ApiError(422, 'This kind needs a review first.')
      if (row.interest !== 'confirmed') throw new ApiError(422, 'Record that they’re interested first.')
      move('arranged', `arranged_by = ?, arranged_at = datetime('now'), review_required = ${row.status === 'needs_discussion' ? 0 : 'review_required'},`, [me])
    } else if (input.step === 'connect') {
      if (input.on > bostonToday()) throw new ApiError(400, 'That day hasn’t happened yet.', { on: 'Pick today or earlier' })
      await checkEvidence(ctx, row, input.evidenceKind, input.evidenceRef, input.evidenceText)
      move(
        'connected',
        'connected_on = ?, connected_by = ?, credited_email = ?, outcome = ?, evidence_kind = ?, evidence_ref = ?, evidence_text = ?,',
        [input.on, me, row.owner_email, input.outcome, input.evidenceKind, input.evidenceRef, input.evidenceText],
        { on: input.on, credited: row.owner_email },
      )
      commit.notify([row.owner_email, ...ctx.team.heads], 'opportunity_update', 'opportunity', row.id)
    } else if (input.step === 'close') {
      if (row.status === 'connected') throw new ApiError(409, 'It’s already connected.')
      move('closed', 'close_reason = ?,', [input.reason], { reason: input.reason })
    } else {
      if (row.status !== 'closed') throw new ApiError(409, 'Only a closed one can be opened again.')
      // The old approval was for then. It stays in history, and this starts over.
      move('needs_discussion', "close_reason = '', requested_by = NULL, requested_at = NULL, approved_by = NULL, approved_at = NULL, arranged_by = NULL, arranged_at = NULL,", [])
    }
  }
  await commit.run()
  return c.json(await answer(ctx, row.id))
})

export default app
