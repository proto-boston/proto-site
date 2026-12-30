import { Hono } from 'hono'
import { campusInput, campusLinkInput, campusPatch, confirmNameInput, conversationInput, ownerInput, type CampusRecord, type CampusRow } from '../../../shared/scouting.ts'
import { bostonToday } from '../../lib/dates.ts'
import { ApiError, idParam, readBody } from '../../lib/http.ts'
import { matchesQuery } from '../../lib/people.ts'
import { campusEditSql, campusFor, campusMineSql, notFound, personSql, requireCan, requireScout } from '../../lib/scouting/access.ts'
import type { Change } from '../../lib/scouting/commit.ts'
import { scouting, type Scouting } from '../../lib/scouting/context.ts'
import { keepTotals } from '../../lib/scouting/metrics.ts'
import { ensureContact } from '../../lib/scouting/people.ts'
import { CONVERSATION_SELECT, toConversations, toHistory, toTask, type ConversationRow, type HistoryDbRow, type TaskRow } from '../../lib/scouting/rows.ts'
import { assertAssignable } from '../../lib/scouting/team.ts'
import { afterMove, expireTransfers, ownerChange } from '../../lib/scouting/transfers.ts'
import type { AppEnv } from '../../types.ts'
import { proposeTransfer } from './requests.ts'

// Campus organizations and collaborations: one kind of relationship with two shapes. An
// organization is a row in Orgs; a collaboration joins organizations, people and events.
// Formal partnerships stay in Pipeline: connecting here commits Proto to nothing.

const app = new Hono<AppEnv>()

interface Row {
  id: number
  kind: CampusRow['kind']
  title: string
  project: string
  source: string
  stage: string
  state: CampusRow['state']
  archived_at: string | null
  owner_email: string | null
  org_id: number | null
  version: number
  people: number
  orgs: number
  task_id: number | null
  task_title: string | null
  task_due: string | null
  mine: number
  edit: number
}
const select = (ctx: Scouting) => `SELECT r.*, COALESCE(o.name, r.title) AS title, (SELECT COUNT(*) FROM campus_people x WHERE x.relationship_id = r.id AND x.ended_on IS NULL) AS people,
  (SELECT COUNT(*) FROM campus_orgs x WHERE x.relationship_id = r.id) AS orgs, k.id AS task_id, k.title AS task_title, k.due_on AS task_due,
  ${campusMineSql(ctx.access)} AS mine, ${campusEditSql(ctx.access)} AS edit
  FROM campus_relationships r LEFT JOIN orgs o ON o.id = r.org_id
  LEFT JOIN scout_tasks k ON k.id = (SELECT id FROM scout_tasks WHERE campus_id = r.id AND done_at IS NULL ORDER BY due_on IS NULL, due_on, id LIMIT 1)`

const toRow = (ctx: Scouting) => (row: Row): CampusRow => ({
  id: row.id,
  kind: row.kind,
  title: row.title,
  project: row.project,
  source: row.source,
  stage: row.stage,
  state: row.state,
  archived: row.archived_at !== null,
  owner: ctx.team.maybe(row.owner_email),
  people: row.people,
  orgs: row.orgs,
  next: row.edit && row.task_id ? { taskId: row.task_id, title: row.task_title ?? '', dueOn: row.task_due } : null,
  canEdit: Boolean(row.edit),
})

async function load(ctx: Scouting, id: number): Promise<CampusRecord> {
  const { db, access, team, me } = ctx
  requireScout(access)
  const row = await db.prepare(`${select(ctx)} WHERE r.id = ?`).bind(id).first<Row>()
  if (!row) throw notFound()
  const results = await db.batch([
    db.prepare('SELECT email FROM campus_scouts WHERE relationship_id = ? ORDER BY email').bind(id),
    db.prepare('SELECT o.id, o.name FROM campus_orgs x JOIN orgs o ON o.id = x.org_id WHERE x.relationship_id = ? ORDER BY o.name').bind(id),
    // Representatives are Org facts. Whether someone is also being scouted only shows if the viewer may know.
    db.prepare(`SELECT c.id, c.name, x.part, ${personSql(access, 'c.id')} AS open FROM campus_people x JOIN contacts c ON c.id = x.contact_id WHERE x.relationship_id = ? AND x.ended_on IS NULL ORDER BY c.name`).bind(id),
    db.prepare('SELECT e.id, e.title, e.date FROM campus_events x JOIN events e ON e.id = x.event_id WHERE x.relationship_id = ? ORDER BY e.date').bind(id),
    db.prepare(`SELECT r.id, r.title FROM campus_orgs x JOIN campus_relationships r ON r.id = x.relationship_id WHERE x.org_id = ? AND r.archived_at IS NULL ORDER BY r.title`).bind(row.org_id),
    db.prepare(`${CONVERSATION_SELECT} WHERE v.campus_id = ? ORDER BY v.happened_on DESC, v.id DESC`).bind(id),
    db.prepare('SELECT * FROM scout_tasks WHERE campus_id = ? ORDER BY done_at IS NOT NULL, due_on IS NULL, due_on, id DESC LIMIT 100').bind(id),
    db.prepare(`SELECT * FROM scout_history WHERE entity = 'campus' AND entity_id = ? ORDER BY id DESC LIMIT 60`).bind(id),
    db.prepare(`SELECT id, new_owner FROM scout_requests WHERE type IN ('handoff', 'exchange') AND status = 'open' AND campus_id = ?`).bind(id),
  ])
  const [scouts, orgs, people, events, collaborations, conversations, tasks, history, transfer] = results.map((result) => result.results as never[])
  const open = (transfer as { id: number; new_owner: string }[])[0]
  return {
    ...toRow(ctx)(row),
    orgId: row.org_id,
    version: row.version,
    scouts: (scouts as { email: string }[]).map((entry) => team.mate(entry.email)),
    linkedOrgs: orgs,
    linkedPeople: (people as { id: number; name: string; part: string; open: number }[]).map((entry) => ({ ...entry, open: Boolean(entry.open) })),
    linkedEvents: events,
    collaborations,
    conversations: row.edit ? toConversations(conversations as ConversationRow[], team, me) : [],
    tasks: row.edit ? (tasks as TaskRow[]).map(toTask(team)) : [],
    history: row.edit ? (history as HistoryDbRow[]).map(toHistory(team)) : [],
    transfer: open ? { requestId: open.id, to: team.mate(open.new_owner) } : null,
  }
}

app.get('/campus', async (c) => {
  const ctx = await scouting(c)
  requireScout(ctx.access)
  const { q = '', kind = '', stage = '', source = '', sort = 'name', scope, archived } = c.req.query()
  const { results } = await ctx.db.prepare(`${select(ctx)} WHERE (r.archived_at IS NOT NULL) = ? ORDER BY title COLLATE NOCASE, r.id`).bind(archived === '1' ? 1 : 0).all<Row>()
  const visible = results.filter((row) => scope === 'team' || row.mine)
  const items = visible
    .filter((row) => !kind || row.kind === kind)
    .filter((row) => !stage || (stage === 'closed' ? row.state === 'closed' : row.state !== 'closed' && row.stage === stage))
    .filter((row) => !source || row.source === source)
    .map(toRow(ctx))
    .filter((row) => matchesQuery([row.title, row.project, row.owner?.name, row.source], q))
  if (sort === 'owner') items.sort((a, b) => (a.owner?.name ?? '\uffff').localeCompare(b.owner?.name ?? '\uffff'))
  if (sort === 'due') items.sort((a, b) => (a.next?.dueOn ?? '\uffff').localeCompare(b.next?.dueOn ?? '\uffff'))
  return c.json({ items, total: items.length, sources: [...new Set(visible.map((row) => row.source).filter(Boolean))].sort(), nextPage: null })
})

app.get('/campus/:id', async (c) => c.json({ item: await load(await scouting(c), idParam(c)) }))

app.post('/campus', async (c) => {
  const ctx = await scouting(c)
  const { db, access, team, me } = ctx
  requireScout(access)
  const input = await readBody(c, campusInput)
  const wanted = input.ownerEmail === undefined ? me : input.ownerEmail
  if (wanted) assertAssignable(team, wanted)
  const direct = access.can('assign') || wanted === me
  const owner = direct ? wanted : me

  let orgId = input.orgId ?? null
  const commit = await ctx.commit()
  let relationship = commit.newId
  if (input.kind === 'organization') {
    const org = orgId === null ? await db.prepare('SELECT id, name FROM orgs WHERE name = ?').bind(input.title).first<{ id: number; name: string }>() : await db.prepare('SELECT id, name FROM orgs WHERE id = ?').bind(orgId).first<{ id: number; name: string }>()
    if (orgId !== null && !org) throw new ApiError(404, 'That org no longer exists.')
    orgId = org?.id ?? null
    if (orgId !== null) {
      const tracked = await db.prepare('SELECT id, archived_at FROM campus_relationships WHERE org_id = ?').bind(orgId).first<{ id: number; archived_at: string | null }>()
      if (tracked) throw new ApiError(409, tracked.archived_at ? `${org!.name} is already here, in the archive.` : `${org!.name} is already in the directory.`, { existing: String(tracked.id) })
      commit.first('INSERT INTO campus_relationships (kind, org_id, project, source, owner_email, created_by) VALUES (?, ?, ?, ?, ?, ?)', ['organization', orgId, input.project, input.source, owner, me], { entity: 'campus', action: 'created', credited: me })
    } else {
      // A new org goes into Orgs, where the rest of the portal finds it too.
      commit
        .first(`INSERT INTO orgs (name, kind, created_by) VALUES (?, 'campus', ?)`, [input.title, me], { entity: 'campus', action: 'org_added' })
        .and(`INSERT INTO campus_relationships (kind, org_id, project, source, owner_email, created_by) SELECT 'organization', ${commit.newId}, ?, ?, ?, ? WHERE ${commit.gate}`, [input.project, input.source, owner, me])
      relationship = `(SELECT id FROM campus_relationships WHERE org_id = ${commit.newId})`
      commit.also({ entity: 'campus', id: { sql: relationship }, action: 'created', credited: me })
    }
  } else {
    commit.first('INSERT INTO campus_relationships (kind, title, project, source, owner_email, created_by) VALUES (?, ?, ?, ?, ?, ?)', ['collaboration', input.title, input.project, input.source, owner, me], { entity: 'campus', action: 'created', credited: me })
  }
  if (input.nextStep) commit.and(`INSERT INTO scout_tasks (campus_id, title, due_on, owner_email, created_by) SELECT ${relationship}, ?, ?, ?, ? WHERE ${commit.gate}`, [input.nextStep, input.nextDue, owner ?? me, me])
  commit.notify([owner], 'assigned', 'campus', { sql: relationship })
  const made = await commit.run()
  const id = relationship === commit.newId ? made : (await db.prepare('SELECT id FROM campus_relationships WHERE org_id = ?').bind(made).first<{ id: number }>())!.id
  if (!direct && wanted) await proposeTransfer(ctx, 'campus', id, wanted, `Take on ${input.title || 'this relationship'}`, ':to')
  return c.json({ item: await load(ctx, id), proposed: !direct }, 201)
})

app.patch('/campus/:id', async (c) => {
  const ctx = await scouting(c)
  const input = await readBody(c, campusPatch)
  const row = await campusFor(ctx.db, ctx.access, idParam(c), true)
  const sets: string[] = []
  const params: (string | number | null)[] = []
  const changes: Change[] = []
  const base = { entity: 'campus' as const, id: row.id }
  const set = (column: string, value: string) => {
    sets.push(`${column} = ?`)
    params.push(value)
  }
  if (input.title !== undefined && input.title !== row.title) {
    if (row.kind === 'organization') throw new ApiError(422, 'Rename an organization in Orgs.')
    set('title', input.title)
  }
  if (input.project !== undefined) set('project', input.project)
  if (input.source !== undefined) set('source', input.source)
  if (input.stage !== undefined && input.stage !== row.stage) {
    set('stage', input.stage)
    changes.push({ ...base, action: 'stage', from: row.stage, to: input.stage, credited: row.owner_email })
  }
  if (input.state !== undefined && input.state !== row.state) {
    set('state', input.state)
    changes.push({ ...base, action: 'state', from: row.state, to: input.state })
    if (input.state === 'closed') sets.push("archived_at = COALESCE(archived_at, datetime('now'))")
    else if (row.state === 'closed') sets.push('archived_at = NULL')
  }
  if (input.archived !== undefined && input.archived !== (row.archived_at !== null) && input.state === undefined) {
    requireCan(ctx.access, 'archive')
    if (!input.archived && row.state === 'closed') throw new ApiError(422, 'It’s closed. Reopen it to bring it back.')
    sets.push(input.archived ? "archived_at = datetime('now')" : 'archived_at = NULL')
    changes.push({ ...base, action: input.archived ? 'archived' : 'restored' })
  }
  if (sets.length) {
    if (!changes.length) changes.push({ ...base, action: 'updated' })
    const commit = await ctx.commit()
    commit.first(`UPDATE campus_relationships SET ${sets.join(', ')}, version = version + 1, updated_at = datetime('now') WHERE id = ? AND version = ?`, [...params, row.id, input.version], changes[0])
    for (const change of changes.slice(1)) commit.also(change)
    if (input.state === 'closed' || input.archived) expireTransfers(commit, 'campus', row.id)
    await commit.run()
  }
  return c.json({ item: await load(ctx, row.id) })
})

app.put('/campus/:id/owner', async (c) => {
  const ctx = await scouting(c)
  const input = await readBody(c, ownerInput)
  const row = await campusFor(ctx.db, ctx.access, idParam(c))
  // Nobody has it: any scout can take it on themselves.
  const claiming = row.owner_email === null && input.ownerEmail === ctx.me
  requireCan(ctx.access, claiming ? 'claim' : 'assign', 'Ask for a handoff instead: they accept, or the Head of Scouting approves.')
  if (input.ownerEmail) assertAssignable(ctx.team, input.ownerEmail)
  const commit = await ctx.commit()
  commit.first(
    `UPDATE campus_relationships SET owner_email = ?, version = version + 1, updated_at = datetime('now') WHERE id = ? AND version = ? AND owner_email IS ?`,
    [input.ownerEmail, row.id, input.version, row.owner_email],
    ownerChange('campus', row.id, row.owner_email, input.ownerEmail, claiming ? 'claimed' : 'reassigned'),
  )
  await afterMove(commit, 'campus', row.id, row.owner_email, input.ownerEmail).run()
  return c.json({ item: await load(ctx, row.id) })
})

app.post('/campus/:id/links', async (c) => {
  const ctx = await scouting(c)
  const input = await readBody(c, campusLinkInput)
  const row = await campusFor(ctx.db, ctx.access, idParam(c), true)
  const commit = await ctx.commit()
  const change = (action: string, to = ''): Change => ({ entity: 'campus', id: row.id, action, to })
  if ('orgId' in input) {
    if (row.kind === 'organization') throw new ApiError(422, 'Only a collaboration brings organizations together.')
    commit.first('INSERT INTO campus_orgs (relationship_id, org_id) VALUES (?, ?)', [row.id, input.orgId], change('org_linked'))
  } else if ('personKey' in input) {
    // Someone the viewer can pick out of People already, whether or not they're scouted.
    commit.first(
      `INSERT INTO campus_people (relationship_id, contact_id, part) VALUES (?, ?, ?) ON CONFLICT (relationship_id, contact_id) DO UPDATE SET part = excluded.part, ended_on = NULL`,
      [row.id, await ensureContact(ctx.db, input.personKey, ctx.me), input.part],
      change('person_linked'),
    )
  } else if ('eventId' in input) commit.first('INSERT INTO campus_events (relationship_id, event_id) VALUES (?, ?)', [row.id, input.eventId], change('event_linked'))
  else {
    assertAssignable(ctx.team, input.scoutEmail, 'scoutEmail')
    commit.first('INSERT INTO campus_scouts (relationship_id, email, added_by) VALUES (?, ?, ?)', [row.id, input.scoutEmail, ctx.me], change('shared', input.scoutEmail)).notify([input.scoutEmail], 'shared', 'campus', row.id)
  }
  await commit.run()
  return c.json({ item: await load(ctx, row.id) }, 201)
})

app.delete('/campus/:id/links/:kind/:target', async (c) => {
  const ctx = await scouting(c)
  const row = await campusFor(ctx.db, ctx.access, idParam(c), true)
  const kind = c.req.param('kind')
  const target = c.req.param('target')
  const change = (action: string, to = ''): Change => ({ entity: 'campus', id: row.id, action, to })
  const commit = await ctx.commit()
  if (kind === 'org') commit.first('DELETE FROM campus_orgs WHERE relationship_id = ? AND org_id = ?', [row.id, Number(target)], change('org_unlinked'))
  // Who used to represent a club stays known: it ends rather than disappears.
  else if (kind === 'person') commit.first('UPDATE campus_people SET ended_on = ? WHERE relationship_id = ? AND contact_id = ? AND ended_on IS NULL', [bostonToday(), row.id, Number(target)], change('person_unlinked'))
  else if (kind === 'event') commit.first('DELETE FROM campus_events WHERE relationship_id = ? AND event_id = ?', [row.id, Number(target)], change('event_unlinked'))
  else if (kind === 'scout') commit.first('DELETE FROM campus_scouts WHERE relationship_id = ? AND email = ?', [row.id, target.toLowerCase()], change('unshared', target.toLowerCase()))
  else throw notFound()
  await commit.run()
  // Taking yourself off can leave you unable to open its private parts, so answer with nothing.
  return c.body(null, 204)
})

app.post('/campus/:id/conversations', async (c) => {
  const ctx = await scouting(c)
  const input = await readBody(c, conversationInput)
  const row = await campusFor(ctx.db, ctx.access, idParam(c), true)
  if (input.happenedOn > bostonToday()) throw new ApiError(400, 'That day hasn’t happened yet.', { happenedOn: 'Pick today or earlier' })
  if (input.correctsId !== undefined) {
    const old = await ctx.db.prepare('SELECT created_by FROM scout_conversations WHERE id = ? AND campus_id = ?').bind(input.correctsId, row.id).first<{ created_by: string }>()
    if (!old) throw notFound()
    if (old.created_by.toLowerCase() !== ctx.me) throw new ApiError(403, 'Only whoever logged it can correct it.')
  }
  const commit = await ctx.commit()
  commit.first(
    'INSERT INTO scout_conversations (campus_id, kind, happened_on, body, supersedes_id, created_by) VALUES (?, ?, ?, ?, ?, ?)',
    [row.id, input.kind, input.happenedOn, input.body, input.correctsId ?? null, ctx.me],
    { entity: 'conversation', action: input.correctsId ? 'corrected' : 'created', on: input.happenedOn },
  )
  if (input.alsoShare && input.kind !== 'note' && row.org_id !== null) {
    commit
      .and(`INSERT INTO interactions (kind, happened_on, summary, org_id, created_by) SELECT ?, ?, ?, ?, ? WHERE ${commit.gate}`, [input.kind, input.happenedOn, input.body, row.org_id, ctx.me])
      .and(`UPDATE scout_conversations SET shared_interaction_id = last_insert_rowid() WHERE id = ${commit.newId} AND ${commit.gate}`)
  }
  await commit.run()
  return c.json({ item: await load(ctx, row.id) }, 201)
})

app.delete('/campus/:id', async (c) => {
  const ctx = await scouting(c)
  requireCan(ctx.access, 'delete_records')
  const { confirmName } = await readBody(c, confirmNameInput)
  const row = await campusFor(ctx.db, ctx.access, idParam(c), true)
  if (confirmName.trim() !== row.title) throw new ApiError(409, 'Type its name exactly as it’s written.', { confirmName: 'Doesn’t match' })
  const commit = await ctx.commit()
  await commit
    .first('UPDATE campus_relationships SET version = version + 1 WHERE id = ? AND version = ?', [row.id, row.version], { entity: 'campus', id: row.id, action: 'deleted' })
    .add(keepTotals(ctx.db, 'campus_id', row.id, commit.gate))
    .and(`DELETE FROM campus_relationships WHERE id = ? AND ${commit.gate}`, [row.id])
    .run()
  return c.body(null, 204)
})

export default app
