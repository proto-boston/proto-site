import { Hono } from 'hono'
import {
  METRICS,
  monthInput,
  objectiveInput,
  objectivePatch,
  postInput,
  targetsInput,
  taskInput,
  taskPatch,
  type BoardView,
  type Dashboard,
  type Metric,
  type Objective,
  type Post,
  type ScoutCard,
  type ScoutProfile,
  type TargetCard,
} from '../../../shared/scouting.ts'
import { bostonToday } from '../../lib/dates.ts'
import { ApiError, idParam, readBody } from '../../lib/http.ts'
import { campusFor, campusMineSql, detailSql, editableTrack, lit, mineListSql, notFound, requireCan, requireScout, summarySql } from '../../lib/scouting/access.ts'
import { kept } from '../../lib/scouting/cache.ts'
import { monthRange, scouting, type Scouting } from '../../lib/scouting/context.ts'
import { tally, type Tally } from '../../lib/scouting/metrics.ts'
import { loadNotifications, markRead } from '../../lib/scouting/notifications.ts'
import { loadQueue } from '../../lib/scouting/queue.ts'
import { loadSchedules, smallNumber } from '../../lib/scouting/reports.ts'
import { toTask, type TaskRow } from '../../lib/scouting/rows.ts'
import { assertAssignable } from '../../lib/scouting/team.ts'
import { parseTrov } from '../../lib/scouting/trov.ts'
import type { AppEnv } from '../../types.ts'
import { proposeTransfer } from './requests.ts'

// The day-to-day: the dashboard, the work queue, tasks, targets, objectives, announcements and
// notes, notifications, and the scouts themselves.

const app = new Hono<AppEnv>()

const monthOf = (value: string | undefined) => monthInput.safeParse(value).data ?? bostonToday().slice(0, 7)

// ---- Posts -------------------------------------------------------------------------------------

async function loadPosts({ db, access, team, me }: Scouting, kind: 'announcement' | 'team_note'): Promise<Post[]> {
  const { results } = await db
    .prepare(`SELECT * FROM scout_posts WHERE kind = ? AND archived_at IS NULL AND (expires_at IS NULL OR expires_at >= ?) ORDER BY important DESC, id DESC LIMIT 30`)
    .bind(kind, bostonToday())
    .all<{ id: number; title: string; body: string; important: number; author_email: string; created_at: string }>()
  return results.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    important: row.important === 1,
    by: team.mate(row.author_email),
    at: row.created_at,
    canEdit: row.author_email.toLowerCase() === me || access.can('announce'),
  }))
}

app.get('/posts', async (c) => {
  const ctx = await scouting(c)
  requireScout(ctx.access)
  return c.json({ items: await loadPosts(ctx, 'team_note') })
})
app.post('/posts', async (c) => {
  const ctx = await scouting(c)
  const { access, me, team } = ctx
  requireScout(access)
  const input = await readBody(c, postInput)
  if (input.kind === 'announcement') {
    requireCan(access, 'announce')
    if (!input.title) throw new ApiError(400, 'Check the highlighted fields.', { title: 'Required' })
  }
  const commit = await ctx.commit()
  commit.first('INSERT INTO scout_posts (kind, title, body, important, author_email, expires_at) VALUES (?, ?, ?, ?, ?, ?)', [input.kind, input.title, input.body, Number(input.important), me, input.expiresOn], { entity: 'post', action: 'created', to: input.kind })
  if (input.kind === 'announcement') commit.notify(team.roster.map((entry) => entry.email), 'announcement', 'post')
  await commit.run()
  return c.json({ items: await loadPosts(ctx, input.kind) }, 201)
})
app.delete('/posts/:id', async (c) => {
  const ctx = await scouting(c)
  requireScout(ctx.access)
  const id = idParam(c)
  const row = await ctx.db.prepare('SELECT author_email FROM scout_posts WHERE id = ? AND archived_at IS NULL').bind(id).first<{ author_email: string }>()
  if (!row) throw notFound()
  if (row.author_email.toLowerCase() !== ctx.me) requireCan(ctx.access, 'announce')
  const commit = await ctx.commit()
  await commit.first("UPDATE scout_posts SET archived_at = datetime('now') WHERE id = ? AND archived_at IS NULL", [id], { entity: 'post', id, action: 'archived' }).run()
  return c.body(null, 204)
})

// ---- Targets -----------------------------------------------------------------------------------------

type TargetRow = { metric: Metric; scout_email: string; target: number | null; proposed: number | null }
async function loadTargets(db: D1Database, month: string): Promise<TargetRow[]> {
  const { results } = await db.prepare('SELECT metric, lower(scout_email) AS scout_email, target, proposed FROM scout_targets WHERE month = ?').bind(month).all<TargetRow>()
  return results
}
function cardsFor(metrics: readonly Metric[], targets: TargetRow[], counts: Tally, email: string | null): TargetCard[] {
  return metrics.map((metric) => {
    const row = targets.find((entry) => entry.metric === metric && entry.scout_email === (email ?? ''))
    return { metric, actual: (email ? counts.of(email) : counts.team)[metric], target: row?.target ?? null, proposed: row?.proposed ?? null }
  })
}

app.put('/targets', async (c) => {
  const ctx = await scouting(c)
  const { access, me, team } = ctx
  requireScout(access)
  const input = await readBody(c, targetsInput)
  const scout = input.scoutEmail
  if (scout) assertAssignable(team, scout, 'scoutEmail')
  const official = access.can('set_targets')
  // A scout can ask for their own numbers. They count once the Head sets them.
  if (!official && scout !== me) throw new ApiError(403, 'You can propose your own targets. The Head of Scouting sets everyone else’s.')
  const current = await loadTargets(ctx.db, input.month)
  let told = false
  for (const [metric, value] of Object.entries(input.targets) as [Metric, number | null][]) {
    const row = current.find((entry) => entry.metric === metric && entry.scout_email === (scout ?? ''))
    if (value === null) {
      // Left empty: a scout takes back what they asked for, and whoever sets targets takes the whole thing away.
      if (!row || (!official && row.proposed === null)) continue
      const commit = await ctx.commit(`:${metric}`)
      const whole = official || row.target === null
      commit.first(
        whole ? 'DELETE FROM scout_targets WHERE month = ? AND metric = ? AND scout_email = ?' : `UPDATE scout_targets SET proposed = NULL, proposed_at = NULL, version = version + 1, updated_at = datetime('now') WHERE month = ? AND metric = ? AND scout_email = ?`,
        [input.month, metric, scout ?? ''],
        { entity: 'target', id: 0, action: official ? 'removed' : 'withdrawn', from: String(row.target ?? row.proposed ?? ''), reason: `${input.month}.${metric}`, credited: scout },
      )
      await commit.run()
      continue
    }
    if (official ? row?.target === value && row.proposed === null : (row?.proposed ?? row?.target) === value) continue
    const commit = await ctx.commit(`:${metric}`)
    commit.first(
      official
        ? `INSERT INTO scout_targets (month, metric, scout_email, target, set_by) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (month, metric, scout_email) DO UPDATE SET target = excluded.target, proposed = NULL, proposed_at = NULL, set_by = excluded.set_by, version = version + 1, updated_at = datetime('now')`
        : `INSERT INTO scout_targets (month, metric, scout_email, proposed, set_by, proposed_at) VALUES (?, ?, ?, ?, ?, datetime('now'))
           ON CONFLICT (month, metric, scout_email) DO UPDATE SET proposed = excluded.proposed, proposed_at = excluded.proposed_at, version = version + 1, updated_at = datetime('now')`,
      [input.month, metric, scout ?? '', value, me],
      { entity: 'target', id: 0, action: official ? 'set' : 'proposed', from: String(row?.target ?? ''), to: String(value), reason: `${input.month}.${metric}`, credited: scout },
    )
    // One notification for the lot, not one per number.
    if (!told) commit.notify(official ? [scout] : team.heads, official ? 'target_set' : 'target_proposed', 'target', 0)
    told = true
    await commit.run()
  }
  return c.body(null, 204)
})

// ---- Objectives --------------------------------------------------------------------------------------------

interface ObjectiveRow {
  id: number
  month: string
  owner_email: string | null
  title: string
  detail: string
  due_on: string | null
  done_at: string | null
  version: number
  proposed_to: string | null
}
async function loadObjectives({ db, access, team, me }: Scouting, month: string): Promise<Objective[]> {
  const { results } = await db
    .prepare(
      `SELECT b.*, (SELECT new_owner FROM scout_requests q WHERE q.objective_id = b.id AND q.type = 'handoff' AND q.status = 'open') AS proposed_to
       FROM scout_objectives b WHERE b.month = ? AND b.archived_at IS NULL ORDER BY b.done_at IS NOT NULL, b.due_on IS NULL, b.due_on, b.position, b.id`,
    )
    .bind(month)
    .all<ObjectiveRow>()
  return results.map((row) => ({
    id: row.id,
    month: row.month,
    title: row.title,
    detail: row.detail,
    dueOn: row.due_on,
    owner: team.maybe(row.owner_email),
    done: row.done_at !== null,
    version: row.version,
    proposedTo: team.maybe(row.proposed_to),
    canEdit: access.can('set_targets') || row.owner_email?.toLowerCase() === me,
  }))
}

app.post('/objectives', async (c) => {
  const ctx = await scouting(c)
  const { access, me, team } = ctx
  requireScout(access)
  const input = await readBody(c, objectiveInput)
  const lead = access.can('set_targets')
  if (input.ownerEmail) assertAssignable(team, input.ownerEmail)
  if (!input.ownerEmail && !lead) throw new ApiError(403, 'The Head of Scouting sets the team’s focus. Pick who this one is for.')
  const direct = lead || input.ownerEmail === me
  const commit = await ctx.commit()
  const id = await commit
    .first('INSERT INTO scout_objectives (month, owner_email, title, detail, due_on, created_by) VALUES (?, ?, ?, ?, ?, ?)', [input.month, direct ? input.ownerEmail : me, input.title, input.detail, input.dueOn, me], {
      entity: 'objective',
      action: 'created',
      to: input.ownerEmail ?? '',
    })
    .notify([direct ? input.ownerEmail : null], 'assigned', 'objective')
    .run()
  // For another scout, it's an offer: theirs once they (or the Head) say yes.
  if (!direct) await proposeTransfer(ctx, 'objective', id, input.ownerEmail!, input.title, ':to')
  return c.json({ items: await loadObjectives(ctx, input.month), proposed: !direct }, 201)
})
app.patch('/objectives/:id', async (c) => {
  const ctx = await scouting(c)
  const { access, me, team } = ctx
  requireScout(access)
  const id = idParam(c)
  const input = await readBody(c, objectivePatch)
  const row = await ctx.db.prepare('SELECT month, owner_email FROM scout_objectives WHERE id = ? AND archived_at IS NULL').bind(id).first<{ month: string; owner_email: string | null }>()
  if (!row) throw notFound()
  if (!access.can('set_targets')) {
    if (row.owner_email?.toLowerCase() !== me) throw new ApiError(403, 'Only whoever it’s for, or the Head of Scouting, can change this.')
    if (input.ownerEmail !== undefined) throw new ApiError(403, 'Ask for a handoff instead.')
  }
  if (input.ownerEmail) assertAssignable(team, input.ownerEmail)
  const sets: string[] = []
  const params: (string | null)[] = []
  for (const [column, value] of Object.entries({ title: input.title, detail: input.detail, due_on: input.dueOn, owner_email: input.ownerEmail })) {
    if (value === undefined) continue
    sets.push(`${column} = ?`)
    params.push(value)
  }
  if (input.done !== undefined) sets.push(input.done ? "done_at = datetime('now')" : 'done_at = NULL')
  if (input.archived) sets.push("archived_at = datetime('now')")
  const commit = await ctx.commit()
  await commit
    .first(`UPDATE scout_objectives SET ${[...sets, 'version = version + 1'].join(', ')} WHERE id = ? AND version = ?`, [...params, id, input.version], {
      entity: 'objective',
      id,
      action: input.archived ? 'archived' : input.done === true ? 'done' : input.done === false ? 'reopened' : input.ownerEmail !== undefined ? 'owner' : 'updated',
      from: input.ownerEmail !== undefined ? (row.owner_email ?? '') : '',
      to: input.ownerEmail ?? '',
    })
    .notify([input.ownerEmail], 'assigned', 'objective', id)
    .run()
  return c.json({ items: await loadObjectives(ctx, row.month) })
})

// ---- Tasks ----------------------------------------------------------------------------------------------------

/** The record a task sits on has to be one this person can change. */
async function requireRecord(ctx: Scouting, input: { trackId?: number | null; campusId?: number | null; opportunityId?: number | null }): Promise<number | null> {
  if (input.trackId) return (await editableTrack(ctx.db, ctx.access, input.trackId)).id
  if (input.campusId) await campusFor(ctx.db, ctx.access, input.campusId, true)
  if (input.opportunityId) {
    const row = await ctx.db.prepare('SELECT track_id FROM scout_opportunities WHERE id = ?').bind(input.opportunityId).first<{ track_id: number }>()
    if (!row) throw notFound()
    return (await editableTrack(ctx.db, ctx.access, row.track_id)).id
  }
  return null
}
/** Giving someone a task on a record they can't open would only show them that it exists. */
async function requireReach(ctx: Scouting, email: string, record: { trackId: number | null; campusId?: number | null }): Promise<void> {
  assertAssignable(ctx.team, email)
  if (email === ctx.me || !record.trackId || ctx.team.heads.includes(email)) return
  const on = await ctx.db
    .prepare('SELECT 1 FROM scout_tracks t WHERE t.id = ? AND (t.owner_email = ? OR EXISTS (SELECT 1 FROM scout_collaborators s WHERE s.track_id = t.id AND s.email = ?))')
    .bind(record.trackId, email, email)
    .first()
  if (!on) throw new ApiError(422, 'Share the person with them first.', { ownerEmail: 'Can’t open this person' })
}

app.post('/tasks', async (c) => {
  const ctx = await scouting(c)
  const { me, access } = ctx
  requireScout(access)
  const input = await readBody(c, taskInput)
  const trackId = await requireRecord(ctx, input)
  const owner = input.ownerEmail ?? me
  if (owner !== me) {
    // Work of one's own is free to add. Work for someone else is theirs to accept, so it goes through a request.
    if (!input.trackId && !input.campusId && !input.opportunityId && !access.can('assign')) throw new ApiError(403, 'Send them a request instead.')
    await requireReach(ctx, owner, { trackId, campusId: input.campusId })
  }
  let reference = input.reference
  let url = ''
  if (input.source === 'trov') {
    const trov = parseTrov(input.reference)
    if (trov?.kind !== 'ticket') throw new ApiError(400, 'That isn’t a Trov ticket.', { reference: 'A ticket number like 58, or its trov.dev link' })
    reference = trov.ref
    url = trov.url
  }
  const commit = await ctx.commit()
  const id = await commit
    .first(
      `INSERT INTO scout_tasks (track_id, campus_id, opportunity_id, title, detail, source, source_ref, source_url, due_on, owner_email, done_at, done_by, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${input.done ? "datetime('now')" : 'NULL'}, ?, ?)`,
      [input.trackId ?? null, input.campusId ?? null, input.opportunityId ?? null, input.title, input.detail, input.source, reference, url, input.dueOn, owner, input.done ? me : null, me],
      { entity: 'task', trackId, action: input.done ? 'done' : 'created', credited: owner },
    )
    .notify([owner], 'assigned', 'task')
    .run()
  const row = await ctx.db.prepare('SELECT * FROM scout_tasks WHERE id = ?').bind(id).first<TaskRow>()
  return c.json({ item: toTask(ctx.team)(row!) }, 201)
})
app.patch('/tasks/:id', async (c) => {
  const ctx = await scouting(c)
  const { me, access } = ctx
  requireScout(access)
  const id = idParam(c)
  const input = await readBody(c, taskPatch)
  const row = await ctx.db.prepare('SELECT * FROM scout_tasks WHERE id = ?').bind(id).first<TaskRow & { track_id: number | null; campus_id: number | null; opportunity_id: number | null }>()
  if (!row) throw notFound()
  const own = row.owner_email.toLowerCase() === me
  const onRecord = row.track_id || row.campus_id || row.opportunity_id
  if (!onRecord && !own && !access.can('assign')) throw notFound()
  const trackId = await requireRecord(ctx, { trackId: row.track_id, campusId: row.campus_id, opportunityId: row.opportunity_id })
  if (input.ownerEmail && input.ownerEmail !== row.owner_email.toLowerCase()) {
    if (!onRecord && !access.can('assign')) throw new ApiError(403, 'Send them a request instead.')
    await requireReach(ctx, input.ownerEmail, { trackId })
  }
  const sets: string[] = []
  const params: (string | null)[] = []
  for (const [column, value] of Object.entries({ title: input.title, due_on: input.dueOn, owner_email: input.ownerEmail })) {
    if (value === undefined) continue
    sets.push(`${column} = ?`)
    params.push(value)
  }
  if (input.done !== undefined) {
    sets.push(input.done ? "done_at = datetime('now')" : 'done_at = NULL', 'done_by = ?')
    params.push(input.done ? me : null)
  }
  const commit = await ctx.commit()
  await commit
    .first(`UPDATE scout_tasks SET ${[...sets, 'version = version + 1'].join(', ')} WHERE id = ? AND version = ?`, [...params, id, input.version], {
      entity: 'task',
      id,
      trackId,
      action: input.done === true ? 'done' : input.done === false ? 'reopened' : 'updated',
      credited: row.owner_email,
    })
    .notify([input.ownerEmail], 'assigned', 'task', id)
    .run()
  return c.json({ item: toTask(ctx.team)((await ctx.db.prepare('SELECT * FROM scout_tasks WHERE id = ?').bind(id).first<TaskRow>())!) })
})

// ---- Dashboard ----------------------------------------------------------------------------------------------------

type Outcome = Omit<Dashboard['outcomes'], 'returning'> & { returned: number }
/** How it's gone so far for the people `whose` (a condition on a track, t) covers. */
async function outcomes(db: D1Database, whose: string, scout: string | null): Promise<Outcome> {
  const row = await db
    .prepare(
      `WITH people AS (SELECT DISTINCT p.contact_id FROM scout_tracks t JOIN scout_profiles p ON p.id = t.profile_id WHERE ${whose}),
         came AS (SELECT a.contact_id, COUNT(*) + MAX(a.attended_before) AS n, COUNT(*) AS here FROM event_participation a JOIN people ON people.contact_id = a.contact_id WHERE a.attendance = 'attended' GROUP BY a.contact_id)
       SELECT (SELECT COALESCE(SUM(here), 0) FROM came) + (SELECT COALESCE(SUM(amount), 0) FROM scout_metric_adjustments WHERE metric = 'verified_attendance' AND ${scout ? `scout_email = ${lit(scout)}` : '1'}) AS attendance, (SELECT COUNT(*) FROM came WHERE n > 1) AS returned,
         (SELECT COUNT(*) FROM scout_opportunities o JOIN scout_tracks t ON t.id = o.track_id WHERE o.status NOT IN ('connected', 'closed') AND t.archived_at IS NULL AND ${whose}) AS openOpportunities,
         (SELECT COUNT(*) FROM scout_opportunities o JOIN scout_tracks t ON t.id = o.track_id WHERE o.status = 'connected' AND ${whose}) AS connections`,
    )
    .first<Outcome>()
  return row!
}
async function stagesOf(db: D1Database, whose: string): Promise<{ kind: 'builder' | 'prospect'; stage: string; n: number }[]> {
  const { results } = await db
    .prepare(`SELECT t.kind, CASE WHEN t.state = 'closed' THEN 'closed' ELSE t.stage END AS stage, COUNT(*) AS n FROM scout_tracks t NOT INDEXED WHERE (t.archived_at IS NULL OR t.state = 'closed') AND ${whose} GROUP BY 1, 2`)
    .all<{ kind: 'builder' | 'prospect'; stage: string; n: number }>()
  return results
}

app.get('/dashboard', async (c) => {
  const ctx = await scouting(c)
  const { db, access, team, me } = ctx
  const month = monthOf(c.req.query('month'))
  const { from, to } = monthRange(month)

  if (!access.scout) {
    // The board's view is totals and announcements, with small groups left vague. Nothing here leads to a record.
    if (access.role !== 'board') throw new ApiError(403, 'Scouting is for the scouting team.')
    const row = await db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM scout_tracks WHERE kind = 'builder' AND state <> 'closed' AND archived_at IS NULL) AS builders,
           (SELECT COUNT(*) FROM scout_tracks WHERE kind = 'prospect' AND state <> 'closed' AND archived_at IS NULL) AS prospects,
           (SELECT COUNT(*) FROM event_participation WHERE attendance = 'attended' AND contact_id IS NOT NULL) + (SELECT COALESCE(SUM(amount), 0) FROM scout_metric_adjustments WHERE metric = 'verified_attendance') AS attended,
           (SELECT COUNT(*) FROM scout_opportunities WHERE status = 'connected') AS connected`,
      )
      .first<Record<'builders' | 'prospects' | 'attended' | 'connected', number>>()
    const view: BoardView = {
      announcements: (await loadPosts(ctx, 'announcement')).map((post) => ({ ...post, canEdit: false })),
      totals: [
        { label: 'Builders in outreach', value: smallNumber(row!.builders) },
        { label: 'Prospect relationships', value: smallNumber(row!.prospects) },
        { label: 'Recorded attendances', value: smallNumber(row!.attended) },
        { label: 'Completed opportunities', value: smallNumber(row!.connected) },
      ],
      reports: await loadSchedules(ctx),
    }
    return c.json({ board: view })
  }

  const own = c.req.query('view') !== 'team'
  const [announcements, counts, targets, queue, objectives, outcome, stages, reports] = await Promise.all([
    loadPosts(ctx, 'announcement'),
    tally(db, from, to, month),
    loadTargets(db, month),
    loadQueue(ctx, own),
    loadObjectives(ctx, month),
    // Cumulative, as the prototype has it: how it's going overall, not this month's score.
    kept(db, `outcomes:${own ? `${me}:mine` : summarySql(access)}`, () => outcomes(db, own ? mineListSql(access) : summarySql(access), own ? me : null)),
    own ? null : kept(db, `pipeline:${summarySql(access)}`, () => stagesOf(db, summarySql(access))),
    own ? [] : loadSchedules(ctx),
  ])
  const pipeline: Dashboard['pipeline'] = stages && { builder: {}, prospect: {} }
  for (const row of stages ?? []) pipeline![row.kind][row.stage] = row.n
  const view: Dashboard = {
    month,
    announcements,
    cards: cardsFor(access.settings.general.dashboardMetrics, targets, counts, own ? me : null),
    queue,
    objectives: objectives.filter((row) => row.owner && (!own || row.owner.email === me)),
    focus: objectives.filter((row) => !row.owner),
    outcomes: { attendance: outcome.attendance, returning: outcome.returned, openOpportunities: outcome.openOpportunities, connections: outcome.connections },
    pipeline,
    proposals: access.can('set_targets') ? targets.filter((row) => row.proposed !== null).map((row) => ({ scout: team.mate(row.scout_email), metric: row.metric, proposed: row.proposed!, target: row.target })) : [],
    reports,
  }
  return c.json({ dashboard: view })
})

/** Every number someone can set a target for, for the target form. */
app.get('/targets', async (c) => {
  const ctx = await scouting(c)
  requireScout(ctx.access)
  const month = monthOf(c.req.query('month'))
  const scout = c.req.query('scout')?.toLowerCase() || null
  const { from, to } = monthRange(month)
  const [targets, counts] = await Promise.all([loadTargets(ctx.db, month), tally(ctx.db, from, to, month)])
  return c.json({ items: cardsFor(METRICS, targets, counts, scout) })
})

// ---- Scouts ----------------------------------------------------------------------------------------------------------

async function scoutCards(ctx: Scouting, month: string): Promise<{ cards: ScoutCard[]; targets: TargetRow[]; counts: Tally }> {
  const { db, access, team } = ctx
  const { from, to } = monthRange(month)
  // Counts only cover what the viewer may know about, so a number can't hint at a restricted prospect.
  const [rows, targets, counts] = await Promise.all([
    kept(db, `load:${summarySql(access)}`, async () => (await db.batch<{ email: string; kind: string; n: number }>([
      db.prepare(`SELECT lower(t.owner_email) AS email, t.kind, COUNT(*) AS n FROM scout_tracks t NOT INDEXED WHERE t.owner_email IS NOT NULL AND t.state <> 'closed' AND t.archived_at IS NULL AND ${summarySql(access)} GROUP BY 1, 2`),
      db.prepare(`SELECT lower(owner_email) AS email, 'campus' AS kind, COUNT(*) AS n FROM campus_relationships WHERE owner_email IS NOT NULL AND state <> 'closed' AND archived_at IS NULL GROUP BY 1`),
      db.prepare(`SELECT lower(to_email) AS email, 'requests' AS kind, COUNT(*) AS n FROM scout_requests WHERE status IN ('open', 'in_progress', 'accepted') GROUP BY 1`),
    ])).flatMap((result) => result.results)),
    loadTargets(db, month),
    tally(db, from, to, month),
  ])
  const n = (email: string, kind: string) => rows.find((row) => row.email === email && row.kind === kind)?.n ?? 0
  const [main] = access.settings.general.dashboardMetrics
  const cards = team.roster.map((entry) => ({
    scout: team.mate(entry.email),
    role: entry.role,
    headline: entry.headline,
    builders: n(entry.email, 'builder'),
    prospects: n(entry.email, 'prospect'),
    campus: n(entry.email, 'campus'),
    openRequests: n(entry.email, 'requests'),
    progress: cardsFor([main], targets, counts, entry.email)[0],
  }))
  return { cards, targets, counts }
}

app.get('/scouts', async (c) => {
  const ctx = await scouting(c)
  requireScout(ctx.access)
  const { cards } = await scoutCards(ctx, monthOf(c.req.query('month')))
  return c.json({ items: cards, assignable: [...ctx.team.assignable].map(ctx.team.mate).sort((a, b) => a.name.localeCompare(b.name)), notes: await loadPosts(ctx, 'team_note') })
})
app.get('/scouts/:email', async (c) => {
  const ctx = await scouting(c)
  const { db, access } = ctx
  requireScout(access)
  const email = c.req.param('email').toLowerCase()
  const month = monthOf(c.req.query('month'))
  const { cards, targets, counts } = await scoutCards(ctx, month)
  const card = cards.find((entry) => entry.scout.email === email)
  if (!card) throw notFound()
  const [tracks, campus] = await db.batch<{ personId: number | null; campusId: number | null; kind: string; name: string; stage: string }>([
    db.prepare(
      `SELECT p.contact_id AS personId, NULL AS campusId, t.kind, c.name, CASE WHEN t.state = 'closed' THEN 'closed' ELSE t.stage END AS stage FROM scout_tracks t JOIN scout_profiles p ON p.id = t.profile_id JOIN contacts c ON c.id = p.contact_id
       WHERE t.owner_email = ${lit(email)} AND t.archived_at IS NULL AND ${summarySql(access)} ORDER BY t.state = 'closed', c.name COLLATE NOCASE`,
    ),
    db.prepare(`SELECT NULL AS personId, r.id AS campusId, r.kind, COALESCE(o.name, r.title) AS name, CASE WHEN r.state = 'closed' THEN 'closed' ELSE r.stage END AS stage FROM campus_relationships r LEFT JOIN orgs o ON o.id = r.org_id WHERE r.owner_email = ${lit(email)} AND r.archived_at IS NULL ORDER BY name`),
  ])
  const profile: ScoutProfile = {
    ...card,
    cards: cardsFor(access.settings.general.dashboardMetrics, targets, counts, email),
    relationships: [...tracks.results, ...campus.results],
    objectives: (await loadObjectives(ctx, month)).filter((row) => row.owner?.email === email),
  }
  return c.json({ item: profile })
})

/** Records that could go into a request: what's mine, and what a teammate has that I may know about. */
app.get('/records', async (c) => {
  const ctx = await scouting(c)
  const { db, access } = ctx
  requireScout(access)
  const owner = (c.req.query('owner') ?? access.email).toLowerCase()
  const own = owner === access.email
  const results = await db.batch<{ kind: string; id: number; label: string }>([
    db.prepare(
      `SELECT 'track' AS kind, t.id, c.name || CASE t.kind WHEN 'builder' THEN ' (builder)' ELSE ' (prospect)' END AS label FROM scout_tracks t JOIN scout_profiles p ON p.id = t.profile_id JOIN contacts c ON c.id = p.contact_id
       WHERE t.archived_at IS NULL AND ${own ? detailSql(access) : summarySql(access)} AND ${own && !access.can('see_all') ? '1' : `t.owner_email = ${lit(owner)}`} ORDER BY c.name COLLATE NOCASE`,
    ),
    db.prepare(`SELECT 'campus' AS kind, r.id, COALESCE(o.name, r.title) AS label FROM campus_relationships r LEFT JOIN orgs o ON o.id = r.org_id WHERE r.archived_at IS NULL AND ${own ? campusMineSql(access) : `r.owner_email = ${lit(owner)}`} ORDER BY label`),
    db.prepare(`SELECT 'objective' AS kind, id, title AS label FROM scout_objectives WHERE archived_at IS NULL AND done_at IS NULL AND owner_email = ${lit(owner)} ORDER BY id DESC`),
  ])
  return c.json({ items: results.flatMap((result) => result.results) })
})

// ---- Notifications -----------------------------------------------------------------------------------------------------

app.get('/notifications', async (c) => c.json({ items: await loadNotifications(await scouting(c)) }))
app.post('/notifications/read', async (c) => {
  const ctx = await scouting(c)
  const body = ((await c.req.json().catch(() => null)) ?? {}) as { ids?: unknown }
  await markRead(ctx, Array.isArray(body.ids) ? body.ids.filter((id): id is number => Number.isInteger(id)).slice(0, 90) : null)
  return c.body(null, 204)
})

export default app
