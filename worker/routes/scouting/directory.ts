import { Hono, type Context } from 'hono'
import {
  addPersonInput,
  artifactInput,
  confirmNameInput,
  FOUND_LABELS,
  conversationInput,
  memberLinkInput,
  mergeInput,
  ownerInput,
  profilePatch,
  STAGES,
  TRACK_KINDS,
  trackPatch,
  versionInput,
  type TrackKind,
} from '../../../shared/scouting.ts'
import { requireGate } from '../../lib/access.ts'
import { bostonToday } from '../../lib/dates.ts'
import { ApiError, idParam, readBody } from '../../lib/http.ts'
import { detailSql, editableTrack, mineListSql, notFound, requireCan, requireScout, summarySql, trackFor } from '../../lib/scouting/access.ts'
import type { Change } from '../../lib/scouting/commit.ts'
import { scouting, type Scouting } from '../../lib/scouting/context.ts'
import { listTracks, loadPerson, type ListQuery } from '../../lib/scouting/directory.ts'
import { findPeople, fromSignup, knownBy } from '../../lib/scouting/find.ts'
import { contactFor, copyOf, deleteTrack, erasePerson, mentionsOf, mergeConflicts, mergeStatements } from '../../lib/scouting/people.ts'
import { assertAssignable } from '../../lib/scouting/team.ts'
import { afterMove, expireTransfers, ownerChange } from '../../lib/scouting/transfers.ts'
import type { AppEnv } from '../../types.ts'
import { proposeTransfer } from './requests.ts'

// Builders and prospects: the two lists, adding someone, and one person's record and tracks.

const app = new Hono<AppEnv>()

const oneOf = <T extends string>(value: string | undefined, options: readonly T[], fallback: T): T => (options.includes(value as T) ? (value as T) : fallback)
export const pageOf = (c: Context) => Math.max(0, Math.floor(Number(c.req.query('page')) || 0))

app.get('/people', async (c) => {
  const ctx = await scouting(c)
  requireScout(ctx.access)
  const kind = oneOf(c.req.query('kind'), TRACK_KINDS, 'builder')
  const query: ListQuery = {
    kind,
    mine: c.req.query('scope') !== 'team',
    q: c.req.query('q')?.trim() ?? '',
    stage: c.req.query('stage') ?? '',
    source: c.req.query('source') ?? '',
    evidence: oneOf(c.req.query('evidence'), ['', 'scored', 'unassessed'], ''),
    identity: oneOf(c.req.query('identity'), ['', 'missing_contact', 'no_member', 'member'], ''),
    sort: oneOf(c.req.query('sort'), ['name', 'owner', 'fit', 'due'], 'name'),
    profile: c.req.query('profile') ?? (kind === 'builder' ? 'build_night' : 'founder'),
    archived: c.req.query('archived') === '1',
  }
  return c.json(await listTracks(ctx, query, pageOf(c)))
})

/** Anyone Proto already knows, to start scouting: People, leads, and everyone who has signed up for something. */
app.get('/find', async (c) => {
  const ctx = await scouting(c)
  requireScout(ctx.access)
  return c.json({ items: await findPeople(ctx, (c.req.query('q') ?? '').trim().slice(0, 100)) })
})

/** People this viewer can record things about, for pickers. */
app.get('/people/mine', async (c) => {
  const { db, access } = await scouting(c)
  requireScout(access)
  const { results } = await db
    .prepare(`SELECT DISTINCT c.id, c.name FROM scout_tracks t JOIN scout_profiles p ON p.id = t.profile_id JOIN contacts c ON c.id = p.contact_id WHERE t.archived_at IS NULL AND ${access.can('see_all') ? '1' : mineListSql(access)} ORDER BY c.name COLLATE NOCASE`)
    .all<{ id: number; name: string }>()
  return c.json({ items: results })
})

app.post('/people', async (c) => {
  const ctx = await scouting(c)
  const { db, access, team, me } = ctx
  requireScout(access)
  const input = await readBody(c, addPersonInput)
  // A sign-up is only a name and an email. Whoever it belongs to in People is used; otherwise they're added now.
  const signup = input.personKey?.includes(':') ? await fromSignup(db, input.personKey) : null
  const personKey = signup ? ('personKey' in signup ? signup.personKey : null) : input.personKey
  if (signup && 'name' in signup) Object.assign(input, signup)
  if (signup) input.source ||= FOUND_LABELS[input.personKey!.split(':')[0]]
  const found = personKey ? await contactFor(db, personKey) : null
  const contactId = found?.contactId ?? null

  if (!found) {
    if (!input.name) throw new ApiError(400, 'Check the highlighted fields.', { name: 'Who are they?' })
    // Everyone in the portal can already see People, so pointing at a match gives nothing away.
    const sameEmail = input.email ? await knownBy(db, input.email) : null
    if (sameEmail) throw new ApiError(409, `${sameEmail.name} is already in People with that email. Pick them instead.`, { duplicate: sameEmail.key })
    if (!input.confirmNew) {
      const alike = await db
        .prepare(`SELECT 'm' || id AS key, name FROM members WHERE name = ?1 COLLATE NOCASE UNION ALL SELECT 'c' || id, name FROM contacts WHERE name = ?1 COLLATE NOCASE LIMIT 1`)
        .bind(input.name)
        .first<{ key: string; name: string }>()
      const sameLink = input.url ? await db.prepare('SELECT id, name FROM contacts WHERE link = ? LIMIT 1').bind(input.url).first<{ id: number; name: string }>() : null
      if (alike || sameLink) throw new ApiError(409, `${alike?.name ?? sameLink?.name} is already in People. Is this the same person?`, { possible: alike?.key ?? `c${sameLink?.id}` })
    }
  }

  // A scout who picks someone else as the scout is proposing it: they hold it until it's accepted.
  const wanted = input.ownerEmail === undefined ? me : input.ownerEmail
  if (wanted) assertAssignable(team, wanted)
  const direct = access.can('assign') || wanted === me
  const owner = direct ? wanted : me

  let kinds = [...new Set(input.tracks)]
  if (contactId !== null) {
    const { results } = await db
      .prepare(
        `SELECT p.do_not_contact, t.id, t.kind, ${summarySql(access)} AS visible, ${detailSql(access)} AS mine FROM scout_profiles p LEFT JOIN scout_tracks t ON t.profile_id = p.id WHERE p.contact_id = ?`,
      )
      .bind(contactId)
      .all<{ do_not_contact: number; id: number | null; kind: TrackKind | null; visible: number; mine: number }>()
    const seen = results.filter((row) => row.visible).map((row) => row.kind!)
    if (kinds.every((kind) => seen.includes(kind))) return c.json({ item: await loadPerson(ctx, contactId), existing: true })
    // Taking up someone another scout already works with, someone who asked not to be contacted, and
    // someone on a restricted track all get the same answer, so it never says which.
    const hidden = results.some((row) => row.id !== null && !row.visible)
    const others = results.some((row) => row.visible && !row.mine)
    if ((hidden || others || results.some((row) => row.do_not_contact)) && !access.can('see_all')) {
      const commit = await ctx.commit()
      await commit
        .first('UPDATE contacts SET updated_at = updated_at WHERE id = ?', [contactId], { entity: 'person', id: contactId, action: 'confirm_requested' })
        .notify(team.heads, 'confirm_person', 'person', contactId)
        .run()
      return c.json({ pending: true, message: 'The Head of Scouting has to confirm this one. They’ve been told.' }, 202)
    }
    const has = results.filter((row) => row.id !== null).map((row) => row.kind!)
    if (kinds.every((kind) => has.includes(kind))) return c.json({ item: await loadPerson(ctx, contactId), existing: true })
    kinds = kinds.filter((kind) => !has.includes(kind))
  }

  const commit = await ctx.commit()
  const name = found?.member?.name ?? input.name
  const headline = input.headline || input.project.slice(0, 160)
  if (contactId === null) {
    commit.first(
      // Looked for again as it's saved: two scouts adding the same person at the same moment both got past the check above.
      `INSERT INTO contacts (name, email, kind, link, created_by, member_id, member_linked_by, member_linked_at)
       SELECT ?1, ?2, 'lead', ?3, ?4, ?5, ?6, CASE WHEN ?5 IS NULL THEN NULL ELSE datetime('now') END
       WHERE NOT EXISTS (SELECT 1 FROM contacts WHERE email = ?2) AND (?5 IS NOT NULL OR (NOT EXISTS (SELECT 1 FROM members WHERE email = ?2)
         AND (?7 OR NOT EXISTS (SELECT 1 FROM contacts WHERE name = ?1 COLLATE NOCASE))))`,
      [name, found?.member?.email ?? (input.email || null), input.url, me, found?.member?.id ?? null, found?.member ? me : null, Number(input.confirmNew)],
      { entity: 'person', action: 'added' },
    )
  } else {
    // Someone already in People: only their missing link to a member with the same email is filled in.
    commit.first(
      `UPDATE contacts SET member_id = COALESCE(member_id, ?), member_linked_by = CASE WHEN member_id IS NULL AND ? IS NOT NULL THEN ? ELSE member_linked_by END, updated_at = datetime('now') WHERE id = ?`,
      [found?.member?.id ?? null, found?.member?.id ?? null, me, contactId],
      { entity: 'person', id: contactId, action: 'tracked' },
    )
  }
  const person = commit.newId
  commit.and(
    `INSERT INTO scout_profiles (contact_id, headline, project, profile_url, created_by) SELECT ${person}, ?, ?, ?, ? WHERE ${commit.gate}
     ON CONFLICT (contact_id) DO UPDATE SET headline = CASE WHEN headline = '' THEN excluded.headline ELSE headline END, project = CASE WHEN project = '' THEN excluded.project ELSE project END,
       profile_url = CASE WHEN profile_url = '' THEN excluded.profile_url ELSE profile_url END`,
    [headline, input.project, input.url, me],
  )
  const trackId = (kind: TrackKind) => ({ sql: `(SELECT t.id FROM scout_tracks t JOIN scout_profiles p ON p.id = t.profile_id WHERE p.contact_id = ${person} AND t.kind = '${kind}')` })
  for (const kind of kinds) {
    commit
      .and(
        `INSERT INTO scout_tracks (profile_id, kind, stage, owner_email, visibility, source, created_by)
         SELECT id, ?, ?, ?, ?, ?, ? FROM scout_profiles WHERE contact_id = ${person} AND ${commit.gate}`,
        [kind, STAGES[kind][0], owner, kind === 'prospect' ? access.settings.general.prospectVisibility : 'team', input.source, me],
      )
      .also({ entity: 'track', id: trackId(kind), trackId: trackId(kind), action: 'created', to: kind, credited: me })
      .notify([owner], 'assigned', 'track', trackId(kind))
  }
  if (input.nextStep) {
    commit.and(`INSERT INTO scout_tasks (track_id, title, due_on, owner_email, created_by) SELECT ${trackId(kinds[0]).sql}, ?, ?, ?, ? WHERE ${commit.gate}`, [input.nextStep, input.nextDue, owner ?? me, me])
  }
  const id = await commit.run()
  if (!direct && wanted) {
    // Only what was just added. A track they already had stays with them.
    const { results } = await db.prepare('SELECT t.id FROM scout_tracks t JOIN scout_profiles p ON p.id = t.profile_id WHERE p.contact_id = ? AND t.owner_email = ? AND t.kind IN (SELECT value FROM json_each(?))').bind(id, me, JSON.stringify(kinds)).all<{ id: number }>()
    for (const row of results) await proposeTransfer(ctx, 'track', row.id, wanted, `Take on ${name}`, ':to' + row.id)
  }
  return c.json({ item: await loadPerson(ctx, id), proposed: !direct }, 201)
})

app.get('/people/:id', async (c) => c.json({ item: await loadPerson(await scouting(c), idParam(c)) }))

app.patch('/people/:id', async (c) => {
  const ctx = await scouting(c)
  const { db, access } = ctx
  const id = idParam(c)
  const input = await readBody(c, profilePatch)
  const person = await loadPerson(ctx, id)
  if (!person.canEdit) throw new ApiError(403, 'Only their scouts and the Head of Scouting can change this.')
  // Someone's address is People's, shared by the whole portal. A scout can fill in a missing one.
  if (input.email !== undefined && input.email !== (person.identity?.email ?? '')) {
    if (person.identity?.email && !access.can('see_all')) throw new ApiError(403, 'They already have an email. Ask the Head of Scouting to correct it.')
    const taken = input.email && (await db.prepare('SELECT 1 FROM contacts WHERE email = ? AND id <> ?').bind(input.email, id).first())
    // A member's address would make People treat the two as one person. That takes a confirmed link.
    const member = input.email && (await db.prepare('SELECT 1 FROM members WHERE email = ? AND id IS NOT (SELECT member_id FROM contacts WHERE id = ?)').bind(input.email, id).first())
    if (member) throw new ApiError(409, 'That’s a member’s email. Ask the Head of Scouting to link the two.', { email: 'A member’s' })
    if (taken) throw new ApiError(409, 'Someone else in People has that email. If they’re the same person, ask an admin to merge them.', { email: 'Already in People' })
  }
  const values: Record<string, string | number | undefined> = {
    headline: input.headline,
    project: input.project,
    profile_url: input.url,
    interests: input.interests && JSON.stringify(input.interests),
    do_not_contact: input.doNotContact === undefined ? undefined : Number(input.doNotContact),
  }
  const entries = Object.entries(values).filter((entry): entry is [string, string | number] => entry[1] !== undefined)
  const commit = await ctx.commit()
  commit.first(
    `UPDATE scout_profiles SET ${[...entries.map(([column]) => `${column} = ?`), 'version = version + 1', "updated_at = datetime('now')"].join(', ')} WHERE contact_id = ? AND version = ?`,
    [...entries.map(([, value]) => value), id, input.version],
    { entity: 'person', id, action: 'updated' },
  )
  if (input.email !== undefined) commit.and(`UPDATE contacts SET email = ?, updated_at = datetime('now') WHERE id = ? AND ${commit.gate}`, [input.email || null, id])
  await commit.run()
  return c.json({ item: await loadPerson(ctx, id) })
})

// ---- One track ---------------------------------------------------------------------------------

app.patch('/tracks/:id', async (c) => {
  const ctx = await scouting(c)
  const { access } = ctx
  const input = await readBody(c, trackPatch)
  const track = await editableTrack(ctx.db, access, idParam(c))
  const sets: string[] = []
  const params: (string | number | null)[] = []
  const changes: Change[] = []
  const set = (column: string, value: string | number | null) => {
    sets.push(`${column} = ?`)
    params.push(value)
  }
  const base = { entity: 'track' as const, id: track.id, trackId: track.id }
  if (input.stage !== undefined && input.stage !== track.stage) {
    // Any stage to any other: people skip steps, and mistakes get corrected. History keeps the path.
    if (!(STAGES[track.kind] as readonly string[]).includes(input.stage)) throw new ApiError(400, 'Not one of this track’s stages.', { stage: 'Pick another' })
    set('stage', input.stage)
    changes.push({ ...base, action: 'stage', from: track.stage, to: input.stage })
  }
  if (input.state !== undefined && input.state !== track.state) {
    if (input.state === 'closed' && !input.closeReason) throw new ApiError(400, 'Say why it’s closing.', { closeReason: 'Pick a reason' })
    set('state', input.state)
    set('close_reason', input.state === 'closed' ? input.closeReason! : '')
    changes.push({ ...base, action: 'state', from: track.state, to: input.state, reason: input.state === 'closed' ? input.closeReason : '' })
    // Closing files it in the archive, and opening it again brings it back. Pausing one that was archived by hand doesn't.
    if (input.state === 'closed') sets.push("archived_at = COALESCE(archived_at, datetime('now'))")
    else if (track.state === 'closed') sets.push('archived_at = NULL')
  }
  if (input.visibility !== undefined && input.visibility !== track.visibility) {
    requireCan(access, 'restrict', 'Only the Head of Scouting decides who knows about a prospect.')
    if (track.kind !== 'prospect') throw new ApiError(422, 'Only prospects can be restricted.')
    set('visibility', input.visibility)
    changes.push({ ...base, action: 'visibility', from: track.visibility, to: input.visibility })
  }
  if (input.archived !== undefined && input.archived !== (track.archived_at !== null) && input.state === undefined) {
    requireCan(access, 'archive')
    if (!input.archived && track.state === 'closed') throw new ApiError(422, 'It’s closed. Reopen it to bring it back.')
    sets.push(input.archived ? "archived_at = datetime('now')" : 'archived_at = NULL')
    changes.push({ ...base, action: input.archived ? 'archived' : 'restored' })
  }
  if (input.source !== undefined) set('source', input.source)
  if (input.venture !== undefined) set('venture', input.venture)
  if (input.supportNeeds !== undefined) set('support_needs', input.supportNeeds)
  if (sets.length === 0) return c.json({ item: await loadPerson(ctx, track.contact_id) })
  if (changes.length === 0) changes.push({ ...base, action: 'updated' })

  const commit = await ctx.commit()
  commit.first(`UPDATE scout_tracks SET ${sets.join(', ')}, version = version + 1, updated_at = datetime('now') WHERE id = ? AND version = ?`, [...params, track.id, input.version], changes[0])
  for (const change of changes.slice(1)) commit.also(change)
  if (input.state === 'closed' || input.archived) expireTransfers(commit, 'track', track.id)
  await commit.run()
  return c.json({ item: await loadPerson(ctx, track.contact_id) })
})

app.post('/tracks/:id/claim', async (c) => {
  const ctx = await scouting(c)
  requireCan(ctx.access, 'claim')
  const { version } = await readBody(c, versionInput)
  const track = await trackFor(ctx.db, ctx.access, idParam(c))
  if (track.owner_email) throw new ApiError(409, `${ctx.team.mate(track.owner_email).name} already has this one. Ask them for a handoff.`)
  if (track.visibility === 'restricted' && !ctx.access.can('see_all')) throw notFound()
  const commit = await ctx.commit()
  commit.first(`UPDATE scout_tracks SET owner_email = ?, version = version + 1, updated_at = datetime('now') WHERE id = ? AND version = ? AND owner_email IS NULL`, [ctx.me, track.id, version], ownerChange('track', track.id, null, ctx.me, 'claimed'))
  await afterMove(commit, 'track', track.id, null, ctx.me).run()
  return c.json({ item: await loadPerson(ctx, track.contact_id) })
})

app.put('/tracks/:id/owner', async (c) => {
  const ctx = await scouting(c)
  const input = await readBody(c, ownerInput)
  const track = await trackFor(ctx.db, ctx.access, idParam(c))
  requireCan(ctx.access, 'assign', 'Ask for a handoff instead: they accept, or the Head of Scouting approves.')
  if (input.ownerEmail) assertAssignable(ctx.team, input.ownerEmail)
  if (input.ownerEmail === track.owner_email?.toLowerCase()) return c.json({ item: await loadPerson(ctx, track.contact_id) })
  const commit = await ctx.commit()
  commit.first(`UPDATE scout_tracks SET owner_email = ?, version = version + 1, updated_at = datetime('now') WHERE id = ? AND version = ?`, [input.ownerEmail, track.id, input.version], ownerChange('track', track.id, track.owner_email, input.ownerEmail, 'reassigned'))
  await afterMove(commit, 'track', track.id, track.owner_email, input.ownerEmail).run()
  return c.json({ item: await loadPerson(ctx, track.contact_id) })
})

/** Sharing is the owner's call (or the Head's): a collaborator can read and change everything on the track. */
async function sharable(ctx: Scouting, id: number) {
  const track = await editableTrack(ctx.db, ctx.access, id)
  if (track.owner_email?.toLowerCase() !== ctx.me && !ctx.access.can('see_all')) throw new ApiError(403, 'Only its scout or the Head of Scouting can share this.')
  return track
}
app.put('/tracks/:id/collaborators/:email', async (c) => {
  const ctx = await scouting(c)
  const email = c.req.param('email').toLowerCase()
  const track = await sharable(ctx, idParam(c))
  assertAssignable(ctx.team, email, 'email')
  if (email === track.owner_email?.toLowerCase()) throw new ApiError(422, 'They already look after this.')
  const commit = await ctx.commit()
  await commit
    .first('INSERT INTO scout_collaborators (track_id, email, added_by) VALUES (?, ?, ?)', [track.id, email, ctx.me], { entity: 'track', id: track.id, trackId: track.id, action: 'shared', to: email })
    .notify([email], 'shared', 'track', track.id)
    .run()
  return c.json({ item: await loadPerson(ctx, track.contact_id) })
})
app.delete('/tracks/:id/collaborators/:email', async (c) => {
  const ctx = await scouting(c)
  const email = c.req.param('email').toLowerCase()
  const track = email === ctx.me ? await editableTrack(ctx.db, ctx.access, idParam(c)) : await sharable(ctx, idParam(c))
  const commit = await ctx.commit()
  await commit
    .first('DELETE FROM scout_collaborators WHERE track_id = ? AND email = ?', [track.id, email], { entity: 'track', id: track.id, trackId: track.id, action: 'unshared', to: email })
    // Their open next steps go back to whoever looks after the person.
    .and(`UPDATE scout_tasks SET owner_email = ?, version = version + 1 WHERE track_id = ? AND owner_email = ? AND done_at IS NULL AND ${commit.gate}`, [track.owner_email ?? ctx.me, track.id, email])
    .run()
  return c.body(null, 204)
})

app.post('/tracks/:id/conversations', async (c) => {
  const ctx = await scouting(c)
  const { me } = ctx
  const input = await readBody(c, conversationInput)
  const track = await editableTrack(ctx.db, ctx.access, idParam(c))
  if (input.alsoShare && track.kind === 'prospect') throw new ApiError(422, 'A prospect’s conversations stay in Scouting.')
  if (input.happenedOn > bostonToday()) throw new ApiError(400, 'That day hasn’t happened yet.', { happenedOn: 'Pick today or earlier' })
  if (input.correctsId !== undefined) {
    const old = await ctx.db.prepare('SELECT created_by FROM scout_conversations WHERE id = ? AND track_id = ?').bind(input.correctsId, track.id).first<{ created_by: string }>()
    if (!old) throw notFound()
    if (old.created_by.toLowerCase() !== me) throw new ApiError(403, 'Only whoever logged it can correct it.')
  }
  const commit = await ctx.commit()
  commit.first(
    'INSERT INTO scout_conversations (track_id, kind, happened_on, body, supersedes_id, created_by) VALUES (?, ?, ?, ?, ?, ?)',
    [track.id, input.kind, input.happenedOn, input.body, input.correctsId ?? null, me],
    { entity: 'conversation', trackId: track.id, action: input.correctsId ? 'corrected' : 'created', on: input.happenedOn },
  )
  if (input.alsoShare && input.kind !== 'note') {
    commit
      .and(`INSERT INTO interactions (kind, happened_on, summary, contact_id, created_by) SELECT ?, ?, ?, ?, ? WHERE ${commit.gate}`, [input.kind, input.happenedOn, input.body, track.contact_id, me])
      .and(`UPDATE scout_conversations SET shared_interaction_id = last_insert_rowid() WHERE id = ${commit.newId} AND ${commit.gate}`)
  }
  await commit.run()
  return c.json({ item: await loadPerson(ctx, track.contact_id) }, 201)
})

app.post('/tracks/:id/artifacts', async (c) => {
  const ctx = await scouting(c)
  const input = await readBody(c, artifactInput)
  const track = await editableTrack(ctx.db, ctx.access, idParam(c))
  const commit = await ctx.commit()
  // One taken off earlier comes back rather than clashing with itself.
  await commit
    .first(
      `INSERT INTO scout_artifacts (track_id, label, url, added_by) VALUES (?, ?, ?, ?)
       ON CONFLICT (track_id, url) DO UPDATE SET label = excluded.label, removed_at = NULL WHERE removed_at IS NOT NULL`,
      [track.id, input.label, input.url, ctx.me],
      { entity: 'track', id: track.id, trackId: track.id, action: 'artifact_linked' },
    )
    .run()
  return c.json({ item: await loadPerson(ctx, track.contact_id) }, 201)
})
app.delete('/artifacts/:id', async (c) => {
  const ctx = await scouting(c)
  const id = idParam(c)
  const row = await ctx.db.prepare('SELECT track_id FROM scout_artifacts WHERE id = ? AND removed_at IS NULL').bind(id).first<{ track_id: number }>()
  if (!row) throw notFound()
  const track = await editableTrack(ctx.db, ctx.access, row.track_id)
  const commit = await ctx.commit()
  // Hidden, not deleted: a fit rating may still point at it.
  await commit.first("UPDATE scout_artifacts SET removed_at = datetime('now') WHERE id = ? AND removed_at IS NULL", [id], { entity: 'track', id: track.id, trackId: track.id, action: 'artifact_removed' }).run()
  return c.json({ item: await loadPerson(ctx, track.contact_id) })
})

// Deletes one track and everything on it. The person stays in People, and so do their events.
app.delete('/tracks/:id', async (c) => {
  const ctx = await scouting(c)
  requireCan(ctx.access, 'delete_records')
  const { confirmName } = await readBody(c, confirmNameInput)
  const track = await editableTrack(ctx.db, ctx.access, idParam(c))
  if (confirmName.trim() !== track.name) throw new ApiError(409, 'Type their name exactly as it’s written.', { confirmName: 'Doesn’t match' })
  const commit = await ctx.commit()
  await deleteTrack(ctx.db, commit, track).run()
  return c.body(null, 204)
})

// ---- Identity -------------------------------------------------------------------------------------

app.post('/people/:id/member-link', async (c) => {
  const ctx = await scouting(c)
  requireCan(ctx.access, 'see_all', 'The Head of Scouting confirms who’s a member.')
  const id = idParam(c)
  const input = await readBody(c, memberLinkInput)
  await loadPerson(ctx, id)
  const [member, taken] = await Promise.all([
    ctx.db.prepare('SELECT id FROM members WHERE id = ?').bind(input.memberId).first(),
    ctx.db.prepare('SELECT id FROM contacts WHERE member_id = ? AND id <> ?').bind(input.memberId, id).first(),
  ])
  if (!member) throw new ApiError(404, 'There’s no member with that number.', { memberId: 'Not a member' })
  if (taken) throw new ApiError(409, 'That member is already linked to someone else in People. Ask an admin to merge the two.')
  const commit = await ctx.commit()
  // How they know is kept with their profile, where only the link's own access can read it.
  await commit
    .first(`UPDATE contacts SET member_id = ?, member_linked_by = ?, member_linked_at = datetime('now') WHERE id = ? AND member_id IS NOT ?`, [input.memberId, ctx.me, id, input.memberId], { entity: 'person', id, action: 'member_linked' })
    .and(`UPDATE scout_profiles SET member_evidence = ?, version = version + 1 WHERE contact_id = ? AND ${commit.gate}`, [input.evidence, id])
    .run()
  return c.json({ item: await loadPerson(ctx, id) })
})

app.post('/people/merge', async (c) => {
  requireGate(c, 'admin')
  const ctx = await scouting(c)
  const { keepContactId: keep, mergeContactId: drop, preview } = await readBody(c, mergeInput)
  if (keep === drop) throw new ApiError(400, 'Pick two different people.')
  const { results } = await ctx.db.prepare('SELECT id, name, member_id FROM contacts WHERE id IN (?, ?)').bind(keep, drop).all<{ id: number; name: string; member_id: number | null }>()
  if (results.length !== 2) throw notFound()
  const conflicts = await mergeConflicts(ctx.db, keep, drop)
  if (preview) return c.json({ keep: results.find((row) => row.id === keep), merge: results.find((row) => row.id === drop), conflicts })
  if (conflicts.length) throw new ApiError(409, conflicts[0])
  const commit = await ctx.commit()
  commit.first(`UPDATE contacts SET updated_at = datetime('now') WHERE id = ?`, [keep], { entity: 'person', id: keep, action: 'merged', from: String(drop) })
  await commit.add(mergeStatements(ctx.db, keep, drop, results.find((row) => row.member_id !== null)?.member_id ?? null, commit.gate)).run()
  return c.json({ contactId: keep })
})

app.post('/people/:id/erase', async (c) => {
  requireGate(c, 'admin')
  const ctx = await scouting(c)
  const id = idParam(c)
  const { confirmName } = await readBody(c, confirmNameInput)
  const person = await ctx.db.prepare('SELECT name FROM contacts WHERE id = ?').bind(id).first<{ name: string }>()
  if (!person) throw notFound()
  if (confirmName.trim() !== person.name) throw new ApiError(409, 'Type their name exactly as it’s written.', { confirmName: 'Doesn’t match' })
  const commit = await ctx.commit()
  // The one row left says that someone was erased, when, and by whom. Not who.
  commit.first('UPDATE contacts SET updated_at = updated_at WHERE id = ?', [id], { entity: 'person', id: 0, action: 'erased' })
  await commit.add(await erasePerson(ctx.db, id, commit.gate)).run()
  // What people typed can still name them. Nothing can tell which "Sam" that is, so it's for a person to look at.
  return c.json({ mentions: await mentionsOf(ctx.db, person.name) })
})

/** Everything Scouting holds on someone, for when they ask for a copy. */
app.get('/people/:id/copy', async (c) => {
  requireGate(c, 'admin')
  const ctx = await scouting(c)
  const id = idParam(c)
  const copy = await copyOf(ctx.db, id)
  if (!copy) throw notFound()
  const commit = await ctx.commit()
  await commit.first('UPDATE contacts SET updated_at = updated_at WHERE id = ?', [id], { entity: 'person', id, action: 'copied' }).run()
  return c.json(copy)
})

export default app
