import { Hono } from 'hono'
import {
  consentInput,
  contentEdit,
  contentInput,
  contentStepInput,
  type ConsentStatus,
  type ContentKind,
  type ContentRecord,
  type ContentRow,
  type ContentStatus,
  type Channel,
} from '../../../shared/scouting.ts'
import { randomToken } from '../../lib/crypto.ts'
import { ApiError, idParam, readBody } from '../../lib/http.ts'
import { lit, notFound, personDetailSql, personSql, type Access } from '../../lib/scouting/access.ts'
import type { Commit } from '../../lib/scouting/commit.ts'
import { scouting, type Scouting } from '../../lib/scouting/context.ts'
import { looksLike, MAX_UPLOAD, mediaStore } from '../../lib/scouting/media.ts'
import { parseTrov } from '../../lib/scouting/trov.ts'
import { carryConsents, consentGone } from '../../lib/scouting/wins.ts'
import type { AppEnv } from '../../types.ts'

// Content and wins: someone submits, a reviewer who didn't write it approves it, and a publisher
// records it as scheduled or out once everyone in it has agreed. Proto's accounts are posted to by
// hand. Nothing here posts anywhere.

const app = new Hono<AppEnv>()

/** Submitting is open to scouts and to whoever has a content role. */
const contributes = (access: Access) => access.scout || access.reviewer || access.publisher
const staff = (access: Access) => access.reviewer || access.publisher

interface Row {
  id: number
  title: string
  body: string
  kind: ContentKind
  purpose: ContentRow['purpose']
  channel: Channel
  status: ContentStatus
  owner_email: string
  revision: number
  version: number
  contact_id: number | null
  person: string | null
  event_id: number | null
  event: string | null
  event_date: string | null
  campus: string | null
  consent_needed: number | null
  scheduled_for: string | null
  published_at: string | null
  published_url: string
  takedown_needed: number
  win_id: number | null
  /** The win it became is on the site. */
  win_live: number
  asset_kind: 'trov' | 'file' | 'link' | null
  asset_label: string | null
}
// The person a submission is about only shows to someone who could open them anyway.
const select = (access: Access) => `SELECT i.*, r.title, r.body, CASE WHEN ${access.reviewer || access.publisher ? '1' : `(i.owner_email = ${lit(access.email)} OR ${personSql(access, 'i.contact_id')})`} THEN c.name END AS person,
  EXISTS (SELECT 1 FROM wins w WHERE w.id = i.win_id AND w.published = 1 AND w.placeholder = 0) AS win_live, e.title AS event, e.date AS event_date, COALESCE(g.name, x.title) AS campus, a.kind AS asset_kind,
  CASE a.kind WHEN 'trov' THEN CASE WHEN a.trov_ticket IS NOT NULL THEN 'Trov #' || a.trov_ticket ELSE COALESCE(NULLIF(a.label, ''), 'Trov artifact') END ELSE a.label END AS asset_label
  FROM content_items i JOIN content_revisions r ON r.item_id = i.id AND r.revision = i.revision LEFT JOIN contacts c ON c.id = i.contact_id LEFT JOIN events e ON e.id = i.event_id
  LEFT JOIN campus_relationships x ON x.id = i.campus_id LEFT JOIN orgs g ON g.id = x.org_id
  LEFT JOIN content_assets a ON a.id = (SELECT MIN(id) FROM content_assets WHERE item_id = i.id AND upload_state = 'ready')`

const opens = (access: Access, row: Row) => row.owner_email.toLowerCase() === access.email || staff(access)
const toRow = ({ access, team }: Scouting) => (row: Row): ContentRow => ({
  id: row.id,
  title: row.title,
  kind: row.kind,
  purpose: row.purpose,
  channel: row.channel,
  status: row.status,
  owner: team.mate(row.owner_email),
  source: row.asset_kind ?? 'none',
  reference: row.asset_label ?? '',
  related: row.person ?? row.event ?? row.campus ?? '',
  canOpen: opens(access, row),
})

async function rowById(ctx: Scouting, id: number): Promise<Row> {
  const row = await ctx.db.prepare(`${select(ctx.access)} WHERE i.id = ?`).bind(id).first<Row>()
  if (!row || !contributes(ctx.access) || !opens(ctx.access, row)) throw notFound()
  return row
}

/** Whoever wrote the current version can't be the one to approve it. */
async function authorOf(db: D1Database, row: Row): Promise<string> {
  return (await db.prepare('SELECT lower(created_by) AS by FROM content_revisions WHERE item_id = ? AND revision = ?').bind(row.id, row.revision).first<{ by: string }>())!.by
}

async function load(ctx: Scouting, id: number): Promise<ContentRecord> {
  const { db, access, team, me } = ctx
  const row = await rowById(ctx, id)
  const [assets, consents, revisions] = await db.batch([
    db.prepare(`SELECT * FROM content_assets WHERE item_id = ? AND upload_state = 'ready' ORDER BY id`).bind(id),
    db.prepare('SELECT id, person_name, channel, status, evidence FROM content_consents WHERE item_id = ? ORDER BY id').bind(id),
    db.prepare('SELECT * FROM content_revisions WHERE item_id = ? ORDER BY revision DESC').bind(id),
  ])
  const mine = row.owner_email.toLowerCase() === me
  const wrote = (await authorOf(db, row)) === me
  const steps: string[] = []
  if (mine && (row.status === 'draft' || row.status === 'changes_requested')) steps.push('submit')
  if (access.reviewer && !wrote && row.status === 'submitted') steps.push('start_review')
  if (access.reviewer && !wrote && (row.status === 'submitted' || row.status === 'in_review')) steps.push('approve', 'request_changes')
  // A nomination goes out on the Wins page, with the approvals that takes, not from here.
  const nomination = row.kind === 'win_nomination'
  if (access.publisher && row.status === 'ready' && !nomination) steps.push('schedule')
  if (access.publisher && (row.status === 'ready' || row.status === 'scheduled') && (!nomination || row.win_live)) steps.push('publish')
  if (access.reviewer && row.kind === 'win_nomination' && row.win_id === null && ['ready', 'scheduled', 'published'].includes(row.status)) steps.push('nominate')
  if ((mine && row.status !== 'published') || access.publisher) if (row.status !== 'withdrawn') steps.push('withdraw')
  return {
    ...toRow(ctx)(row),
    body: row.body,
    revision: row.revision,
    version: row.version,
    person: row.contact_id !== null && row.person ? { id: row.contact_id, name: row.person } : null,
    event: row.event_id !== null && row.event ? { id: row.event_id, title: row.event, date: row.event_date ?? '' } : null,
    consentNeeded: row.consent_needed === null ? null : row.consent_needed === 1,
    scheduledFor: row.scheduled_for,
    publishedAt: row.published_at,
    publishedUrl: row.published_url,
    takedownNeeded: row.takedown_needed === 1,
    winId: row.win_id,
    assets: (assets.results as { id: number; kind: 'trov' | 'link' | 'file'; label: string; trov_ticket: number | null; trov_slug: string | null; url: string | null; content_type: string | null }[]).map((asset) => ({
      id: asset.id,
      kind: asset.kind,
      label: asset.label || (asset.trov_ticket ? `Trov #${asset.trov_ticket}` : asset.trov_slug ? 'Trov artifact' : (asset.url ?? 'File')),
      url: asset.kind === 'file' ? `/api/admin/scouting/content/assets/${asset.id}/file` : asset.kind === 'trov' ? (parseTrov(String(asset.trov_ticket ?? ''))?.url ?? `https://trov.dev/builders/#artifacts/${asset.trov_slug}`) : asset.url,
      contentType: asset.content_type,
    })),
    consents: (consents.results as { id: number; person_name: string; channel: Channel; status: ConsentStatus; evidence: string }[]).map((entry) => ({ id: entry.id, personName: entry.person_name, channel: entry.channel, status: entry.status, evidence: entry.evidence })),
    revisions: (revisions.results as { revision: number; title: string; decision: string | null; comment: string; created_by: string; reviewer_email: string | null; created_at: string }[]).map((entry) => ({
      revision: entry.revision,
      title: entry.title,
      decision: entry.decision,
      comment: entry.comment,
      by: team.mate(entry.created_by),
      reviewer: team.maybe(entry.reviewer_email),
      at: entry.created_at,
    })),
    steps,
    canEdit: mine && !['published', 'withdrawn'].includes(row.status),
    canConsent: mine || staff(access),
  }
}

async function reviewers({ db, team }: Scouting): Promise<{ review: string[]; publish: string[] }> {
  const { results } = await db.prepare(`SELECT lower(h.email) AS email, r.content_access FROM role_holders h JOIN roles r ON r.id = h.role_id WHERE h.email IS NOT NULL AND r.content_access <> ''`).all<{ email: string; content_access: string }>()
  const of = (kind: string) => results.filter((row) => row.content_access === kind && team.portal.has(row.email)).map((row) => row.email)
  return { review: [...new Set([...of('reviewer'), ...team.heads])], publish: of('publisher').length ? of('publisher') : team.heads }
}

app.get('/content', async (c) => {
  const ctx = await scouting(c)
  if (!contributes(ctx.access)) throw new ApiError(403, 'Scouting is for the scouting team.')
  const { scope, status = '' } = c.req.query()
  // A draft is its writer's until they submit it.
  const { results } = await ctx.db
    .prepare(`${select(ctx.access)} WHERE (i.status <> 'draft' OR i.owner_email = ?) AND ${scope === 'team' ? '1' : `i.owner_email = ${lit(ctx.me)}`} ORDER BY i.id DESC LIMIT 500`)
    .bind(ctx.me)
    .all<Row>()
  const items = results.map(toRow(ctx))
  const counts: Record<string, number> = {}
  for (const item of items) counts[item.status] = (counts[item.status] ?? 0) + 1
  return c.json({ items: status ? items.filter((item) => item.status === status) : items.filter((item) => item.status !== 'withdrawn'), counts })
})
app.get('/content/:id', async (c) => c.json({ item: await load(await scouting(c), idParam(c)) }))

type Asset = { kind: 'trov'; label: string; reference: string } | { kind: 'link'; label: string; url: string }
function addAssets(commit: Commit, item: string, assets: Asset[], by: string): void {
  for (const asset of assets) {
    if (asset.kind === 'link') {
      commit.and(`INSERT INTO content_assets (item_id, kind, label, url, added_by) SELECT ${item}, 'link', ?, ?, ? WHERE ${commit.gate}`, [asset.label, asset.url, by])
      continue
    }
    const trov = parseTrov(asset.reference)
    if (!trov) throw new ApiError(400, 'That isn’t a Trov ticket or artifact.', { reference: 'A ticket number, or a trov.dev link' })
    commit.and(`INSERT INTO content_assets (item_id, kind, label, trov_slug, trov_ticket, added_by) SELECT ${item}, 'trov', ?, ?, ?, ? WHERE ${commit.gate}`, [asset.label, trov.kind === 'artifact' ? trov.ref : null, trov.kind === 'ticket' ? Number(trov.ref) : null, by])
  }
}
/** What was attached when this version was sent, so an approval says exactly what it covered. */
const SNAPSHOT = (item: string) => `(SELECT COALESCE(json_group_array(json_object('id', id, 'kind', kind, 'ref', COALESCE(url, object_key, trov_slug, trov_ticket))), '[]') FROM content_assets WHERE item_id = ${item} AND upload_state = 'ready')`

app.post('/content', async (c) => {
  const ctx = await scouting(c)
  const { db, access, me } = ctx
  if (!contributes(access)) throw new ApiError(403, 'Scouting is for the scouting team.')
  const input = await readBody(c, contentInput)
  if (input.contactId !== null) {
    const open = await db.prepare(`SELECT ${personDetailSql(access, 'c.id')} AS ok FROM contacts c WHERE c.id = ?`).bind(input.contactId).first<{ ok: number }>()
    if (!open?.ok) throw notFound()
  }
  // A nomination is always for the Wins Wall, whatever the form had picked before.
  const nomination = input.kind === 'win_nomination'
  const commit = await ctx.commit()
  commit.first(
    `INSERT INTO content_items (kind, purpose, channel, status, owner_email, contact_id, event_id, campus_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [input.kind, nomination ? 'win' : input.purpose, nomination ? 'wins_wall' : input.channel, input.submit ? 'submitted' : 'draft', me, input.contactId, input.eventId, input.campusId],
    { entity: 'content', action: input.submit ? 'submitted' : 'created', credited: me },
  )
  addAssets(commit, commit.newId, input.assets, me)
  commit.and(`INSERT INTO content_revisions (item_id, revision, title, body, assets, created_by) SELECT ${commit.newId}, 1, ?, ?, ${SNAPSHOT(commit.newId)}, ? WHERE ${commit.gate}`, [input.title, input.body, me])
  // Whoever it's about starts as someone to ask.
  if (input.contactId !== null) commit.and(`INSERT INTO content_consents (item_id, contact_id, person_name, channel, recorded_by) SELECT ${commit.newId}, id, name, ?, ? FROM contacts WHERE id = ? AND ${commit.gate}`, [nomination ? 'wins_wall' : input.channel, me, input.contactId])
  if (input.submit) commit.notify((await reviewers(ctx)).review, 'content_review', 'content')
  const id = await commit.run()
  return c.json({ item: await load(ctx, id) }, 201)
})

// Any change to what people would see is a new version, and needs approving again.
app.post('/content/:id/revisions', async (c) => {
  const ctx = await scouting(c)
  const { me } = ctx
  const input = await readBody(c, contentEdit)
  const row = await rowById(ctx, idParam(c))
  if (row.owner_email.toLowerCase() !== me) throw new ApiError(403, 'Only whoever submitted it can edit it.')
  if (['published', 'withdrawn'].includes(row.status)) throw new ApiError(409, 'It’s already out. Withdraw it and submit a new one.')
  if (row.kind === 'win_nomination' && input.channel !== 'wins_wall') throw new ApiError(422, 'A nomination is for the Wins Wall.')
  const next = row.revision + 1
  // A draft stays a draft; anything further along goes back to being submitted.
  const status = row.status === 'draft' ? 'draft' : 'submitted'
  const commit = await ctx.commit()
  // Out of review and back in, so the step from in_review is one the database allows.
  if (row.status === 'in_review') throw new ApiError(409, 'Someone’s reviewing it now. Wait for their answer, or ask them to send it back.')
  commit.first(
    `UPDATE content_items SET status = ?, revision = ?, approved_revision = NULL, consent_needed = NULL, publish_authorized_by = NULL, publish_authorized_at = NULL, scheduled_for = NULL, channel = ?, version = version + 1, updated_at = datetime('now') WHERE id = ? AND version = ?`,
    [status, next, input.channel, row.id, input.version],
    { entity: 'content', id: row.id, action: 'revised', from: String(row.revision), to: String(next) },
  )
  for (const asset of input.removeAssets) commit.and(`UPDATE content_assets SET upload_state = 'removed' WHERE id = ? AND item_id = ? AND ${commit.gate}`, [asset, row.id])
  addAssets(commit, String(row.id), input.addAssets, me)
  commit.and(`INSERT INTO content_revisions (item_id, revision, title, body, assets, created_by) SELECT ?, ?, ?, ?, ${SNAPSHOT(String(row.id))}, ? WHERE ${commit.gate}`, [row.id, next, input.title, input.body, me])
  // Agreeing to one channel isn't agreeing to another: everyone has to be asked again for the new one.
  if (input.channel !== row.channel) {
    commit.and(`INSERT OR IGNORE INTO content_consents (item_id, contact_id, person_name, channel, recorded_by) SELECT DISTINCT item_id, contact_id, person_name, ?, ? FROM content_consents WHERE item_id = ? AND ${commit.gate}`, [input.channel, me, row.id])
  }
  if (status === 'submitted') commit.notify((await reviewers(ctx)).review, 'content_review', 'content', row.id)
  await commit.run()
  return c.json({ item: await load(ctx, row.id) }, 201)
})

app.post('/content/:id/step', async (c) => {
  const ctx = await scouting(c)
  const { db, access, me } = ctx
  const input = await readBody(c, contentStepInput)
  const row = await rowById(ctx, idParam(c))
  const mine = row.owner_email.toLowerCase() === me
  const commit = await ctx.commit()
  const move = (to: ContentStatus, sets = '', params: (string | number | null)[] = [], action = 'status') =>
    commit.first(`UPDATE content_items SET status = ?, ${sets} version = version + 1, updated_at = datetime('now') WHERE id = ? AND version = ?`, [to, ...params, row.id, input.version], { entity: 'content', id: row.id, action, from: row.status, to, credited: row.owner_email })

  if (input.step === 'submit') {
    if (!mine) throw new ApiError(403, 'Only whoever wrote it can submit it.')
    if (row.status !== 'draft') throw new ApiError(422, 'Change it first, then it goes back for review.')
    move('submitted').notify((await reviewers(ctx)).review, 'content_review', 'content', row.id)
  } else if (input.step === 'start_review' || input.step === 'approve' || input.step === 'request_changes') {
    if (!access.reviewer) throw new ApiError(403, 'A content reviewer has to decide.')
    if (mine || (await authorOf(db, row)) === me) throw new ApiError(403, 'Someone other than whoever wrote it has to review it.')
    if (!['submitted', 'in_review'].includes(row.status)) throw new ApiError(409, 'It isn’t waiting on a review.')
    if (input.step === 'start_review') move('in_review')
    else {
      const approve = input.step === 'approve'
      if (row.status === 'submitted') {
        // Straight from the list: the review starts and ends in one go.
        commit.first(`UPDATE content_items SET status = 'in_review' WHERE id = ? AND version = ? AND status = 'submitted'`, [row.id, input.version], { entity: 'content', id: row.id, action: 'status', from: 'submitted', to: 'in_review' })
      } else commit.first(`UPDATE content_items SET updated_at = datetime('now') WHERE id = ? AND version = ? AND status = 'in_review'`, [row.id, input.version], { entity: 'content', id: row.id, action: 'decided' })
      commit
        .and(`UPDATE content_revisions SET decision = ?, comment = ?, reviewer_email = ?, reviewed_at = datetime('now') WHERE item_id = ? AND revision = ? AND ${commit.gate}`, [approve ? 'approved' : 'changes_requested', input.comment, me, row.id, row.revision])
        .and(
          `UPDATE content_items SET status = ?, approved_revision = ${approve ? 'revision' : 'NULL'}, consent_needed = ?, version = version + 1, updated_at = datetime('now') WHERE id = ? AND ${commit.gate}`,
          [approve ? 'ready' : 'changes_requested', input.step === 'approve' ? Number(input.consentNeeded) : null, row.id],
        )
        .also({ entity: 'content', id: row.id, action: 'status', from: 'in_review', to: approve ? 'ready' : 'changes_requested' })
        .notify([row.owner_email], 'content_decided', 'content', row.id)
      if (approve) commit.notify((await reviewers(ctx)).publish, 'content_ready', 'content', row.id)
    }
  } else if (input.step === 'schedule' || input.step === 'publish') {
    if (!access.publisher) throw new ApiError(403, 'A publisher has to do this.')
    if (row.kind === 'win_nomination' && (input.step === 'schedule' || !row.win_live)) throw new ApiError(422, 'A win goes out from the Wins page. Mark it published here once it’s there.')
    if (input.step === 'schedule') {
      const at = new Date(input.at).toISOString().slice(0, 19).replace('T', ' ')
      if (Date.parse(input.at) <= Date.now()) throw new ApiError(400, 'Pick a time that hasn’t passed.', { at: 'In the past' })
      move('scheduled', "publish_authorized_by = ?, publish_authorized_at = datetime('now'), scheduled_for = ?,", [me, at])
    } else {
      move('published', "publish_authorized_by = COALESCE(publish_authorized_by, ?), publish_authorized_at = COALESCE(publish_authorized_at, datetime('now')), published_by = ?, published_at = datetime('now'), published_url = ?,", [me, me, input.url], 'published')
    }
    commit.notify([row.owner_email], 'content_decided', 'content', row.id)
  } else {
    if (!(access.publisher || (mine && row.status !== 'published'))) throw new ApiError(403, 'A publisher has to take down something that’s out.')
    move('withdrawn', 'takedown_needed = 0,').notify([row.owner_email], 'content_decided', 'content', row.id)
  }
  await commit.run()
  return c.json({ item: await load(ctx, row.id) })
})

app.put('/content/:id/consents', async (c) => {
  const ctx = await scouting(c)
  const { me } = ctx
  const input = await readBody(c, consentInput)
  const row = await rowById(ctx, idParam(c))
  if (input.contactId !== null && input.contactId !== row.contact_id) {
    const open = await ctx.db.prepare(`SELECT ${personDetailSql(ctx.access, 'c.id')} AS ok FROM contacts c WHERE c.id = ?`).bind(input.contactId).first<{ ok: number }>()
    if (!open?.ok) throw notFound()
  }
  const commit = await ctx.commit()
  commit.first(
    `INSERT INTO content_consents (item_id, contact_id, person_name, channel, status, evidence, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (item_id, person_name, channel) DO UPDATE SET status = excluded.status, evidence = CASE WHEN excluded.evidence = '' THEN evidence ELSE excluded.evidence END, recorded_by = excluded.recorded_by, updated_at = datetime('now')`,
    [row.id, input.contactId, input.personName, input.channel, input.status, input.evidence, me],
    { entity: 'content', id: row.id, action: 'consent', to: input.status },
  )
  if ((input.status === 'withdrawn' || input.status === 'refused') && input.channel === row.channel) {
    // Not out yet: it stops. Already out: that's what happened, so it stays published and gets flagged.
    commit
      .and(`UPDATE content_items SET status = 'ready', scheduled_for = NULL, publish_authorized_by = NULL, publish_authorized_at = NULL, version = version + 1 WHERE id = ? AND status = 'scheduled' AND ${commit.gate}`, [row.id])
      .and(`UPDATE content_items SET takedown_needed = 1, version = version + 1 WHERE id = ? AND status = 'published' AND ${commit.gate}`, [row.id])
    if (row.status === 'published') commit.notify((await reviewers(ctx)).publish, 'content_takedown', 'content', row.id)
  }
  // The win it became hears the same answer. A no takes it off the site at once.
  if (row.win_id !== null && input.channel === 'wins_wall') {
    if (input.status === 'pending') commit.and(`DELETE FROM win_consents WHERE win_id = ? AND person_name = ? AND ${commit.gate}`, [row.win_id, input.personName])
    else commit.and(
      `INSERT INTO win_consents (win_id, person_name, contact_id, status, evidence, recorded_by) SELECT ?, person_name, contact_id, status, evidence, ? FROM content_consents
       WHERE item_id = ? AND channel = 'wins_wall' AND person_name = ? AND ${commit.gate} ON CONFLICT (win_id, person_name) DO UPDATE SET status = excluded.status, evidence = excluded.evidence, recorded_by = excluded.recorded_by, updated_at = datetime('now')`,
      [row.win_id, me, row.id, input.personName],
    )
    if (input.status !== 'given') commit.add(consentGone(ctx.db, String(row.win_id), commit.gate))
  }
  await commit.run()
  return c.json({ item: await load(ctx, row.id) })
})

// An approved nomination becomes a win on the Wins page, unpublished, for whoever runs the Wins Wall to finish.
app.post('/content/:id/nominate', async (c) => {
  const ctx = await scouting(c)
  const row = await rowById(ctx, idParam(c))
  if (!ctx.access.reviewer) throw new ApiError(403, 'A content reviewer has to do this.')
  if (row.kind !== 'win_nomination' || !['ready', 'scheduled', 'published'].includes(row.status)) throw new ApiError(422, 'Approve the nomination first.')
  if (row.win_id !== null) throw new ApiError(409, 'It’s already on the Wins page.')
  // A draft there is already out of the submitter's hands, so everyone in it has to have agreed by now.
  const ok = `(NOT EXISTS (SELECT 1 FROM content_consents c WHERE c.item_id = content_items.id AND c.channel = 'wins_wall' AND c.status <> 'given')
    AND ((consent_needed = 0 AND contact_id IS NULL) OR EXISTS (SELECT 1 FROM content_consents c WHERE c.item_id = content_items.id AND c.channel = 'wins_wall' AND c.status = 'given')))`
  if (!(await ctx.db.prepare(`SELECT 1 FROM content_items WHERE id = ? AND ${ok}`).bind(row.id).first())) throw new ApiError(422, 'Record everyone’s consent for the Wins Wall first.')
  const commit = await ctx.commit()
  await commit
    .first(`UPDATE content_items SET version = version + 1 WHERE id = ? AND version = ? AND win_id IS NULL AND ${ok}`, [row.id, row.version], { entity: 'content', id: row.id, action: 'nominated' })
    .and(`INSERT INTO wins (project, blurb, event, placement, team, published) SELECT ?, ?, ?, 'To confirm', ?, 0 WHERE ${commit.gate}`, [row.title, row.body.slice(0, 300), row.event ?? 'To confirm', JSON.stringify(row.person ? [{ name: row.person, href: null }] : [])])
    .and(`UPDATE content_items SET win_id = last_insert_rowid() WHERE id = ? AND ${commit.gate}`, [row.id])
    .and(carryConsents(row.id, `(SELECT win_id FROM content_items WHERE id = ${row.id})`, ctx.me, commit.gate))
    .run()
  return c.json({ item: await load(ctx, row.id) })
})

// ---- Files ----------------------------------------------------------------------------------------------

const MAX_FILES = 10
const fileName = (header: string) => {
  try {
    return decodeURIComponent(header)
  } catch {
    return ''
  }
}

app.post('/content/:id/files', async (c) => {
  const ctx = await scouting(c)
  const store = mediaStore(c.env)
  if (!store.uploads) throw new ApiError(503, 'Uploads aren’t set up yet. Link the file or its Trov artifact instead.')
  const row = await rowById(ctx, idParam(c))
  if (row.owner_email.toLowerCase() !== ctx.me) throw new ApiError(403, 'Only whoever submitted it can add files.')
  // Files are part of what gets approved, so they go on before that.
  if (!['draft', 'submitted', 'changes_requested'].includes(row.status)) throw new ApiError(409, 'It’s past the point of adding files. Edit it first.')
  const held = await ctx.db.prepare(`SELECT COUNT(*) AS n FROM content_assets WHERE item_id = ? AND kind = 'file'`).bind(row.id).first<{ n: number }>()
  if ((held?.n ?? 0) >= MAX_FILES) throw new ApiError(409, `Up to ${MAX_FILES} files on one submission.`)
  const type = (c.req.header('Content-Type') ?? '').split(';')[0].trim().toLowerCase()
  const size = Number(c.req.header('Content-Length') ?? 0)
  if (size > MAX_UPLOAD) throw new ApiError(413, 'Files can be up to 95 MB. Link anything bigger.')
  const body = c.req.raw.body
  if (!body) throw new ApiError(400, 'There’s no file in that.')
  // Read only its first bytes to check it is what it says, then pass the whole thing on without holding it in memory.
  const [head, rest] = body.tee()
  const reader = head.getReader()
  const first = (await reader.read()).value ?? new Uint8Array()
  void reader.cancel()
  if (!looksLike(type, first)) {
    void rest.cancel()
    throw new ApiError(415, 'Photos (JPEG, PNG, WebP), video (MP4, MOV, WebM) and PDFs only.')
  }
  const key = `scouting/${row.id}/${randomToken(18)}`
  const label = fileName(c.req.header('X-File-Name') ?? '').replace(/[^\w .()-]/g, '_').slice(0, 160) || 'File'
  const saved = await store.put(key, rest, type)
  if (saved.size === 0 || saved.size > MAX_UPLOAD) {
    await store.remove(key)
    throw new ApiError(saved.size ? 413 : 400, saved.size ? 'Files can be up to 95 MB. Link anything bigger.' : 'That file is empty.')
  }
  const commit = await ctx.commit()
  try {
    // The version moves on, so a reviewer who hasn't seen this file can't approve it by accident.
    await commit
      .first(`UPDATE content_items SET version = version + 1, updated_at = datetime('now') WHERE id = ? AND version = ? AND status IN ('draft', 'submitted', 'changes_requested')`, [row.id, row.version], { entity: 'content', id: row.id, action: 'file_added' })
      .and(`INSERT INTO content_assets (item_id, kind, label, object_key, content_type, size, added_by) SELECT ?, 'file', ?, ?, ?, ?, ? WHERE ${commit.gate}`, [row.id, label, key, type, saved.size, ctx.me])
      // Still being looked at: the version on record has to include it.
      .and(`UPDATE content_revisions SET assets = ${SNAPSHOT(String(row.id))} WHERE item_id = ? AND revision = ? AND decision IS NULL AND ${commit.gate}`, [row.id, row.revision])
      .run()
  } catch (error) {
    await store.remove(key)
    throw error
  }
  return c.json({ item: await load(ctx, row.id) }, 201)
})

app.get('/content/assets/:id/file', async (c) => {
  const ctx = await scouting(c)
  const asset = await ctx.db.prepare(`SELECT item_id, object_key FROM content_assets WHERE id = ? AND kind = 'file' AND upload_state = 'ready'`).bind(idParam(c)).first<{ item_id: number; object_key: string }>()
  if (!asset) throw notFound()
  await rowById(ctx, asset.item_id)
  const file = await mediaStore(c.env).open(asset.object_key, c.req.raw.headers)
  if (!file) throw notFound()
  return file
})

export default app
