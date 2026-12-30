import { Hono } from 'hono'
import {
  attendanceSetting,
  checkinHookInput,
  checkinInput,
  engagementInput,
  ENGAGEMENT_STATUSES,
  identifyInput,
  importInput,
  PREVIEW_AT_ONCE,
  SAVE_AT_ONCE,
  walkInInput,
  type CheckinSheet,
  type EngagementStatus,
  type ImportResult,
} from '../../../shared/scouting.ts'
import { bostonDay, bostonToday } from '../../lib/dates.ts'
import { randomToken, sha256 } from '../../lib/crypto.ts'
import { ApiError, idParam, readBody } from '../../lib/http.ts'
import { lit, mineSql, notFound, personDetailSql, personSql, requireCan, scoutingOn, type Access } from '../../lib/scouting/access.ts'
import type { Incoming } from '../../../shared/checkinFile.ts'
import { Matcher, onTheDay, type Landing, type Match } from '../../lib/scouting/attendance.ts'
import { Commit } from '../../lib/scouting/commit.ts'
import { scouting, type Scouting } from '../../lib/scouting/context.ts'
import { knownBy } from '../../lib/scouting/find.ts'
import { ensureContact } from '../../lib/scouting/people.ts'
import { engagementSelect, toEngagement, type EngagementRow } from '../../lib/scouting/rows.ts'
import type { AppEnv } from '../../types.ts'

// Who was invited, who registered and who came. One row per person per event, and three separate
// facts on it: an invitation or a registration is never read as having been there.

const app = new Hono<AppEnv>()

interface EventRow {
  id: number
  title: string
  date: string
}
async function eventById(db: D1Database, id: number): Promise<EventRow> {
  const row = await db.prepare('SELECT id, title, date FROM events WHERE id = ?').bind(id).first<EventRow>()
  if (!row) throw new ApiError(404, 'That event no longer exists.')
  return row
}

/** Running check-in: Community, the Head, or someone asked to help with this event. */
async function requireCheckin(ctx: Scouting, eventId: number): Promise<{ manager: boolean }> {
  if (ctx.access.checkin) return { manager: true }
  const helper = await ctx.db.prepare('SELECT 1 FROM event_checkin_helpers WHERE event_id = ? AND email = ?').bind(eventId, ctx.me).first()
  if (!helper) throw new ApiError(403, 'Community or the Head of Scouting runs check-in.')
  return { manager: false }
}

/** Whose number someone's attendance counts toward: who invited them, or their builder track's owner now. */
const CREDIT = (contact: string) => `COALESCE(invited_by, (SELECT t.owner_email FROM scout_tracks t JOIN scout_profiles p ON p.id = t.profile_id WHERE p.contact_id = ${contact} AND t.kind = 'builder'))`

// ---- The list, and one person's status ------------------------------------------------------------

app.get('/events', async (c) => {
  const { db, access } = await scouting(c)
  const { results } = await db
    .prepare(
      `SELECT e.id, e.title, e.date, k.status FROM events e LEFT JOIN event_checkins k ON k.event_id = e.id
       WHERE e.placeholder = 0 AND ${access.scout || access.checkin ? '1' : `EXISTS (SELECT 1 FROM event_checkin_helpers h WHERE h.event_id = e.id AND h.email = ${lit(access.email)})`} ORDER BY e.date DESC LIMIT 200`,
    )
    .all<EventRow & { status: string | null }>()
  return c.json({ items: results.map((row) => ({ id: row.id, title: row.title, date: row.date, checkin: row.status ?? 'none' })) })
})

app.get('/engagement', async (c) => {
  const ctx = await scouting(c)
  const { db, access } = ctx
  if (!access.scout) throw new ApiError(403, 'Scouting is for the scouting team.')
  const { event = '', status = '', scope } = c.req.query()
  const mine = `EXISTS (SELECT 1 FROM scout_profiles vp JOIN scout_tracks vt ON vt.profile_id = vp.id WHERE vp.contact_id = a.contact_id AND ${mineSql(access, 'vt')})`
  // An invitation sent for a restricted prospect is only known to those who know the prospect.
  const { results } = await db
    .prepare(
      `${engagementSelect(access)} WHERE a.contact_id IS NOT NULL AND ${scope === 'team' ? personSql(access, 'a.contact_id') : mine}
       AND (a.invite_private = 0 OR ${personDetailSql(access, 'a.contact_id')}) AND (? = 0 OR a.event_id = ?) ORDER BY e.date DESC, c.name COLLATE NOCASE LIMIT 1000`,
    )
    .bind(Number(event) || 0, Number(event) || 0)
    .all<EngagementRow>()
  const rows = results.map(toEngagement(access))
  const attended = rows.filter((row) => row.status === 'attended')
  const came = new Set(attended.map((row) => row.person!.id))
  const { results: returning } = came.size
    ? await db.prepare(`SELECT contact_id FROM event_participation WHERE attendance = 'attended' AND contact_id IN (SELECT value FROM json_each(?)) GROUP BY contact_id HAVING COUNT(*) + MAX(attended_before) > 1`).bind(JSON.stringify([...came])).all<{ contact_id: number }>()
    : { results: [] }
  return c.json({
    items: (ENGAGEMENT_STATUSES as readonly string[]).includes(status) ? rows.filter((row) => row.status === status) : rows,
    totals: {
      reached: rows.filter((row) => ['invited', 'registered', 'attended'].includes(row.status)).length,
      awaiting: rows.filter((row) => row.status === 'registered').length,
      attended: attended.length,
      returning: returning.filter((row) => came.has(row.contact_id)).length,
    },
  })
})

app.post('/engagement', async (c) => {
  const ctx = await scouting(c)
  const { db, access, me } = ctx
  const input = await readBody(c, engagementInput)
  const event = await eventById(db, input.eventId)
  const person = await db
    .prepare(`SELECT c.id, ${personDetailSql(access, 'c.id')} AS edit, NOT EXISTS (SELECT 1 FROM scout_profiles p JOIN scout_tracks t ON t.profile_id = p.id WHERE p.contact_id = c.id AND t.visibility = 'team') AS hidden FROM contacts c WHERE c.id = ?`)
    .bind(input.contactId)
    .first<{ id: number; edit: number; hidden: number }>()
  if (!person || (!person.edit && !access.checkin)) throw notFound()
  if (!access.checkin) requireCan(access, 'record_attendance')
  await requireKept(db, event.id)
  const [sheet, current] = await Promise.all([
    db.prepare('SELECT status FROM event_checkins WHERE event_id = ?').bind(event.id).first<{ status: string }>(),
    db.prepare('SELECT id, version, attendance, response, registered_on, invited_on FROM event_participation WHERE event_id = ? AND contact_id = ?').bind(event.id, person.id).first<{ id: number; version: number; attendance: string; response: string; registered_on: string | null; invited_on: string | null }>(),
  ])
  if (sheet?.status === 'closed' && !access.checkin) throw new ApiError(409, 'Check-in is closed. Ask Community or the Head of Scouting to correct it.')
  const settling = input.status === 'attended' || input.status === 'no_show'
  if (settling && event.date > bostonToday()) throw new ApiError(422, 'That event hasn’t happened yet.', { status: 'Too early' })
  if (input.status === 'attended' && !input.evidence) throw new ApiError(400, 'Say how you know they were there.', { evidence: 'A check-in list, or who saw them' })
  if (current && input.version !== undefined && input.version !== current.version) throw new ApiError(409, 'Someone changed this while you were working. Reload it and try again.')

  // Pressed twice, or by two people at the door: already so, with nothing to add.
  if (settling && current?.attendance === input.status && input.version === undefined) {
    const same = await db.prepare(`${engagementSelect(access)} WHERE a.id = ?`).bind(current.id).first<EngagementRow>()
    return c.json({ item: toEngagement(access)(same!) })
  }

  const today = bostonToday()
  // Each status sets its own fact and clears only what it contradicts, so a correction keeps the rest.
  const sets: Record<EngagementStatus, string> = {
    invited: `invited_by = COALESCE(invited_by, ${lit(me)}), invited_on = COALESCE(invited_on, '${today}'), registered_on = NULL, registered_via = '', response = '', attendance = '', method = ''`,
    registered: `registered_on = COALESCE(registered_on, '${today}'), registered_via = CASE WHEN registered_on IS NULL THEN 'staff' ELSE registered_via END, response = '', attendance = '', method = ''`,
    attended: `attendance = 'attended', method = 'staff', response = ''`,
    no_show: `attendance = 'no_show', method = ''`,
    declined: `response = 'declined', attendance = '', method = ''`,
    cancelled: `response = 'cancelled', attendance = '', method = ''`,
  }
  const before: EngagementStatus | '' = !current ? '' : current.attendance ? (current.attendance as EngagementStatus) : current.response ? (current.response as EngagementStatus) : current.registered_on ? 'registered' : current.invited_on ? 'invited' : ''
  const commit = await ctx.commit()
  const change = { entity: 'engagement' as const, action: 'status', from: before, to: input.status, reason: before && settling ? 'corrected' : '' }
  if (current) {
    commit.first(
      `UPDATE event_participation SET ${sets[input.status]}, evidence = CASE WHEN ? <> '' THEN ? ELSE evidence END,
         recorded_by = CASE WHEN ? THEN ? ELSE recorded_by END, recorded_at = CASE WHEN ? THEN datetime('now') ELSE recorded_at END,
         credited_email = CASE WHEN ? THEN COALESCE(credited_email, ${CREDIT('contact_id')}) ELSE credited_email END, version = version + 1
       WHERE id = ? AND version = ?`,
      [input.evidence, input.evidence, Number(settling), me, Number(settling), Number(input.status === 'attended'), current.id, current.version],
      { ...change, id: current.id },
    )
  } else {
    // A new row says who asked them, unless all we know is that they turned up.
    const invited = input.status === 'invited' || input.status === 'declined' || input.status === 'cancelled'
    commit.first(
      `INSERT INTO event_participation (event_id, contact_id, invited_by, invited_on, invite_private, registered_on, registered_via, response, attendance, method, evidence, recorded_by, recorded_at, credited_email)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${settling ? "datetime('now')" : 'NULL'}, ${input.status === 'attended' ? CREDIT(String(person.id)).replace('invited_by, ', 'NULL, ') : 'NULL'})`,
      [
        event.id, person.id, invited ? me : null, invited ? today : null, person.hidden,
        input.status === 'registered' ? today : null, input.status === 'registered' ? 'staff' : '',
        input.status === 'declined' || input.status === 'cancelled' ? input.status : '',
        settling ? input.status : '', input.status === 'attended' ? 'staff' : '', input.evidence, settling ? me : null,
      ],
      change,
    )
  }
  const id = await commit.run()
  const row = await db.prepare(`${engagementSelect(access)} WHERE a.id = ?`).bind(id).first<EngagementRow>()
  return c.json({ item: toEngagement(access)(row!) }, current ? 200 : 201)
})

// ---- One event's check-in ------------------------------------------------------------------------------

async function sheet(ctx: Scouting, eventId: number): Promise<CheckinSheet> {
  const { db } = ctx
  const event = await eventById(db, eventId)
  // Running check-in is about the event: everyone on it shows, whether or not they're scouted, and nothing says if they are.
  const access: Access = { ...ctx.access, checkin: true }
  const [state, helpers, rows, unclear, back, cleared] = await db.batch([
    db.prepare('SELECT * FROM event_checkins WHERE event_id = ?').bind(eventId),
    db.prepare('SELECT email FROM event_checkin_helpers WHERE event_id = ? ORDER BY email').bind(eventId),
    db.prepare(`${engagementSelect(access)} WHERE a.event_id = ? AND (a.invite_private = 0 OR a.registered_on IS NOT NULL OR a.attendance <> '') ORDER BY COALESCE(c.name, a.walk_in_label) COLLATE NOCASE`).bind(eventId),
    db.prepare(`SELECT id, name, email, kind, occurred_at FROM event_import_rows WHERE event_id = ? AND status = 'unclear' ORDER BY id`).bind(eventId),
    db
      .prepare(`SELECT COUNT(*) AS n FROM event_participation a WHERE a.event_id = ? AND a.attendance = 'attended' AND a.contact_id IS NOT NULL AND (a.attended_before = 1 OR EXISTS
        (SELECT 1 FROM event_participation b JOIN events f ON f.id = b.event_id WHERE b.contact_id = a.contact_id AND b.attendance = 'attended' AND f.date < ?))`)
      .bind(eventId, event.date),
    db.prepare('SELECT * FROM event_attendance_totals WHERE event_id = ?').bind(eventId),
  ])
  const row = state.results[0] as { status: string; code: string; form_url: string; headcount: number | null; version: number } | undefined
  // A helper needs to know who's here, not what a scout wrote about how they know.
  const people = (rows.results as unknown as EngagementRow[]).map(toEngagement(access)).map((entry) => (ctx.access.checkin ? entry : { ...entry, evidence: null }))
  // People since cleared or erased, as numbers.
  const was = (cleared.results[0] ?? {}) as Partial<Record<'invited' | 'registered' | 'attended' | 'no_show' | 'came_back', number>> & { cleared_at?: string | null }
  const count = (test: (entry: CheckinSheet['rows'][number]) => boolean) => people.filter(test).length
  return {
    event,
    opened: Boolean(row),
    closed: row?.status === 'closed',
    clearedAt: was.cleared_at ?? null,
    code: row?.code ?? '',
    formUrl: row?.form_url ?? '',
    headcount: row?.headcount ?? null,
    helpers: (helpers.results as { email: string }[]).map((entry) => entry.email),
    version: row?.version ?? 0,
    totals: {
      invited: count((entry) => entry.status === 'invited') + (was.invited ?? 0),
      registered: count((entry) => entry.registered) + (was.registered ?? 0),
      attended: count((entry) => entry.status === 'attended') + (was.attended ?? 0),
      unidentified: count((entry) => entry.unidentified !== null && entry.status === 'attended'),
      noShow: count((entry) => entry.status === 'no_show') + (was.no_show ?? 0),
      returning: (back.results[0] as { n: number }).n + (was.came_back ?? 0),
    },
    rows: people,
    unclear: (unclear.results as { id: number; name: string; email: string | null; kind: string; occurred_at: string }[]).map((entry) => ({
      id: entry.id,
      name: entry.name,
      email: entry.email,
      kind: entry.kind,
      reason: entry.kind === 'checkin' && !onTheDay(entry.occurred_at, event.date) ? `Answered on ${bostonDay(entry.occurred_at)}, not the day of the event` : entry.email ? 'More than one person this could be' : 'Only a name, and someone else has it too',
    })),
  }
}

app.get('/events/:id/checkin', async (c) => {
  const ctx = await scouting(c)
  const id = idParam(c)
  await requireCheckin(ctx, id)
  return c.json({ item: await sheet(ctx, id) })
})

app.put('/events/:id/checkin', async (c) => {
  const ctx = await scouting(c)
  const { db, access, me, team } = ctx
  const event = await eventById(db, idParam(c))
  if (!access.checkin) throw new ApiError(403, 'Community or the Head of Scouting runs check-in.')
  const input = await readBody(c, checkinInput)
  // Someone's only useful as a helper if they can sign in.
  for (const helper of input.helpers) if (!team.portal.has(helper)) throw new ApiError(422, `${helper} doesn’t have portal access.`, { helpers: 'Teammates only' })
  if (input.closed && event.date > bostonToday()) throw new ApiError(422, 'That event hasn’t happened yet.')
  const commit = await ctx.commit()
  const closing = [Number(input.closed), me, Number(input.closed)] as const
  if (input.version === undefined) {
    commit.first(
      `INSERT INTO event_checkins (event_id, form_url, code, headcount, opened_by) VALUES (?, ?, ?, ?, ?)`,
      // The code goes in the form's link, so an answer names its event. Random, so it can't be guessed for the next one.
      [event.id, input.formUrl, randomToken(6), input.headcount, me],
      { entity: 'checkin', id: event.id, action: 'opened' },
    )
  } else {
    commit.first(
      `UPDATE event_checkins SET form_url = ?, headcount = ?, status = CASE WHEN ? THEN 'closed' ELSE 'open' END, closed_by = CASE WHEN ? THEN ? ELSE NULL END,
         closed_at = CASE WHEN ? THEN datetime('now') ELSE NULL END, version = version + 1 WHERE event_id = ? AND version = ?`,
      [input.formUrl, input.headcount, closing[0], closing[0], closing[1], closing[2], event.id, input.version],
      { entity: 'checkin', id: event.id, action: input.closed ? 'closed' : 'updated' },
    )
  }
  commit.and(`DELETE FROM event_checkin_helpers WHERE event_id = ? AND ${commit.gate}`, [event.id])
  for (const helper of new Set(input.helpers)) commit.and(`INSERT INTO event_checkin_helpers (event_id, email, added_by) SELECT ?, ?, ? WHERE ${commit.gate}`, [event.id, helper, me])
  await commit.run()
  return c.json({ item: await sheet(ctx, event.id) })
})

/** Once an event's records are cleared, putting them back would count everyone twice. */
async function requireKept(db: D1Database, eventId: number): Promise<void> {
  if (await db.prepare('SELECT 1 FROM event_attendance_totals WHERE event_id = ? AND cleared_at IS NOT NULL').bind(eventId).first()) throw new ApiError(409, 'This event’s records were cleared for their age. Its totals are all that’s kept.')
}

async function openSheet(ctx: Scouting, eventId: number): Promise<EventRow> {
  const event = await eventById(ctx.db, eventId)
  const { manager } = await requireCheckin(ctx, eventId)
  const row = await ctx.db.prepare('SELECT status FROM event_checkins WHERE event_id = ?').bind(eventId).first<{ status: string }>()
  if (!row) throw new ApiError(409, 'Open check-in for this event first.')
  if (row.status === 'closed' && !manager) throw new ApiError(409, 'Check-in is closed.')
  await requireKept(ctx.db, eventId)
  return event
}

app.post('/events/:id/walk-ins', async (c) => {
  const ctx = await scouting(c)
  const event = await openSheet(ctx, idParam(c))
  const input = await readBody(c, walkInInput)
  if (event.date > bostonToday()) throw new ApiError(422, 'That event hasn’t happened yet.')
  const row: Incoming = { externalId: '', name: input.name, email: input.email, at: '' }
  const matcher = await Matcher.load(ctx.db, event.id, [row])
  const match = matcher.match(row)
  const commit = await ctx.commit()
  // Someone we already know by that email is marked as themselves, not as a second person.
  const target = match.status === 'unclear' ? ({ status: 'walk_in', participationId: null } as const) : await land(ctx.db, match, ctx.me)
  attend(commit, event.id, target, { ...row, email: match.status === 'unclear' ? '' : row.email }, 'staff', input.evidence, ctx.me)
  await commit.run()
  return c.json({ item: await sheet(ctx, event.id) }, 201)
})

/** A member's contact is made as their attendance is saved, linked to them: their own record, not a second one. */
const land = async (db: D1Database, match: Exclude<Match, { status: 'unclear' }>, by: string): Promise<Landing> =>
  match.status === 'member' ? { status: 'person', contactId: await ensureContact(db, `m${match.memberId}`, by), participationId: null } : match

/** The statement that records one person being there. The first to say so stands; a repeat changes nothing. */
function attend(commit: Commit, eventId: number, match: Landing, row: Incoming, method: 'staff' | 'form', evidence: string, by: string): void {
  if (match.participationId !== null) {
    commit.first(
      `UPDATE event_participation SET attendance = 'attended', method = ?, evidence = ?, recorded_by = ?, recorded_at = datetime('now'), response = '',
         credited_email = COALESCE(credited_email, ${CREDIT('contact_id')}), version = version + 1 WHERE id = ? AND attendance <> 'attended'`,
      [method, evidence, by, match.participationId],
      { entity: 'engagement', id: match.participationId, action: 'status', to: 'attended' },
    )
    return
  }
  const contact = match.status === 'person' ? match.contactId : null
  commit.first(
    `INSERT INTO event_participation (event_id, contact_id, walk_in_label, walk_in_email, attendance, method, evidence, recorded_by, recorded_at, credited_email)
     VALUES (?, ?, ?, ?, 'attended', ?, ?, ?, datetime('now'), ${contact === null ? 'NULL' : CREDIT(String(contact)).replace('invited_by, ', 'NULL, ')})`,
    [eventId, contact, contact === null ? row.name || row.email : '', contact === null ? row.email || null : null, method, evidence, by],
    { entity: 'engagement', action: 'status', to: 'attended' },
  )
}

app.post('/events/:id/identify', async (c) => {
  const ctx = await scouting(c)
  const event = await openSheet(ctx, idParam(c))
  const input = await readBody(c, identifyInput)
  const row = await ctx.db
    .prepare('SELECT id, version, walk_in_label, walk_in_email FROM event_participation WHERE id = ? AND event_id = ? AND contact_id IS NULL')
    .bind(input.rowId, event.id)
    .first<{ id: number; version: number; walk_in_label: string; walk_in_email: string | null }>()
  if (!row) throw notFound()
  const commit = await ctx.commit()
  // They may be in People already, as a member or added since: then it's them, not someone new.
  const known = 'addToPeople' in input && row.walk_in_email ? await knownBy(ctx.db, row.walk_in_email) : null
  const personKey = 'personKey' in input ? input.personKey : known?.key
  if (!personKey) {
    commit
      .first(`INSERT INTO contacts (name, email, kind, created_by) SELECT ?1, ?2, 'lead', ?3 WHERE NOT EXISTS (SELECT 1 FROM contacts WHERE email = ?2) AND NOT EXISTS (SELECT 1 FROM members WHERE email = ?2)`, [row.walk_in_label, row.walk_in_email, ctx.me], { entity: 'person', action: 'added' })
      .and(`UPDATE event_participation SET contact_id = ${commit.newId}, walk_in_label = '', walk_in_email = NULL, version = version + 1 WHERE id = ? AND version = ? AND ${commit.gate}`, [row.id, row.version])
  } else {
    const contactId = await ensureContact(ctx.db, personKey, ctx.me)
    const there = await ctx.db.prepare('SELECT id FROM event_participation WHERE event_id = ? AND contact_id = ?').bind(event.id, contactId).first<{ id: number }>()
    const change = { entity: 'engagement' as const, id: there?.id ?? row.id, action: 'identified' }
    if (there) {
      // They were already on the event: what the walk-in row knew moves over, and the spare row goes.
      commit
        .first(
          `UPDATE event_participation SET
             registered_via = CASE WHEN event_participation.registered_on IS NULL THEN w.registered_via ELSE event_participation.registered_via END, registered_on = COALESCE(event_participation.registered_on, w.registered_on),
             method = CASE WHEN event_participation.attendance <> 'attended' AND w.attendance <> '' THEN w.method ELSE event_participation.method END,
             evidence = CASE WHEN event_participation.attendance <> 'attended' AND w.attendance <> '' THEN w.evidence ELSE event_participation.evidence END,
             recorded_by = COALESCE(event_participation.recorded_by, w.recorded_by), recorded_at = COALESCE(event_participation.recorded_at, w.recorded_at),
             credited_email = COALESCE(event_participation.credited_email, event_participation.invited_by),
             attendance = CASE WHEN event_participation.attendance <> 'attended' AND w.attendance <> '' THEN w.attendance ELSE event_participation.attendance END, version = event_participation.version + 1
           FROM event_participation w WHERE event_participation.id = ? AND w.id = ? AND w.version = ?`,
          [there.id, row.id, row.version],
          change,
        )
        .and(`UPDATE event_import_rows SET participation_id = ? WHERE participation_id = ? AND ${commit.gate}`, [there.id, row.id])
        .and(`DELETE FROM event_participation WHERE id = ? AND ${commit.gate}`, [row.id])
    } else {
      commit.first(
        `UPDATE event_participation SET contact_id = ?, walk_in_label = '', walk_in_email = NULL, credited_email = ${CREDIT(String(contactId))}, version = version + 1 WHERE id = ? AND version = ?`,
        [contactId, row.id, row.version],
        change,
      )
    }
  }
  await commit.run()
  return c.json({ item: await sheet(ctx, event.id) })
})

/** Settle an unclear row by saying who it was, or that it's nobody we need. */
app.post('/events/:id/imports/:row', async (c) => {
  const ctx = await scouting(c)
  const event = await openSheet(ctx, idParam(c))
  const body = ((await c.req.json().catch(() => null)) ?? {}) as { personKey?: unknown }
  const contactId = typeof body.personKey === 'string' && /^[mc]\d+$/.test(body.personKey) ? await ensureContact(ctx.db, body.personKey, ctx.me) : null
  const row = await ctx.db
    .prepare(`SELECT * FROM event_import_rows WHERE id = ? AND event_id = ? AND status = 'unclear'`)
    .bind(idParam(c, 'row'), event.id)
    .first<{ id: number; kind: 'registration' | 'checkin'; name: string; email: string | null; occurred_at: string }>()
  if (!row) throw notFound()
  const commit = await ctx.commit()
  if (contactId === null) {
    commit.first(`UPDATE event_import_rows SET status = 'ignored' WHERE id = ? AND status = 'unclear'`, [row.id], { entity: 'checkin', id: event.id, action: 'row_ignored' })
  } else {
    const there = await ctx.db.prepare('SELECT id FROM event_participation WHERE event_id = ? AND contact_id = ?').bind(event.id, contactId).first<{ id: number }>()
    commit.first(`UPDATE event_import_rows SET status = 'matched' WHERE id = ? AND status = 'unclear'`, [row.id], { entity: 'checkin', id: event.id, action: 'row_matched' })
    commit.add(landRow(ctx.db, commit.gate, event.id, row.kind, { status: 'person', contactId, participationId: there?.id ?? null }, { externalId: '', name: row.name, email: row.email ?? '', at: row.occurred_at }, row.kind === 'checkin' ? 'google_form' : 'luma', ctx.me))
  }
  await commit.run()
  return c.json({ item: await sheet(ctx, event.id) })
})

// ---- Imports and the check-in form ------------------------------------------------------------------------

type Source = 'site' | 'luma' | 'google_form'

/** What one matched row does to the event. Used by imports, the form and settling an unclear row. */
function landRow(db: D1Database, gate: string, eventId: number, kind: 'registration' | 'checkin', match: Landing, row: Incoming, source: Source, by: string): D1PreparedStatement[] {
  const contact = match.status === 'person' ? match.contactId : null
  const label = contact === null ? row.name || row.email : ''
  const email = contact === null ? row.email || null : null
  if (kind === 'registration') {
    const day = bostonDay(row.at)
    if (match.participationId !== null) {
      return [db.prepare(`UPDATE event_participation SET registered_on = ?, registered_via = ?, version = version + 1 WHERE id = ? AND registered_on IS NULL AND ${gate}`).bind(day, source === 'site' ? 'site' : 'luma', match.participationId)]
    }
    return [
      db
        .prepare(`INSERT INTO event_participation (event_id, contact_id, walk_in_label, walk_in_email, registered_on, registered_via) SELECT ?, ?, ?, ?, ?, ? WHERE ${gate}`)
        .bind(eventId, contact, label, email, day, source === 'site' ? 'site' : 'luma'),
    ]
  }
  const evidence = `Check-in form, ${bostonDay(row.at)}`
  if (match.participationId !== null) {
    return [
      db
        .prepare(
          `UPDATE event_participation SET attendance = 'attended', method = 'form', evidence = ?, recorded_by = ?, recorded_at = datetime('now'), response = '',
             credited_email = COALESCE(credited_email, ${CREDIT('contact_id')}), version = version + 1 WHERE id = ? AND attendance <> 'attended' AND ${gate}`,
        )
        .bind(evidence, by, match.participationId),
    ]
  }
  return [
    db
      .prepare(
        `INSERT INTO event_participation (event_id, contact_id, walk_in_label, walk_in_email, attendance, method, evidence, recorded_by, recorded_at, credited_email)
         SELECT ?, ?, ?, ?, 'attended', 'form', ?, ?, datetime('now'), ${contact === null ? 'NULL' : CREDIT(String(contact)).replace('invited_by, ', 'NULL, ')} WHERE ${gate}`,
      )
      .bind(eventId, contact, label, email, evidence, by),
  ]
}

type Landed = Omit<ImportResult, 'next' | 'saved'>

/** Every row is its own batch, so a file that stops halfway keeps what's done, and sending it again adds only the rest. */
async function importRows(db: D1Database, by: string, event: EventRow, source: Source, rows: readonly Incoming[], save: boolean): Promise<Landed> {
  const kind = source === 'google_form' ? 'checkin' : 'registration'
  const [{ results: had }, matcher] = await Promise.all([
    db
      .prepare('SELECT external_id FROM event_import_rows WHERE event_id = ? AND source = ? AND external_id IN (SELECT value FROM json_each(?))')
      .bind(event.id, source, JSON.stringify(rows.map((row) => row.externalId)))
      .all<{ external_id: string }>(),
    Matcher.load(db, event.id, rows),
  ])
  const known = new Set(had.map((entry) => entry.external_id))
  const result: Landed = { matched: 0, walkIns: 0, unclear: 0, already: 0, rows: [] }
  /** People these rows have just put on the event, by email. */
  const added = new Map<string, Landing>()
  for (const row of rows) {
    if (known.has(row.externalId) || (kind === 'checkin' && matcher.repeated(row))) {
      result.already++
      continue
    }
    known.add(row.externalId)
    // Two answers from someone new, one after the other: the second has to find the row the first made.
    const before = added.get(row.email)
    if (before) await matcher.landed(db, event.id, before, row)
    const match: Match = kind === 'checkin' && !onTheDay(row.at, event.date) ? { status: 'unclear', reason: `Answered on ${bostonDay(row.at)}, not the day of the event` } : matcher.match(row)
    if (kind === 'checkin') matcher.answered(row)
    const ours = match.status === 'person' || match.status === 'member'
    if (ours) result.matched++
    else if (match.status === 'walk_in') result.walkIns++
    else result.unclear++
    result.rows.push({ name: row.name, email: row.email, outcome: ours ? 'Matched' : match.status === 'walk_in' ? 'Not in People yet' : match.reason })
    if (!save) continue
    const commit = await Commit.start(db, by, `import|${source}|${event.id}|${row.externalId}`)
    commit.first(
      `INSERT INTO event_import_rows (event_id, source, external_id, name, email, kind, occurred_at, status, imported_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [event.id, source, row.externalId, row.name, row.email || null, kind, row.at, ours ? 'matched' : match.status, by],
      { entity: 'checkin', id: event.id, action: kind === 'checkin' ? 'form_answer' : 'registration' },
    )
    const landing = match.status === 'unclear' ? null : await land(db, match, by)
    if (landing) {
      commit
        .add(landRow(db, commit.gate, event.id, kind, landing, row, source, by))
        .and(
          `UPDATE event_import_rows SET participation_id = (SELECT id FROM event_participation WHERE event_id = ? AND ${landing.status === 'person' ? 'contact_id = ?' : 'walk_in_email = ?'})
           WHERE event_id = ? AND source = ? AND external_id = ? AND ${commit.gate}`,
          [event.id, landing.status === 'person' ? landing.contactId : row.email, event.id, source, row.externalId],
        )
    }
    await commit.run()
    if (landing && landing.participationId === null && row.email) added.set(row.email, landing)
  }
  return result
}

app.post('/events/:id/import', async (c) => {
  const ctx = await scouting(c)
  if (!ctx.access.checkin) throw new ApiError(403, 'Community or the Head of Scouting runs check-in.')
  const event = await openSheet(ctx, idParam(c))
  const input = await readBody(c, importInput)
  let rows: Incoming[] = input.rows
  let next: number | null = null
  if (input.source === 'site') {
    const most = input.preview ? PREVIEW_AT_ONCE : SAVE_AT_ONCE
    const { results } = await ctx.db
      .prepare('SELECT id, name, lower(email) AS email, created_at FROM rsvps WHERE event_id = ? AND id > ? ORDER BY id LIMIT ?')
      .bind(event.id, input.after, most)
      .all<{ id: number; name: string; email: string; created_at: string }>()
    rows = results.map((row) => ({ externalId: String(row.id), name: row.name, email: row.email, at: row.created_at }))
    if (results.length === most) next = results.at(-1)!.id
  }
  const result: ImportResult = { ...(await importRows(ctx.db, ctx.me, event, input.source, rows, !input.preview)), next, saved: !input.preview }
  return c.json({ result })
})

/** Remember which column is which, so the next file reads itself. */
app.put('/attendance/columns', async (c) => {
  const ctx = await scouting(c)
  if (!ctx.access.checkin) throw new ApiError(403, 'Community or the Head of Scouting runs check-in.')
  const value = JSON.stringify(await readBody(c, attendanceSetting))
  const commit = await ctx.commit()
  await commit
    .first(
      `INSERT INTO scout_settings (key, value, updated_by) VALUES ('attendance', ?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, version = version + 1, updated_at = datetime('now')`,
      [value, ctx.me],
      { entity: 'setting', id: 0, action: 'changed', to: 'attendance' },
    )
    .run()
  return c.body(null, 204)
})

export default app

/**
 * POST /api/scouting/checkin: one answer at a time, sent by the check-in form's own script as each
 * comes in. No session: it proves itself with CHECKIN_HOOK_SECRET, and is off without one. It can
 * only add an answer to an event whose check-in is open, and says nothing back about anyone.
 */
export const checkinHook = new Hono<AppEnv>()
checkinHook.post('/api/scouting/checkin', async (c) => {
  const secret = (c.env as { CHECKIN_HOOK_SECRET?: string }).CHECKIN_HOOK_SECRET
  if (!scoutingOn(c.env) || !secret) throw new ApiError(404, 'Not found.')
  // Compared as hashes, so how long it takes says nothing about the secret.
  const given = c.req.header('Authorization')?.replace(/^Bearer /, '') ?? ''
  if ((await sha256(given)) !== (await sha256(secret))) throw new ApiError(401, 'Not allowed.')
  const input = await readBody(c, checkinHookInput)
  const event = await c.env.DB.prepare(`SELECT e.id, e.title, e.date FROM event_checkins k JOIN events e ON e.id = k.event_id WHERE k.code = ? AND k.status = 'open'`).bind(input.code).first<EventRow>()
  if (!event) throw new ApiError(404, 'No open check-in has that code.')
  if (!input.name && !input.email) throw new ApiError(400, 'A name or an email is needed.')
  const at = new Date(input.submittedAt).toISOString().slice(0, 19).replace('T', ' ')
  await requireKept(c.env.DB, event.id)
  await importRows(c.env.DB, 'checkin form', event, 'google_form', [{ externalId: input.responseId, name: input.name, email: input.email, at }], true)
  return c.json({ ok: true })
})
