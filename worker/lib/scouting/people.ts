import { ApiError } from '../http.ts'
import type { Commit } from './commit.ts'
import { keepEventTotals, keepTotals } from './metrics.ts'
import { consentIsTheirs, leaveWins, type Leaving } from './wins.ts'

// One person, one contacts row. Finding theirs, joining two that turn out to be the same person,
// and removing someone completely.

/** The contact a People entry ("m12", "c4") stands for. Null for a member who has none yet. */
export async function contactFor(db: D1Database, key: string): Promise<{ contactId: number | null; member: { id: number; name: string; email: string } | null }> {
  const id = Number(key.slice(1))
  if (key.startsWith('m')) {
    const member = await db.prepare('SELECT id, name, email FROM members WHERE id = ?').bind(id).first<{ id: number; name: string; email: string }>()
    if (!member) throw new ApiError(404, 'That person isn’t in People any more.')
    // Their linked contact, or the one under the same email, which People already shows as them.
    const row = await db.prepare('SELECT id FROM contacts WHERE member_id = ? OR (member_id IS NULL AND email = ?) ORDER BY member_id IS NULL, id LIMIT 1').bind(id, member.email).first<{ id: number }>()
    return { contactId: row?.id ?? null, member }
  }
  const contact = await db.prepare('SELECT id FROM contacts WHERE id = ?').bind(id).first<{ id: number }>()
  if (!contact) throw new ApiError(404, 'That person isn’t in People any more.')
  return { contactId: id, member: null }
}

/** The same, making the contact when a member has none yet: the way an event's guests already do it. */
export async function ensureContact(db: D1Database, key: string, by: string): Promise<number> {
  const { contactId, member } = await contactFor(db, key)
  if (contactId !== null) return contactId
  // Two answers from one member at the same moment make one contact: the second finds the first's.
  await db
    .prepare(`INSERT INTO contacts (name, email, created_by, member_id, member_linked_by, member_linked_at) VALUES (?, ?, ?, ?, ?, datetime('now')) ON CONFLICT DO NOTHING`)
    .bind(member!.name, member!.email, by, member!.id, by)
    .run()
  return (await db.prepare('SELECT id FROM contacts WHERE member_id = ?').bind(member!.id).first<{ id: number }>())!.id
}

/**
 * Take someone's scouting away: every track with its notes, scores and history, and their events.
 * Past totals keep their numbers, with nothing left that says whose they were.
 */
export function removeScouting(db: D1Database, contactId: number, gate = '1'): D1PreparedStatement[] {
  const run = (sql: string, ...params: (string | number)[]) => db.prepare(`${sql} AND ${gate}`).bind(...params)
  return [
    ...keepTotals(db, 'contact_id', contactId, gate),
    keepEventTotals(db, 'a.contact_id = ?', contactId, gate),
    run('DELETE FROM event_import_rows WHERE participation_id IN (SELECT id FROM event_participation WHERE contact_id = ?)', contactId),
    run('DELETE FROM event_participation WHERE contact_id = ?', contactId),
    run('DELETE FROM scout_profiles WHERE contact_id = ?', contactId),
    ...leavePublished(db, { contacts: [contactId] }, gate),
  ]
}

/** Take someone off wins and content, whether their consent was tied to them or only typed under their name. */
function leavePublished(db: D1Database, who: Leaving, gate = '1'): D1PreparedStatement[] {
  const theirs = consentIsTheirs('content_consents', who)
  return [
    ...leaveWins(db, who, gate),
    // Anything of theirs that's already out needs taking down; anything still coming stops.
    db.prepare(`UPDATE content_items SET takedown_needed = 1 WHERE status = 'published' AND id IN (SELECT c.item_id FROM content_consents c WHERE ${theirs} AND c.status = 'given') AND ${gate}`),
    db.prepare(`UPDATE content_consents AS c SET status = 'withdrawn', person_name = 'Removed person ' || id, evidence = '', contact_id = NULL WHERE ${theirs} AND ${gate}`),
  ]
}

/** Delete one track and everything on it. The person stays in People, and so do their events. */
export function deleteTrack(db: D1Database, commit: Commit, track: { id: number; profile_id: number; kind: string; version: number }, reason = ''): Commit {
  return commit
    .first('UPDATE scout_tracks SET version = version + 1 WHERE id = ? AND version = ?', [track.id, track.version], { entity: 'track', id: track.id, action: 'deleted', from: track.kind, reason })
    .add(keepTotals(db, 'track_id', track.id, commit.gate))
    .and(`DELETE FROM scout_tracks WHERE id = ? AND ${commit.gate}`, [track.id])
    .and(`DELETE FROM scout_profiles WHERE id = ? AND do_not_contact = 0 AND NOT EXISTS (SELECT 1 FROM scout_tracks WHERE profile_id = ?) AND ${commit.gate}`, [track.profile_id, track.profile_id])
}

/** Where someone's name still turns up in what teammates typed, by place and number, never the words. */
export async function mentionsOf(db: D1Database, name: string): Promise<{ where: string; id: number }[]> {
  const places: [string, string, string, string?][] = [
    ['Request', 'scout_requests', "title || ' ' || context"],
    ['Request message', 'scout_request_messages', 'body'],
    ['Announcement or team note', 'scout_posts', "title || ' ' || body"],
    ['Objective', 'scout_objectives', "title || ' ' || detail"],
    ['Task', 'scout_tasks', "title || ' ' || detail"],
    ['Conversation', 'scout_conversations', 'body'],
    ['Content', 'content_revisions', "title || ' ' || body", 'item_id'],
    ['Win', 'wins', "project || ' ' || blurb || ' ' || description || ' ' || team || ' ' || next_steps"],
    ['Email in the Inbox', 'mail_messages', "subject || ' ' || text", 'thread_id'],
  ]
  const results = await db.batch<{ id: number }>(places.map(([, table, text, key = 'id']) => db.prepare(`SELECT DISTINCT ${key} AS id FROM ${table} WHERE instr(lower(${text}), lower(?)) > 0 LIMIT 20`).bind(name)))
  return results.flatMap((result, index) => result.results.map((row) => ({ where: places[index][0], id: row.id })))
}

/** Scouting's side of "send me what you have". */
export async function copyOf(db: D1Database, contactId: number): Promise<Record<string, unknown> | null> {
  const mine = 'track_id IN (SELECT t.id FROM scout_tracks t JOIN scout_profiles p ON p.id = t.profile_id WHERE p.contact_id = ?)'
  const parts: [string, string][] = [
    ['person', 'SELECT name, email, link, kind, created_at FROM contacts WHERE id = ?'],
    ['profile', 'SELECT headline, project, profile_url, interests, do_not_contact, created_at FROM scout_profiles WHERE contact_id = ?'],
    ['tracks', 'SELECT t.kind, t.stage, t.state, t.source, t.venture, t.support_needs, t.created_at FROM scout_tracks t JOIN scout_profiles p ON p.id = t.profile_id WHERE p.contact_id = ?'],
    ['links', `SELECT label, url, created_at FROM scout_artifacts WHERE ${mine}`],
    ['conversations', `SELECT kind, happened_on, body FROM scout_conversations WHERE ${mine} ORDER BY happened_on`],
    ['nextSteps', `SELECT title, detail, due_on, done_at FROM scout_tasks WHERE ${mine}`],
    ['opportunities', `SELECT * FROM scout_opportunities WHERE ${mine}`],
    ['fit', `SELECT v.name AS profile, a.score / 100.0 AS score, a.assessed_at, k.label AS question, w.rating, w.evidence_url, w.evidence_note, w.observed_on FROM fit_assessments a JOIN fit_versions v ON v.id = a.fit_version_id LEFT JOIN fit_answers w ON w.assessment_id = a.id LEFT JOIN fit_criteria k ON k.id = w.criterion_id WHERE a.${mine}`],
    ['events', 'SELECT e.title, e.date, a.invited_on, a.registered_on, a.response, a.attendance, a.evidence FROM event_participation a JOIN events e ON e.id = a.event_id WHERE a.contact_id = ?'],
    ['publicationConsent', 'SELECT channel, status, evidence FROM content_consents WHERE contact_id = ?'],
  ]
  const results = await db.batch(parts.map(([, sql]) => db.prepare(sql).bind(contactId)))
  if (!results[0].results.length) return null
  return Object.fromEntries(parts.map(([name], index) => [name, results[index].results]))
}

/**
 * What goes before a member does: the scouting on every contact that is them, and the contacts Scouting tied
 * to them. For the batch that deletes the member, so all of it goes or none of it does.
 */
export async function removeMemberScouting(db: D1Database, member: { id: number; email: string }): Promise<D1PreparedStatement[]> {
  const { results } = await db
    .prepare('SELECT c.id FROM contacts c JOIN members m ON m.id = ? WHERE c.member_id = m.id OR c.email = m.email')
    .bind(member.id)
    .all<{ id: number }>()
  return [
    // First, while everything that says which records are this person is still there.
    ...leavePublished(db, { contacts: results.map((row) => row.id), member: member.id }),
    ...results.flatMap((row) => removeScouting(db, row.id)),
    db.prepare('DELETE FROM event_import_rows WHERE email = ?').bind(member.email),
    db.prepare('DELETE FROM event_participation WHERE walk_in_email = ?').bind(member.email),
    db.prepare('DELETE FROM contacts WHERE member_id = ?').bind(member.id),
  ]
}

/**
 * Everything on one person that Scouting works from, gone in one batch: their scouting, their People entry (a
 * contact, a membership, sign-ups), and email to and from them, whether or not anyone had linked it to them.
 * Other people's records and email stay, and so does an account they have somewhere else, like a portal sign-in.
 */
export async function erasePerson(db: D1Database, contactId: number, gate: string): Promise<D1PreparedStatement[]> {
  const contact = await db
    .prepare(`SELECT c.email, c.member_id, m.email AS member_email FROM contacts c LEFT JOIN members m ON m.id = c.member_id OR (c.member_id IS NULL AND m.email = c.email) WHERE c.id = ?`)
    .bind(contactId)
    .first<{ email: string | null; member_id: number | null; member_email: string | null }>()
  const emails = [...new Set([contact?.email, contact?.member_email].filter((email): email is string => Boolean(email)).map((email) => email.toLowerCase()))]
  const threads: number[] = []
  for (const email of emails) {
    const { results } = await db.prepare(`SELECT DISTINCT thread_id AS id FROM mail_messages WHERE from_email = ?1 OR instr(lower(to_addrs), ?1) > 0`).bind(email).all<{ id: number }>()
    threads.push(...results.map((row) => row.id))
  }
  const run = (sql: string, ...params: (string | number)[]) => db.prepare(`${sql} AND ${gate}`).bind(...params)
  return [
    ...removeScouting(db, contactId, gate),
    // Email conversations and asks hold what was written to and about them.
    run('DELETE FROM mail_threads WHERE contact_id = ?', contactId),
    run('DELETE FROM asks WHERE contact_id = ?', contactId),
    ...emails.flatMap((email) => [
      run('DELETE FROM asks WHERE contact_id IS NULL AND to_email = ?', email),
      // What they wrote, and what went to them alone. In email others were on too, only their address comes off.
      run('DELETE FROM mail_messages WHERE from_email = ?', email),
      run(`DELETE FROM mail_messages WHERE ${ON('to_addrs')} AND json_array_length(to_addrs) + json_array_length(cc_addrs) = 1`, `<${email}>`, email),
      ...['to_addrs', 'cc_addrs'].map((column) =>
        run(`UPDATE mail_messages SET ${column} = (SELECT COALESCE(json_group_array(value), '[]') FROM json_each(${column}) WHERE NOT ${IS}) WHERE ${ON(column)}`, `<${email}>`, email, `<${email}>`, email),
      ),
      run('DELETE FROM event_import_rows WHERE email = ?', email),
      run('DELETE FROM event_participation WHERE walk_in_email = ?', email),
      run('DELETE FROM rsvps WHERE email = ?', email),
      run('DELETE FROM fund_interest WHERE email = ?', email),
      run('DELETE FROM role_applications WHERE email = ?', email),
      run('DELETE FROM founder_applications WHERE email = ?', email),
      run('DELETE FROM board_interest WHERE email = ?', email),
      run('DELETE FROM members WHERE email = ?', email),
    ]),
    // A conversation that was only theirs has nothing left in it.
    ...(threads.length ? [run(`DELETE FROM mail_threads WHERE id IN (${threads.join(', ')}) AND NOT EXISTS (SELECT 1 FROM mail_messages m WHERE m.thread_id = mail_threads.id)`)] : []),
    run('DELETE FROM contacts WHERE id = ?', contactId),
  ]
}
/** An address in a list of them, bare or as "Name <address>". Not LIKE: D1 takes no pattern over 50 bytes, and "_" would match any letter. */
const IS = '(instr(lower(value), ?) > 0 OR lower(value) = ?)'
const ON = (column: string) => `(json_valid(${column}) AND EXISTS (SELECT 1 FROM json_each(${column}) WHERE ${IS}))`

/** What stops two contacts from being joined as they are. */
export async function mergeConflicts(db: D1Database, keep: number, drop: number): Promise<string[]> {
  const [kinds, members] = await db.batch<{ kind: string; n: number }>([
    db
      .prepare('SELECT t.kind, COUNT(*) AS n FROM scout_tracks t JOIN scout_profiles p ON p.id = t.profile_id WHERE p.contact_id IN (?, ?) GROUP BY t.kind HAVING COUNT(*) > 1')
      .bind(keep, drop),
    db.prepare(`SELECT 'member' AS kind, COUNT(DISTINCT member_id) AS n FROM contacts WHERE id IN (?, ?) AND member_id IS NOT NULL`).bind(keep, drop),
  ])
  return [
    ...kinds.results.map((row) => `Both have a ${row.kind} track. Delete the one you don’t need first.`),
    ...((members.results[0]?.n ?? 0) > 1 ? ['They’re linked to two different members.'] : []),
  ]
}

/** Move everything from one contact to another and delete the empty one. */
export function mergeStatements(db: D1Database, keep: number, drop: number, memberId: number | null, gate: string): D1PreparedStatement[] {
  const run = (sql: string, ...params: (string | number)[]) => db.prepare(`${sql} AND ${gate}`).bind(...params)
  const move = (table: string, column = 'contact_id', or = '') => run(`UPDATE ${or} ${table} SET ${column} = ? WHERE ${column} = ?`, keep, drop)
  return [
    // At an event both were on: the kept row takes whatever the other one knew, the strongest attendance first.
    run(
      `UPDATE event_participation SET
         invited_by = COALESCE(event_participation.invited_by, d.invited_by), invited_on = COALESCE(event_participation.invited_on, d.invited_on),
         registered_via = CASE WHEN event_participation.registered_on IS NULL THEN d.registered_via ELSE event_participation.registered_via END,
         registered_on = COALESCE(event_participation.registered_on, d.registered_on),
         method = CASE WHEN event_participation.attendance <> 'attended' AND d.attendance <> '' THEN d.method ELSE event_participation.method END,
         evidence = CASE WHEN event_participation.attendance <> 'attended' AND d.attendance <> '' THEN d.evidence ELSE event_participation.evidence END,
         recorded_by = CASE WHEN event_participation.attendance <> 'attended' AND d.attendance <> '' THEN d.recorded_by ELSE event_participation.recorded_by END,
         recorded_at = CASE WHEN event_participation.attendance <> 'attended' AND d.attendance <> '' THEN d.recorded_at ELSE event_participation.recorded_at END,
         credited_email = COALESCE(event_participation.credited_email, d.credited_email),
         attendance = CASE WHEN event_participation.attendance <> 'attended' AND d.attendance <> '' THEN d.attendance ELSE event_participation.attendance END,
         version = event_participation.version + 1
       FROM event_participation d WHERE event_participation.contact_id = ? AND d.contact_id = ? AND d.event_id = event_participation.event_id`,
      keep,
      drop,
    ),
    run('DELETE FROM event_participation WHERE contact_id = ? AND event_id IN (SELECT event_id FROM event_participation WHERE contact_id = ?)', drop, keep),
    move('event_participation'),
    // Tracks move across; an empty second profile goes.
    run('UPDATE scout_tracks SET profile_id = (SELECT id FROM scout_profiles WHERE contact_id = ?) WHERE profile_id = (SELECT id FROM scout_profiles WHERE contact_id = ?) AND EXISTS (SELECT 1 FROM scout_profiles WHERE contact_id = ?)', keep, drop, keep),
    // Being asked not to contact someone holds whichever record is kept, and blanks are filled from the other.
    run(
      `UPDATE scout_profiles SET do_not_contact = MAX(scout_profiles.do_not_contact, d.do_not_contact), headline = CASE WHEN scout_profiles.headline = '' THEN d.headline ELSE scout_profiles.headline END,
         project = CASE WHEN scout_profiles.project = '' THEN d.project ELSE scout_profiles.project END, profile_url = CASE WHEN scout_profiles.profile_url = '' THEN d.profile_url ELSE scout_profiles.profile_url END,
         interests = CASE WHEN scout_profiles.interests = '[]' THEN d.interests ELSE scout_profiles.interests END,
         member_evidence = CASE WHEN scout_profiles.member_evidence = '' THEN d.member_evidence ELSE scout_profiles.member_evidence END, version = scout_profiles.version + 1
       FROM scout_profiles d WHERE scout_profiles.contact_id = ? AND d.contact_id = ?`,
      keep,
      drop,
    ),
    run('DELETE FROM scout_profiles WHERE contact_id = ? AND EXISTS (SELECT 1 FROM scout_profiles WHERE contact_id = ?)', drop, keep),
    move('scout_profiles'),
    move('campus_people', 'contact_id', 'OR IGNORE'),
    move('event_guests', 'contact_id', 'OR IGNORE'),
    ...['interactions', 'follow_ups', 'intros', 'deals', 'asks', 'mail_threads', 'content_items', 'content_consents', 'win_consents'].map((table) => move(table)),
    move('intros', 'lead_id'),
    move('scout_opportunities', 'target_contact_id'),
    // The kept row fills its own gaps from the other before it goes.
    run('UPDATE contacts SET member_id = NULL WHERE id = ?', drop),
    db.prepare(`UPDATE contacts SET member_id = ?, updated_at = datetime('now') WHERE id = ? AND ${gate}`).bind(memberId, keep),
    run(`UPDATE contacts SET email = COALESCE(email, (SELECT email FROM contacts WHERE id = ?)), link = CASE WHEN link = '' THEN (SELECT link FROM contacts WHERE id = ?) ELSE link END WHERE id = ?`, drop, drop, keep),
    run('DELETE FROM contacts WHERE id = ?', drop),
  ]
}
