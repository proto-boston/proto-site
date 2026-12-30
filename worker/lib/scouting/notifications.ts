import type { NotificationView } from '../../../shared/scouting.ts'
import { inList } from '../people.ts'
import { approvedTypes, detailSql, lit, summarySql, type Access } from './access.ts'
import type { Scouting } from './context.ts'
import { approvableSql } from './rows.ts'

// Notifications hold what happened and to which record, never any words about it. The text is put
// together when it's read, from what the reader may see right then: lose access to a record and
// its notifications, and their place in the count, go with it.

interface Row {
  id: number
  type: string
  entity: string
  entity_id: number
  created_at: string
  read_at: string | null
}
interface Target {
  id: number
  label: string
  path: string
}

/** How to look each kind of record up, with the reader's access in the query itself. */
function lookups(access: Access, ids: string): Record<string, string> {
  const people = `JOIN scout_profiles p ON p.id = t.profile_id JOIN contacts c ON c.id = p.contact_id`
  const personPath = `'directory?list=' || t.kind || 's&person=' || p.contact_id`
  const own = `= ${lit(access.email)}`
  const scout = access.scout ? '1' : '0'
  return {
    track: `SELECT t.id, c.name AS label, ${personPath} AS path FROM scout_tracks t ${people} WHERE t.id IN ${ids} AND ${summarySql(access)}`,
    person: `SELECT c.id, c.name AS label, 'directory?person=' || c.id AS path FROM contacts c WHERE c.id IN ${ids} AND ${access.can('see_all') ? '1' : '0'}`,
    campus: `SELECT r.id, COALESCE(o.name, r.title) AS label, 'directory?list=campus&campus=' || r.id AS path FROM campus_relationships r LEFT JOIN orgs o ON o.id = r.org_id WHERE r.id IN ${ids} AND ${scout}`,
    request: `SELECT id, title AS label, 'scouts?request=' || id AS path FROM scout_requests WHERE id IN ${ids} AND ${scout} AND (from_email ${own} OR to_email ${own} OR ${access.can('assign') ? '1' : '0'})`,
    objective: `SELECT id, title AS label, '?month=' || month AS path FROM scout_objectives WHERE id IN ${ids} AND archived_at IS NULL AND ${scout}`,
    opportunity: `SELECT o.id, o.title AS label, 'directory?list=opportunities&opportunity=' || o.id AS path FROM scout_opportunities o JOIN scout_tracks t ON t.id = o.track_id WHERE o.id IN ${ids} AND (${detailSql(access)} OR ${approvableSql(approvedTypes(access))})`,
    task: `SELECT k.id, k.title AS label, '' AS path FROM scout_tasks k WHERE k.id IN ${ids} AND k.owner_email ${own}`,
    content: `SELECT i.id, r.title AS label, 'content?item=' || i.id AS path FROM content_items i JOIN content_revisions r ON r.item_id = i.id AND r.revision = i.revision WHERE i.id IN ${ids} AND (i.owner_email ${own} OR ${access.reviewer || access.publisher ? '1' : '0'})`,
    post: `SELECT id, title AS label, '' AS path FROM scout_posts WHERE id IN ${ids} AND archived_at IS NULL`,
    report: `SELECT r.id, s.kind AS label, '?view=team' AS path FROM report_runs r JOIN report_schedules s ON s.id = r.schedule_id WHERE r.id IN ${ids} AND ${access.can('manage_reports') ? '1' : '0'}`,
  }
}

const WORDS: Record<string, [kind: string, text: string]> = {
  assigned: ['Assigned', 'This is now yours.'],
  moved: ['Reassigned', 'This moved to another scout.'],
  shared: ['Shared', 'Someone shared this with you.'],
  confirm_person: ['Needs you', 'A scout wants to track this person. Check whether they should.'],
  request_new: ['Request', 'Someone asked you for this.'],
  request_update: ['Request', 'This request moved on.'],
  request_message: ['Request', 'There’s a new reply.'],
  opportunity_review: ['Review', 'This opportunity is waiting on your review.'],
  opportunity_decided: ['Opportunity', 'Your review came back.'],
  opportunity_update: ['Opportunity', 'This opportunity changed.'],
  content_review: ['Content review', 'This is ready to be reviewed.'],
  content_decided: ['Content', 'Your submission was reviewed.'],
  content_ready: ['Content', 'This is approved and ready to go out.'],
  content_takedown: ['Content', 'Consent was withdrawn. This needs taking down.'],
  task_due: ['Follow-up', 'This is due.'],
  opportunity_due: ['Follow-up', 'This opportunity is due.'],
  request_due: ['Request', 'This request is due.'],
  announcement: ['Announcement', 'New from scouting leadership.'],
  target_set: ['Targets', 'Your targets for the month were set.'],
  target_proposed: ['Targets', 'A scout proposed their own targets.'],
  report_failed: ['Report', 'A report couldn’t be delivered to everyone.'],
}

export async function loadNotifications({ db, access, me }: Scouting, limit = 80): Promise<NotificationView[]> {
  const { results: rows } = await db.prepare('SELECT * FROM notifications WHERE recipient_email = ? ORDER BY read_at IS NOT NULL, id DESC LIMIT ?').bind(me, limit).all<Row>()
  const byEntity = new Map<string, number[]>()
  for (const row of rows) if (row.entity !== 'target') byEntity.set(row.entity, [...new Set([...(byEntity.get(row.entity) ?? []), row.entity_id])])
  const kinds = [...byEntity].filter(([entity, ids]) => lookups(access, inList(ids))[entity])
  const found = new Map<string, Target>()
  if (kinds.length) {
    const results = await db.batch<Target>(kinds.map(([entity, ids]) => db.prepare(lookups(access, inList(ids))[entity]).bind(...ids)))
    results.forEach((result, index) => result.results.forEach((target) => found.set(`${kinds[index][0]}:${target.id}`, target)))
  }
  const out: NotificationView[] = []
  for (const row of rows) {
    const target = row.entity === 'target' ? (access.scout ? { label: 'Monthly targets', path: '' } : undefined) : found.get(`${row.entity}:${row.entity_id}`)
    const words = WORDS[row.type]
    if (!target || !words) continue
    const label = row.entity === 'report' ? `${target.label === 'weekly' ? 'Weekly digest' : 'Monthly report'}` : target.label
    out.push({
      id: row.id,
      kind: words[0],
      title: label,
      text: words[1],
      to: `/admin/scouting${target.path === '' || target.path.startsWith('?') ? target.path : `/${target.path}`}`,
      read: row.read_at !== null,
      at: row.created_at,
    })
  }
  return out
}

export const unreadCount = async (ctx: Scouting) => (await loadNotifications(ctx)).filter((item) => !item.read).length

export async function markRead({ db, me }: Scouting, ids: number[] | null): Promise<void> {
  await db
    .prepare(`UPDATE notifications SET read_at = datetime('now') WHERE recipient_email = ? AND read_at IS NULL ${ids ? `AND id IN ${inList(ids)}` : ''}`)
    .bind(me, ...(ids ?? []))
    .run()
}
