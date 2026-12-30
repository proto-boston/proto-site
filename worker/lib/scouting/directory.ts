import type { GeneralSettings, PersonRecord, PersonRow, TrackDetail, TrackKind } from '../../../shared/scouting.ts'
import { inList, matchesQuery } from '../people.ts'
import { detailSql, notFound, summarySql, mineListSql } from './access.ts'
import type { Scouting } from './context.ts'
import { fitSummaries } from './fitData.ts'
import { toMeter } from './fit.ts'
import { CONVERSATION_SELECT, engagementSelect, opportunitySelect, toConversations, toEngagement, toHistory, toOpportunity, toTask, type ConversationRow, type EngagementRow, type HistoryDbRow, type OpportunityRow, type TaskRow } from './rows.ts'

// Reading the directory: the builder and prospect lists, and one person's record.

interface ListRow {
  id: number
  contact_id: number
  kind: TrackKind
  name: string
  email: string | null
  member_id: number | null
  headline: string
  project: string
  profile_url: string
  stage: string
  state: 'active' | 'paused' | 'closed'
  archived_at: string | null
  visibility: 'team' | 'restricted'
  owner_email: string | null
  source: string
  detail: number
  attended: number
  open_opportunities: number
  connected: number
  task_id: number | null
  task_title: string | null
  task_due: string | null
  other_id: number | null
  other_kind: TrackKind | null
  other_stage: string | null
  other_state: string | null
  fit_id: number | null
  fit_score: number | null
  fit_low: number | null
  fit_high: number | null
  fit_coverage: number | null
  fit_status: string | null
}

export interface ListQuery {
  kind: TrackKind
  mine: boolean
  q: string
  stage: string
  source: string
  evidence: '' | 'scored' | 'unassessed'
  identity: '' | 'missing_contact' | 'no_member' | 'member'
  sort: 'name' | 'owner' | 'fit' | 'due'
  profile: string
  archived: boolean
}

const PAGE = 50
const BY_NAME = new Intl.Collator('en', { sensitivity: 'base' })

/** What the list filters and sorts by: enough to pick the page's fifty without reading the rest of everyone's record. */
type LightRow = Pick<ListRow, 'id' | 'name' | 'headline' | 'project' | 'email' | 'profile_url' | 'member_id' | 'owner_email' | 'stage' | 'state' | 'source' | 'detail'> & { fit_score: number | null; task_due: string | null }

const TASK = `(SELECT id FROM scout_tasks WHERE track_id = t.id AND done_at IS NULL ORDER BY due_on IS NULL, due_on, id LIMIT 1)`
const FIT = `(SELECT MAX(x.id) FROM fit_assessments x JOIN fit_versions y ON y.id = x.fit_version_id
  WHERE x.track_id = t.id AND y.profile_key = ?1 AND (y.owner_email IS NULL OR y.owner_email = ?2))`

/**
 * Rows the viewer may know about, each with private parts only where they look after the person.
 * Filters on private parts only ever match rows whose private parts the viewer can read, so
 * filtering can't be used to guess at the rest.
 */
export async function listTracks({ db, access, team }: Scouting, query: ListQuery, page: number): Promise<{ items: PersonRow[]; total: number; sources: string[]; nextPage: number | null }> {
  // The fit and the next step cost several more rows a person, so they're only looked up for everyone when the list goes by them.
  const byFit = query.sort === 'fit' || query.evidence !== ''
  const { results } = await db
    .prepare(
      `SELECT t.id, c.name, c.email, c.member_id, p.headline, p.project, p.profile_url, t.stage, t.state, t.owner_email, t.source, ${detailSql(access)} AS detail,
         ${byFit ? `(SELECT score FROM fit_assessments WHERE id = ${FIT})` : 'CASE WHEN ?1 = ?2 THEN NULL END'} AS fit_score, ${query.sort === 'due' ? `(SELECT due_on FROM scout_tasks WHERE id = ${TASK})` : 'NULL'} AS task_due
       FROM scout_tracks t ${query.mine ? '' : 'NOT INDEXED'} JOIN scout_profiles p ON p.id = t.profile_id JOIN contacts c ON c.id = p.contact_id
       WHERE t.kind = ?3 AND ${summarySql(access)} AND ${query.mine ? mineListSql(access) : '1'} AND (t.archived_at IS NOT NULL) = ?4`,
    )
    .bind(query.profile, access.email, query.kind, query.archived ? 1 : 0)
    .all<LightRow>()

  const sources = [...new Set(results.filter((row) => row.detail && row.source).map((row) => row.source))].sort()
  const contactInfo = (row: Pick<ListRow, 'email' | 'profile_url'>) => Boolean(row.email || row.profile_url)
  const owner = (row: LightRow) => team.maybe(row.owner_email)?.name ?? ''
  const rows = results.filter((row) => {
    const searched = [row.name, row.headline, row.project, owner(row), ...(row.detail ? [row.source, row.email, row.profile_url] : [])]
    if (query.q && !matchesQuery(searched, query.q)) return false
    if (query.stage && (query.stage === 'closed' ? row.state !== 'closed' : row.state === 'closed' || row.stage !== query.stage)) return false
    if (!(query.source || query.evidence || query.identity)) return true
    if (!row.detail) return false
    if (query.source && row.source !== query.source) return false
    if (query.evidence && (query.evidence === 'scored') !== (row.fit_score !== null)) return false
    if (query.identity === 'missing_contact') return !contactInfo(row)
    if (query.identity === 'no_member') return row.member_id === null
    if (query.identity === 'member') return row.member_id !== null
    return true
  })
  const last = '\uffff'
  // Sorted here: the database counts every row it sorts as one more read.
  rows.sort((a, b) => BY_NAME.compare(a.name, b.name) || a.id - b.id)
  // Someone unassessed, or whose score this viewer can't open, sorts last and never by a hidden number.
  const fit = (row: LightRow) => (row.detail && row.fit_score !== null ? row.fit_score : -1)
  if (query.sort === 'owner') rows.sort((a, b) => (owner(a) || last).localeCompare(owner(b) || last))
  if (query.sort === 'fit') rows.sort((a, b) => fit(b) - fit(a))
  if (query.sort === 'due') rows.sort((a, b) => ((a.detail && a.task_due) || last).localeCompare((b.detail && b.task_due) || last))

  const wanted = rows.slice(page * PAGE, (page + 1) * PAGE).map((row) => row.id)
  // The ids are our own numbers, from the query above.
  const { results: full } = await db
    .prepare(
      `SELECT t.id, p.contact_id, t.kind, c.name, c.email, c.member_id, p.headline, p.project, p.profile_url, t.stage, t.state, t.archived_at, t.visibility, t.owner_email, t.source,
         ${detailSql(access)} AS detail,
         (SELECT COUNT(*) FROM event_participation a WHERE a.contact_id = p.contact_id AND a.attendance = 'attended') AS attended,
         (SELECT COUNT(*) FROM scout_opportunities o WHERE o.track_id = t.id AND o.status NOT IN ('connected', 'closed')) AS open_opportunities,
         (SELECT COUNT(*) FROM scout_opportunities o WHERE o.track_id = t.id AND o.status = 'connected') AS connected,
         k.id AS task_id, k.title AS task_title, k.due_on AS task_due,
         u.id AS other_id, u.kind AS other_kind, u.stage AS other_stage, u.state AS other_state,
         f.id AS fit_id, f.score AS fit_score, f.low AS fit_low, f.high AS fit_high, f.coverage AS fit_coverage, v.status AS fit_status
       FROM scout_tracks t JOIN scout_profiles p ON p.id = t.profile_id JOIN contacts c ON c.id = p.contact_id
       LEFT JOIN scout_tasks k ON k.id = ${TASK}
       LEFT JOIN scout_tracks u ON u.profile_id = p.id AND u.id <> t.id AND u.archived_at IS NULL AND ${summarySql(access, 'u')}
       LEFT JOIN fit_assessments f ON f.id = ${FIT}
       LEFT JOIN fit_versions v ON v.id = f.fit_version_id
       WHERE t.id IN (${wanted.join(', ') || 'NULL'}) AND ${summarySql(access)}`,
    )
    .bind(query.profile, access.email)
    .all<ListRow>()
  const byId = new Map(full.map((row) => [row.id, row]))

  return {
    total: rows.length,
    sources,
    nextPage: rows.length > (page + 1) * PAGE ? page + 1 : null,
    items: wanted.flatMap((id) => byId.get(id) ?? []).map((row) => ({
      personId: row.contact_id,
      trackId: row.id,
      kind: row.kind,
      name: row.name,
      headline: row.headline,
      project: row.project,
      stage: row.stage,
      state: row.state,
      archived: row.archived_at !== null,
      restricted: row.visibility === 'restricted',
      owner: team.maybe(row.owner_email),
      attended: row.attended,
      details: row.detail
        ? {
            source: row.source,
            fit: row.fit_id === null ? null : toMeter({ id: row.fit_id, score: row.fit_score, low: row.fit_low ?? 0, high: row.fit_high ?? 0, coverage: row.fit_coverage ?? 0 }, row.fit_status === 'active'),
            next: row.task_id === null ? null : { taskId: row.task_id, title: row.task_title ?? '', dueOn: row.task_due },
            openOpportunities: row.open_opportunities,
            connected: row.connected,
            hasContactInfo: contactInfo(row),
            memberLinked: row.member_id !== null,
          }
        : null,
      other: row.other_id === null ? null : { trackId: row.other_id, kind: row.other_kind!, stage: row.other_stage!, state: row.other_state! },
    })),
  }
}

interface TrackRow {
  id: number
  kind: TrackKind
  stage: string
  state: TrackDetail['state']
  close_reason: string
  owner_email: string | null
  visibility: TrackDetail['visibility']
  archived_at: string | null
  source: string
  venture: string
  support_needs: string
  version: number
  detail: number
}

/** One person, with only the tracks and the parts of them this viewer may see. */
export async function loadPerson(ctx: Scouting, contactId: number): Promise<PersonRecord> {
  const { db, access, team, me } = ctx
  if (!access.scout) throw notFound()
  const [people, trackResult] = await db.batch([
    db
      .prepare(
        `SELECT p.id AS profile_id, c.id, c.name, c.email, p.headline, p.project, p.profile_url, p.interests, p.do_not_contact, p.version, c.member_id, m.name AS member_name,
           s.id AS suggested_id, s.name AS suggested_name
         FROM contacts c JOIN scout_profiles p ON p.contact_id = c.id LEFT JOIN members m ON m.id = c.member_id
         LEFT JOIN members s ON c.member_id IS NULL AND s.email = c.email AND NOT EXISTS (SELECT 1 FROM contacts x WHERE x.member_id = s.id) WHERE c.id = ?`,
      )
      .bind(contactId),
    db
      .prepare(`SELECT t.*, ${detailSql(access)} AS detail FROM scout_tracks t JOIN scout_profiles p ON p.id = t.profile_id WHERE p.contact_id = ? AND ${summarySql(access)}`)
      .bind(contactId),
  ])
  const person = people.results[0] as Record<string, never> | undefined
  const tracks = trackResult.results as unknown as TrackRow[]
  if (!person || tracks.length === 0) throw notFound()
  const open = tracks.filter((track) => track.detail).map((track) => track.id)
  const ids = inList(open)
  const all = inList(tracks.map((track) => track.id))
  const results = await db.batch([
    db.prepare(`${engagementSelect(access)} WHERE a.contact_id = ? AND (a.invite_private = 0 OR a.attendance <> '' OR ${open.length ? 1 : 0}) ORDER BY e.date DESC`).bind(contactId),
    db.prepare(`SELECT r.id, COALESCE(o.name, r.title) AS title, x.part FROM campus_people x JOIN campus_relationships r ON r.id = x.relationship_id LEFT JOIN orgs o ON o.id = r.org_id WHERE x.contact_id = ? AND x.ended_on IS NULL AND r.archived_at IS NULL ORDER BY title`).bind(contactId),
    db.prepare(`SELECT id, track_id, new_owner FROM scout_requests WHERE type IN ('handoff', 'exchange') AND status = 'open' AND track_id IN ${all}`).bind(...tracks.map((track) => track.id)),
    db.prepare(`SELECT track_id, email FROM scout_collaborators WHERE track_id IN ${ids} ORDER BY email`).bind(...open),
    db.prepare(`SELECT id, track_id, label, url, added_by FROM scout_artifacts WHERE track_id IN ${ids} AND removed_at IS NULL ORDER BY id`).bind(...open),
    db.prepare(`${CONVERSATION_SELECT} WHERE v.track_id IN ${ids} ORDER BY v.happened_on DESC, v.id DESC`).bind(...open),
    db.prepare(`SELECT * FROM scout_tasks WHERE track_id IN ${ids} ORDER BY done_at IS NOT NULL, due_on IS NULL, due_on, id DESC LIMIT 100`).bind(...open),
    db.prepare(`${opportunitySelect(access)} WHERE o.track_id IN ${ids} ORDER BY o.status IN ('connected', 'closed'), o.id DESC`).bind(...open),
    db.prepare(`SELECT * FROM scout_history WHERE track_id IN ${ids} ORDER BY id DESC LIMIT 60`).bind(...open),
    db.prepare(`SELECT COUNT(*) AS n FROM campus_people x JOIN campus_relationships r ON r.id = x.relationship_id WHERE x.contact_id = ? AND r.kind = 'collaboration'`).bind(contactId),
    db.prepare(`SELECT COUNT(*) AS n FROM content_items WHERE contact_id = ? AND status = 'published'`).bind(contactId),
  ])
  const [events, campus, transfers, collaborators, artifacts, conversations, tasks, opportunities, history, collaborations, published] = results.map((result) => result.results as unknown as Record<string, never>[])
  const fits = await fitSummaries(ctx, open)
  const engagement = (events as unknown as EngagementRow[]).map(toEngagement(access))
  const of = <T>(rows: Record<string, never>[], track: number) => rows.filter((row) => row.track_id === track) as unknown as T[]

  const detail = (track: TrackRow): TrackDetail => {
    const transfer = of<{ id: number; new_owner: string }>(transfers, track.id)[0]
    const deals = of<OpportunityRow>(opportunities, track.id).map(toOpportunity(access, team))
    return {
      id: track.id,
      kind: track.kind,
      stage: track.stage,
      state: track.state,
      closeReason: track.close_reason,
      owner: team.maybe(track.owner_email),
      visibility: track.visibility,
      archived: track.archived_at !== null,
      version: track.version,
      canEdit: Boolean(track.detail),
      canClaim: track.owner_email === null && track.visibility === 'team' && access.can('claim'),
      transfer: transfer ? { requestId: transfer.id, to: team.mate(transfer.new_owner) } : null,
      private: track.detail
        ? {
            source: track.source,
            venture: track.venture,
            supportNeeds: track.support_needs,
            collaborators: of<{ email: string }>(collaborators, track.id).map((row) => team.mate(row.email)),
            artifacts: of<{ id: number; label: string; url: string; added_by: string }>(artifacts, track.id).map((row) => ({ id: row.id, label: row.label, url: row.url, addedBy: team.mate(row.added_by) })),
            conversations: toConversations(of<ConversationRow>(conversations, track.id), team, me),
            tasks: of<TaskRow>(tasks, track.id).map(toTask(team)),
            opportunities: deals,
            fit: fits.get(track.id) ?? [],
            history: of<HistoryDbRow>(history, track.id).map(toHistory(team)),
            engaged:
              track.kind === 'builder'
                ? engagedSigns(access.settings.general, {
                    attendances: engagement.filter((row) => row.status === 'attended').length,
                    collaborations: Number(collaborations[0]?.n ?? 0),
                    connections: deals.filter((row) => row.status === 'connected').length,
                    content: Number(published[0]?.n ?? 0),
                  })
                : null,
          }
        : null,
    }
  }
  const builder = tracks.find((track) => track.kind === 'builder')
  const prospect = tracks.find((track) => track.kind === 'prospect')
  return {
    id: contactId,
    name: person.name,
    personKey: person.member_id ? `m${person.member_id as number}` : `c${contactId}`,
    headline: person.headline,
    project: person.project,
    interests: JSON.parse(person.interests) as string[],
    doNotContact: Boolean(person.do_not_contact),
    version: person.version,
    identity: open.length
      ? {
          email: person.email,
          url: person.profile_url,
          member: person.member_id ? { id: person.member_id, name: person.member_name } : null,
          suggestedMember: person.suggested_id ? { id: person.suggested_id, name: person.suggested_name } : null,
        }
      : null,
    ...(builder && { builder: detail(builder) }),
    ...(prospect && { prospect: detail(prospect) }),
    engagement,
    campus: campus as unknown as PersonRecord['campus'],
    canEdit: open.length > 0,
  }
}

const SIGNS = { attendances: ['came to an event', 'came to %n events'], collaborations: ['part of a collaboration', 'part of %n collaborations'], connections: ['made a connection', 'made %n connections'], content: ['featured in published content', 'featured in %n published pieces'] } as const

/** What counts as engaged is leadership's setting, and only ever a suggestion on the record. */
export function engagedSigns(settings: GeneralSettings, counts: Record<keyof typeof SIGNS, number>): { met: boolean; signs: string[] } {
  const keys = Object.keys(SIGNS) as (keyof typeof SIGNS)[]
  return {
    met: keys.some((key) => settings.engaged[key] > 0 && counts[key] >= settings.engaged[key]),
    signs: keys.filter((key) => counts[key] > 0).map((key) => SIGNS[key][counts[key] === 1 ? 0 : 1].replace('%n', String(counts[key]))),
  }
}
