import type { QueueItem, QueueKind } from '../../../shared/scouting.ts'
import { bostonToday } from '../dates.ts'
import { approvedTypes, campusEditSql, detailSql, lit, mineListSql, summarySql } from './access.ts'
import { addDays, type Scouting } from './context.ts'
import { approvableSql } from './rows.ts'
import { workSource } from './trov.ts'

// The work queue: everything waiting on someone, worked out from the records each time rather than
// kept as a list of its own, so nothing on it can be out of date.

interface Row {
  id: number
  title: string
  detail: string
  due_on: string | null
  owner_email: string | null
  path: string | null
  version?: number
  source?: string
  url?: string
  /** 0 when the viewer may know the record exists but not what's being done about it. */
  open: number
}

/** `own`: what's waiting on the viewer. Otherwise the whole team's, with only what they may see. */
export async function loadQueue({ db, access, team, me }: Scouting, own: boolean): Promise<QueueItem[]> {
  const today = bostonToday()
  const soon = addDays(today, 14)
  const mine = (column: string) => (own ? `${column} = ${lit(me)}` : '1')
  const person = `JOIN scout_profiles p ON p.id = t.profile_id JOIN contacts c ON c.id = p.contact_id`
  const path = `'directory?list=' || t.kind || 's&person=' || p.contact_id`
  const reviewable = approvableSql(approvedTypes(access))

  // Owners who have left, stepping from one name to the next in the index rather than through every track.
  const gone = `WITH RECURSIVE o(email) AS (SELECT MIN(owner_email) FROM scout_tracks UNION ALL SELECT (SELECT MIN(owner_email) FROM scout_tracks WHERE owner_email > o.email) FROM o WHERE o.email IS NOT NULL)
    SELECT email FROM o WHERE email IS NOT NULL AND lower(email) NOT IN (${[...team.assignable].map(lit).join(', ')})`

  const queries: [QueueKind, string][] = [
    [
      'task',
      `SELECT k.id, k.title, COALESCE(c.name, k.detail) AS detail, k.due_on, k.owner_email, ${path} AS path, k.version, k.source, k.source_url AS url, ${detailSql(access)} AS open
       FROM scout_tasks k JOIN scout_tracks t ON t.id = COALESCE(k.track_id, (SELECT track_id FROM scout_opportunities WHERE id = k.opportunity_id)) ${person}
       WHERE k.done_at IS NULL AND t.archived_at IS NULL AND ${summarySql(access)} AND ${mine('k.owner_email')}`,
    ],
    [
      'task',
      `SELECT k.id, k.title, COALESCE(o.name, r.title) AS detail, k.due_on, k.owner_email, 'directory?list=campus&campus=' || r.id AS path, k.version, k.source, k.source_url AS url, ${campusEditSql(access)} AS open
       FROM scout_tasks k JOIN campus_relationships r ON r.id = k.campus_id LEFT JOIN orgs o ON o.id = r.org_id WHERE k.done_at IS NULL AND r.archived_at IS NULL AND ${mine('k.owner_email')}`,
    ],
    // Independent work, Trov tickets and meeting items. Someone else's title could name anybody, so only leadership reads it.
    [
      'task',
      `SELECT k.id, k.title, k.detail, k.due_on, k.owner_email, NULL AS path, k.version, k.source, k.source_url AS url, (k.owner_email = ${lit(me)} OR ${access.can('see_all') ? 1 : 0}) AS open
       FROM scout_tasks k WHERE k.done_at IS NULL AND k.track_id IS NULL AND k.campus_id IS NULL AND k.opportunity_id IS NULL AND ${mine('k.owner_email')}`,
    ],
    [
      'missing_step',
      `SELECT t.id, c.name AS title, 'No next step' AS detail, NULL AS due_on, t.owner_email, ${path} AS path, ${detailSql(access)} AS open FROM scout_tracks t ${person}
       WHERE t.state = 'active' AND t.archived_at IS NULL AND t.owner_email IS NOT NULL AND ${own ? mineListSql(access) : detailSql(access)}
         AND NOT EXISTS (SELECT 1 FROM scout_tasks k WHERE k.done_at IS NULL AND (k.track_id = t.id OR k.opportunity_id IN (SELECT id FROM scout_opportunities WHERE track_id = t.id)))`,
    ],
    [
      'missing_step',
      `SELECT r.id, COALESCE(o.name, r.title) AS title, 'No next step' AS detail, NULL AS due_on, r.owner_email, 'directory?list=campus&campus=' || r.id AS path, 1 AS open FROM campus_relationships r LEFT JOIN orgs o ON o.id = r.org_id
       WHERE r.state = 'active' AND r.archived_at IS NULL AND r.owner_email IS NOT NULL AND ${own ? mine('r.owner_email') : campusEditSql(access)} AND NOT EXISTS (SELECT 1 FROM scout_tasks k WHERE k.done_at IS NULL AND k.campus_id = r.id)`,
    ],
    // Nobody has these, or whoever did has left the team. The team list shows them to everyone; the Head also gets them in their own.
    [
      'unassigned',
      `SELECT t.id, c.name AS title, 'Needs a scout' AS detail, NULL AS due_on, NULL AS owner_email, ${path} AS path, 1 AS open FROM scout_tracks t ${person}
       WHERE (t.owner_email IS NULL OR t.owner_email IN (${gone})) AND t.state <> 'closed' AND t.archived_at IS NULL AND ${summarySql(access)} AND ${own && !access.can('assign') ? 0 : 1}`,
    ],
    [
      'request',
      `SELECT q.id, q.title, 'Request' AS detail, q.due_on, q.to_email AS owner_email, 'scouts?request=' || q.id AS path, 1 AS open FROM scout_requests q
       WHERE q.status IN ('open', 'in_progress', 'accepted') AND ${own ? `q.to_email = ${lit(me)}` : access.can('assign') ? '1' : `(q.to_email = ${lit(me)} OR q.from_email = ${lit(me)})`}`,
    ],
    [
      'opportunity',
      `SELECT o.id, o.title, CASE WHEN o.status = 'review_requested' THEN 'Waiting on your review' WHEN o.status = 'approved' THEN 'Approved: arrange it' WHEN o.status = 'arranged' THEN 'Arranged: record how it went' ELSE 'Move this along' END AS detail,
         o.due_on, o.owner_email, 'directory?list=opportunities&opportunity=' || o.id AS path, 1 AS open
       FROM scout_opportunities o JOIN scout_tracks t ON t.id = o.track_id
       WHERE t.archived_at IS NULL AND ((${reviewable} AND o.requested_by <> ${lit(me)} AND o.owner_email <> ${lit(me)} AND t.owner_email IS NOT ${lit(me)}) OR (${detailSql(access)} AND ${mine('o.owner_email')} AND (o.status IN ('approved', 'arranged') OR (o.status = 'needs_discussion' AND o.due_on IS NOT NULL))))`,
    ],
    [
      'content',
      `SELECT i.id, r.title, CASE WHEN i.takedown_needed = 1 THEN 'Take this down' WHEN i.status = 'changes_requested' THEN 'Changes requested' WHEN i.kind = 'win_nomination' AND i.win_id IS NULL AND i.status = 'ready' THEN 'Approved: add it to Wins' WHEN i.status IN ('ready', 'scheduled') THEN 'Ready to publish' ELSE 'Needs a review' END AS detail,
         NULL AS due_on, i.owner_email, 'content?item=' || i.id AS path, 1 AS open
       FROM content_items i JOIN content_revisions r ON r.item_id = i.id AND r.revision = i.revision
       WHERE (i.status = 'changes_requested' AND i.owner_email = ${lit(me)})
          OR (${access.reviewer ? 1 : 0} AND i.status IN ('submitted', 'in_review') AND r.created_by <> ${lit(me)})
          OR (${access.publisher ? 1 : 0} AND ((i.status = 'ready' AND (i.kind <> 'win_nomination' OR EXISTS (SELECT 1 FROM wins w WHERE w.id = i.win_id AND w.published = 1 AND w.placeholder = 0))) OR i.takedown_needed = 1))
          OR (${access.reviewer ? 1 : 0} AND i.kind = 'win_nomination' AND i.status = 'ready' AND i.win_id IS NULL)`,
    ],
    // Events in the next two weeks that people you look after were asked to.
    [
      'event',
      `SELECT e.id, e.title, COUNT(DISTINCT a.contact_id) || ' invited or registered' AS detail, e.date AS due_on, NULL AS owner_email, 'directory?list=engagement&event=' || e.id AS path, 1 AS open
       FROM events e CROSS JOIN event_participation a ON a.event_id = e.id JOIN scout_profiles p ON p.contact_id = a.contact_id JOIN scout_tracks t ON t.profile_id = p.id
       WHERE e.date BETWEEN '${today}' AND '${soon}' AND e.placeholder = 0 AND a.response = '' AND t.archived_at IS NULL AND ${own ? mineListSql(access) : detailSql(access)} GROUP BY e.id`,
    ],
    [
      'objective',
      `SELECT b.id, b.title, 'Objective' AS detail, b.due_on, b.owner_email, '?month=' || b.month AS path, 1 AS open FROM scout_objectives b
       WHERE b.done_at IS NULL AND b.archived_at IS NULL AND b.owner_email IS NOT NULL AND ${mine('b.owner_email')}`,
    ],
  ]
  const results = await db.batch<Row>(queries.map(([, sql]) => db.prepare(`${sql} LIMIT 300`)))
  const items: QueueItem[] = results.flatMap((result, index) =>
    result.results.map((row) => {
      const kind = queries[index][0] === 'task' && (row.source === 'trov' || row.source === 'meeting') ? row.source : queries[index][0]
      return {
        key: `${index}:${row.id}`,
        kind,
        title: row.open ? row.title : row.detail && row.path ? row.detail : 'A teammate’s task',
        detail: row.open ? row.detail : 'Assigned relationship',
        // What someone's doing next, and when, is part of the record's private side.
        dueOn: row.open ? row.due_on : null,
        overdue: Boolean(row.open) && row.due_on !== null && row.due_on < today,
        owner: team.maybe(row.owner_email),
        to: row.path === null ? null : `/admin/scouting${row.path.startsWith('?') ? '' : '/'}${row.path}`,
        href: row.open && row.url ? row.url : null,
        task: row.open && row.version ? { id: row.id, version: row.version } : null,
      }
    }),
  )
  if (workSource) {
    for (const work of await workSource.list(own ? [me] : team.roster.map((entry) => entry.email))) {
      items.push({ key: `trov:${work.ref}`, kind: 'trov', title: work.title, detail: `Trov #${work.ref}`, dueOn: work.dueOn, overdue: work.dueOn !== null && work.dueOn < today, owner: team.mate(work.ownerEmail), to: null, href: work.url, task: null })
    }
  }
  // Overdue first, then by day; things with no day come after, reviews and requests ahead of gaps to fill.
  const weight: Partial<Record<QueueKind, number>> = { request: 0, opportunity: 0, content: 0, task: 1, trov: 1, meeting: 1, objective: 2, event: 2, unassigned: 3, missing_step: 4 }
  return items.sort((a, b) => (a.dueOn ?? '\uffff').localeCompare(b.dueOn ?? '\uffff') || (weight[a.kind] ?? 5) - (weight[b.kind] ?? 5) || a.title.localeCompare(b.title)).slice(0, 200)
}
