import { Hono } from 'hono'
import {
  messageInput,
  requestInput,
  requestStatusInput,
  type RecordRef,
  type RequestStatus,
  type RequestType,
  type ScoutRequest,
} from '../../../shared/scouting.ts'
import { bostonToday } from '../../lib/dates.ts'
import { ApiError, idParam, readBody } from '../../lib/http.ts'
import { inList } from '../../lib/people.ts'
import { campusFor, editableTrack, notFound, requireScout, trackFor, type Access } from '../../lib/scouting/access.ts'
import { scouting, type Scouting } from '../../lib/scouting/context.ts'
import { assertAssignable } from '../../lib/scouting/team.ts'
import { afterMove, MOVABLE_TABLE, ownerChange, type Movable } from '../../lib/scouting/transfers.ts'
import type { AppEnv } from '../../types.ts'

// Asking another scout for something: a review, help, an introduction, or for a record to change
// hands. A handoff or an exchange is settled by one person, either the recipient or the Head.

const app = new Hono<AppEnv>()

const isTransfer = (type: RequestType) => type === 'handoff' || type === 'exchange'

interface RequestRow {
  id: number
  type: RequestType
  title: string
  context: string
  from_email: string
  to_email: string
  due_on: string | null
  status: RequestStatus
  track_id: number | null
  campus_id: number | null
  objective_id: number | null
  opportunity_id: number | null
  content_id: number | null
  swap_track_id: number | null
  swap_campus_id: number | null
  from_owner: string | null
  new_owner: string | null
  decided_by: string | null
  version: number
  track_name: string | null
  track_person: number | null
  campus_name: string | null
  objective_name: string | null
  opportunity_name: string | null
  opportunity_person: number | null
  content_name: string | null
  swap_track_name: string | null
  swap_track_person: number | null
  swap_campus_name: string | null
}

const PERSON_OF = (track: string) => `(SELECT c.name FROM scout_tracks t JOIN scout_profiles p ON p.id = t.profile_id JOIN contacts c ON c.id = p.contact_id WHERE t.id = ${track})`
const PERSON_ID_OF = (track: string) => `(SELECT p.contact_id FROM scout_tracks t JOIN scout_profiles p ON p.id = t.profile_id WHERE t.id = ${track})`
const CAMPUS_OF = (campus: string) => `(SELECT COALESCE(o.name, r.title) FROM campus_relationships r LEFT JOIN orgs o ON o.id = r.org_id WHERE r.id = ${campus})`
const SELECT = `SELECT q.*, ${PERSON_OF('q.track_id')} AS track_name, ${PERSON_ID_OF('q.track_id')} AS track_person, ${CAMPUS_OF('q.campus_id')} AS campus_name,
  (SELECT title FROM scout_objectives WHERE id = q.objective_id) AS objective_name, (SELECT title FROM scout_opportunities WHERE id = q.opportunity_id) AS opportunity_name,
  ${PERSON_ID_OF('(SELECT track_id FROM scout_opportunities WHERE id = q.opportunity_id)')} AS opportunity_person,
  (SELECT r.title FROM content_revisions r JOIN content_items i ON i.id = r.item_id AND i.revision = r.revision WHERE i.id = q.content_id) AS content_name,
  ${PERSON_OF('q.swap_track_id')} AS swap_track_name, ${PERSON_ID_OF('q.swap_track_id')} AS swap_track_person, ${CAMPUS_OF('q.swap_campus_id')} AS swap_campus_name
  FROM scout_requests q`

/** What this viewer may move a request to. The database checks the order of steps again. */
function stepsFor(row: RequestRow, access: Access): RequestStatus[] {
  const me = access.email
  const sender = row.from_email.toLowerCase() === me
  const recipient = row.to_email.toLowerCase() === me
  const head = access.can('assign')
  const steps: RequestStatus[] = []
  if (isTransfer(row.type)) {
    if (row.status !== 'open') return []
    if (recipient || head) steps.push('accepted', 'declined')
    if (sender) steps.push('cancelled')
    return steps
  }
  if (recipient || head) {
    if (row.status === 'open') steps.push('accepted', 'in_progress', 'done', 'declined')
    if (row.status === 'accepted') steps.push('in_progress', 'done')
    if (row.status === 'in_progress') steps.push('done', 'declined')
  }
  if (sender && ['open', 'accepted', 'in_progress'].includes(row.status)) steps.push('cancelled')
  if (head && row.status === 'open') steps.push('expired')
  return steps
}

export async function loadRequests({ db, access, team, me }: Scouting, where: string, params: (string | number)[]): Promise<ScoutRequest[]> {
  // Between the two of them, and the Head. A request names its record on purpose: sending one shares that much.
  const mine = access.can('assign') ? '1' : '(q.from_email = ? OR q.to_email = ?)'
  const { results } = await db
    .prepare(`${SELECT} WHERE ${mine} AND ${where} ORDER BY q.status IN ('open', 'accepted', 'in_progress') DESC, q.due_on IS NULL, q.due_on, q.id DESC LIMIT 200`)
    .bind(...(access.can('assign') ? [] : [me, me]), ...params)
    .all<RequestRow>()
  const ids = results.slice(0, 90).map((row) => row.id)
  const { results: messages } = await db
    .prepare(`SELECT id, request_id, author_email, body, created_at FROM scout_request_messages WHERE request_id IN ${inList(ids)} ORDER BY id`)
    .bind(...ids)
    .all<{ id: number; request_id: number; author_email: string; body: string; created_at: string }>()
  const today = bostonToday()
  return results.map((row) => {
    const record: ScoutRequest['record'] = row.track_id
      ? { kind: 'track', id: row.track_id, label: row.track_name ?? '', personId: row.track_person }
      : row.campus_id
        ? { kind: 'campus', id: row.campus_id, label: row.campus_name ?? '', personId: null }
        : row.objective_id
          ? { kind: 'objective', id: row.objective_id, label: row.objective_name ?? '', personId: null }
          : row.opportunity_id
            ? { kind: 'opportunity', id: row.opportunity_id, label: row.opportunity_name ?? '', personId: row.opportunity_person }
            : row.content_id
              ? { kind: 'content', id: row.content_id, label: row.content_name ?? '', personId: null }
              : null
    const live = ['open', 'accepted', 'in_progress'].includes(row.status)
    return {
      id: row.id,
      type: row.type,
      title: row.title,
      context: row.context,
      from: team.mate(row.from_email),
      to: team.mate(row.to_email),
      dueOn: row.due_on,
      overdue: live && row.due_on !== null && row.due_on < today,
      status: row.status,
      record,
      swap: row.swap_track_id
        ? { kind: 'track' as const, id: row.swap_track_id, label: row.swap_track_name ?? '', personId: row.swap_track_person }
        : row.swap_campus_id
          ? { kind: 'campus' as const, id: row.swap_campus_id, label: row.swap_campus_name ?? '', personId: null }
          : null,
      newOwner: team.maybe(row.new_owner),
      decidedBy: team.maybe(row.decided_by),
      version: row.version,
      messages: messages.filter((message) => message.request_id === row.id).map((message) => ({ id: message.id, by: team.mate(message.author_email), body: message.body, at: message.created_at })),
      steps: stepsFor(row, access),
    }
  })
}

async function requestById(ctx: Scouting, id: number): Promise<ScoutRequest> {
  const [item] = await loadRequests(ctx, 'q.id = ?', [id])
  if (!item) throw notFound()
  return item
}

/** Who has a record now, for something this viewer may at least know about. */
async function ownerOf(ctx: Scouting, ref: RecordRef): Promise<{ owner: string | null; trackId: number | null }> {
  if (ref.kind === 'track') {
    const track = await trackFor(ctx.db, ctx.access, ref.id)
    return { owner: track.owner_email?.toLowerCase() ?? null, trackId: track.id }
  }
  if (ref.kind === 'campus') return { owner: (await campusFor(ctx.db, ctx.access, ref.id)).owner_email?.toLowerCase() ?? null, trackId: null }
  const row = await ctx.db.prepare('SELECT owner_email FROM scout_objectives WHERE id = ? AND archived_at IS NULL').bind(ref.id).first<{ owner_email: string | null }>()
  if (!row) throw notFound()
  return { owner: row.owner_email?.toLowerCase() ?? null, trackId: null }
}

/** Someone may attach what they can open. An opportunity or a submission follows its own rules. */
async function assertAttachable(ctx: Scouting, ref: RecordRef): Promise<number | null> {
  if (ref.kind === 'opportunity') {
    const row = await ctx.db.prepare('SELECT track_id FROM scout_opportunities WHERE id = ?').bind(ref.id).first<{ track_id: number }>()
    if (!row) throw notFound()
    return (await editableTrack(ctx.db, ctx.access, row.track_id)).id
  }
  if (ref.kind === 'content') {
    const row = await ctx.db.prepare('SELECT owner_email FROM content_items WHERE id = ?').bind(ref.id).first<{ owner_email: string }>()
    if (!row || (row.owner_email.toLowerCase() !== ctx.me && !ctx.access.reviewer && !ctx.access.publisher)) throw notFound()
    return null
  }
  return (await ownerOf(ctx, ref)).trackId
}

async function create(ctx: Scouting, input: { type: RequestType; title: string; context: string; to: string; dueOn: string | null; record: RecordRef | null; swap: RecordRef | null }, part = ''): Promise<number> {
  const { me, team } = ctx
  assertAssignable(team, input.to, 'to')
  if (input.to === me) throw new ApiError(422, 'Pick someone other than yourself.', { to: 'Pick a teammate' })
  let trackId: number | null = null
  let from: string | null = null
  let next: string | null = null
  if (isTransfer(input.type)) {
    const { record, swap } = input
    if (!record || !['track', 'campus', 'objective'].includes(record.kind)) throw new ApiError(400, 'Pick what’s changing hands.', { record: 'Required' })
    const now = await ownerOf(ctx, record)
    trackId = now.trackId
    if (!now.owner) throw new ApiError(422, 'Nobody has this one yet. Claim it, or ask the Head of Scouting to assign it.')
    // Offering your own, or asking for one the recipient has. Nobody can move a record between two other people.
    if (now.owner !== me && now.owner !== input.to) throw new ApiError(422, `${team.mate(now.owner).name} has this one, so ask them.`, { to: 'Ask its scout' })
    from = now.owner
    next = now.owner === me ? input.to : me
    if (input.type === 'exchange') {
      if (!swap || (swap.kind !== 'track' && swap.kind !== 'campus')) throw new ApiError(400, 'Pick what comes back in exchange.', { swap: 'Required' })
      if ((await ownerOf(ctx, swap)).owner !== next) throw new ApiError(422, `${team.mate(next).name} doesn’t have that one.`, { swap: 'Pick another' })
    }
  } else if (input.record) trackId = await assertAttachable(ctx, input.record)

  const column = (kind: RecordRef['kind']) => (input.record?.kind === kind ? input.record.id : null)
  const commit = await ctx.commit(part)
  return commit
    .first(
      `INSERT INTO scout_requests (type, title, context, from_email, to_email, due_on, track_id, campus_id, objective_id, opportunity_id, content_id, swap_track_id, swap_campus_id, from_owner, new_owner)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.type, input.title, input.context, me, input.to, input.dueOn, column('track'), column('campus'), column('objective'), column('opportunity'), column('content'),
        input.type === 'exchange' && input.swap?.kind === 'track' ? input.swap.id : null, input.type === 'exchange' && input.swap?.kind === 'campus' ? input.swap.id : null, from, next,
      ],
      { entity: 'request', trackId, action: 'created', to: input.to },
    )
    .notify([input.to], 'request_new', 'request')
    .run()
}

/** Offer something of yours to another scout. Used where picking someone else means asking them. */
export const proposeTransfer = (ctx: Scouting, kind: Movable, id: number, to: string, title: string, part = '') =>
  create(ctx, { type: 'handoff', title, context: '', to, dueOn: null, record: { kind, id }, swap: null }, part)

app.get('/requests', async (c) => {
  const ctx = await scouting(c)
  requireScout(ctx.access)
  const box = c.req.query('box')
  const items = await loadRequests(ctx, box === 'incoming' ? 'q.to_email = ?' : box === 'sent' ? 'q.from_email = ?' : '1', box === 'incoming' || box === 'sent' ? [ctx.me] : [])
  return c.json({ items })
})
app.get('/requests/:id', async (c) => {
  const ctx = await scouting(c)
  requireScout(ctx.access)
  return c.json({ item: await requestById(ctx, idParam(c)) })
})
app.post('/requests', async (c) => {
  const ctx = await scouting(c)
  requireScout(ctx.access)
  const id = await create(ctx, await readBody(c, requestInput))
  return c.json({ item: await requestById(ctx, id) }, 201)
})

app.post('/requests/:id/status', async (c) => {
  const ctx = await scouting(c)
  requireScout(ctx.access)
  const { access, me } = ctx
  const id = idParam(c)
  const input = await readBody(c, requestStatusInput)
  const item = await requestById(ctx, id)
  if (item.version !== input.version) throw new ApiError(409, 'Someone changed this while you were working. Reload it and try again.')
  if (!item.steps.includes(input.status)) throw new ApiError(item.steps.length ? 422 : 403, 'You can’t move this request there.')
  const others = [item.from.email, item.to.email]
  const trackId = item.record?.kind === 'track' ? item.record.id : null

  if (!isTransfer(item.type) || input.status !== 'accepted') {
    const commit = await ctx.commit()
    await commit
      .first(`UPDATE scout_requests SET status = ?, version = version + 1, updated_at = datetime('now') WHERE id = ? AND version = ?`, [input.status, id, input.version], { entity: 'request', id, trackId, action: 'status', from: item.status, to: input.status })
      .notify(others, 'request_update', 'request', id)
      .run()
    return c.json({ item: await requestById(ctx, id) })
  }

  // One decision moves the record: the recipient's, or the Head's.
  const moves = [
    { kind: item.record!.kind as Movable, id: item.record!.id, from: '', to: item.newOwner!.email },
    ...(item.swap ? [{ kind: item.swap.kind as Movable, id: item.swap.id, from: item.newOwner!.email, to: '' }] : []),
  ]
  const { from_owner: from } = (await ctx.db.prepare('SELECT lower(from_owner) AS from_owner FROM scout_requests WHERE id = ?').bind(id).first<{ from_owner: string }>())!
  moves[0].from = from
  if (moves[1]) moves[1].to = from
  for (const move of moves) assertAssignable(ctx.team, move.to, 'to')
  const as = item.to.email === me ? 'recipient' : 'head'
  if (as === 'head' && !access.can('assign')) throw new ApiError(403, 'Only the recipient or the Head of Scouting can settle this.')
  const commit = await ctx.commit()
  commit.first(
    // Still with whoever had it when this was asked, or nothing happens at all.
    `UPDATE scout_requests SET status = 'done', decided_by = ?, decided_as = ?, decided_at = datetime('now'), version = version + 1, updated_at = datetime('now')
     WHERE id = ? AND version = ? AND status = 'open' ${moves.map((move) => `AND EXISTS (SELECT 1 FROM ${MOVABLE_TABLE[move.kind]} WHERE id = ? AND owner_email = ?)`).join(' ')}`,
    [me, as, id, input.version, ...moves.flatMap((move) => [move.id, move.from])],
    { entity: 'request', id, trackId, action: 'status', from: 'open', to: 'done', reason: as },
  )
  for (const move of moves) {
    commit
      .and(`UPDATE ${MOVABLE_TABLE[move.kind]} SET owner_email = ?, version = version + 1 WHERE id = ? AND owner_email = ? AND ${commit.gate}`, [move.to, move.id, move.from])
      .also(ownerChange(move.kind, move.id, move.from, move.to, item.type))
    afterMove(commit, move.kind, move.id, move.from, move.to, id)
  }
  await commit.notify(others, 'request_update', 'request', id).run()
  return c.json({ item: await requestById(ctx, id) })
})

app.post('/requests/:id/messages', async (c) => {
  const ctx = await scouting(c)
  requireScout(ctx.access)
  const id = idParam(c)
  const { body } = await readBody(c, messageInput)
  const item = await requestById(ctx, id)
  if (item.status === 'cancelled' || item.status === 'expired') throw new ApiError(409, 'This request is closed.')
  const commit = await ctx.commit()
  await commit
    .first('INSERT INTO scout_request_messages (request_id, author_email, body) VALUES (?, ?, ?)', [id, ctx.me, body], { entity: 'request', id, action: 'message' })
    .notify([item.from.email, item.to.email], 'request_message', 'request', id)
    .run()
  return c.json({ item: await requestById(ctx, id) }, 201)
})

export default app
