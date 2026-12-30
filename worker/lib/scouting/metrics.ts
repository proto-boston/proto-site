import { METRICS, type Metric } from '../../../shared/scouting.ts'
import { kept } from './cache.ts'
import { STATUS_SQL } from './rows.ts'

// What each number counts, written once. Every total in Scouting (cards, scouts, reports) and what
// erasing someone leaves behind reads these, so they can't drift apart.
//
// Each query gives one row per thing that happened: the Boston day, whose number it is, and the
// unit counted once however many rows it has. Each reads only the days it's asked about (events first,
// then who was at them), because the free plan's day has a limit on rows read.

const PERSON = 'LEFT JOIN scout_tracks t ON t.id = x.track_id LEFT JOIN scout_profiles p ON p.id = t.profile_id'

const EVENTS: Record<Metric, string> = {
  builders_discovered: `SELECT x.occurred_on AS day, x.credited_email AS scout, x.entity_id AS unit, x.track_id, p.contact_id
    FROM scout_history x ${PERSON} WHERE x.entity = 'track' AND x.action = 'created' AND x.to_value = 'builder'`,
  // One per person (or campus relationship), scout and day. Private notes don't count, nor does a corrected version.
  conversations: `SELECT x.happened_on AS day, x.created_by AS scout,
      COALESCE('p' || t.profile_id, 'c' || x.campus_id) || '|' || x.happened_on || '|' || lower(x.created_by) AS unit, x.track_id, p.contact_id, x.campus_id
    FROM scout_conversations x ${PERSON} WHERE x.kind <> 'note' AND NOT EXISTS (SELECT 1 FROM scout_conversations n WHERE n.supersedes_id = x.id)`,
  event_invitations: `SELECT invited_on AS day, invited_by AS scout, id AS unit, NULL AS track_id, contact_id FROM event_participation WHERE invited_on IS NOT NULL`,
  connections_made: `SELECT x.connected_on AS day, x.credited_email AS scout, x.id AS unit, x.track_id, p.contact_id
    FROM scout_opportunities x ${PERSON} WHERE x.status = 'connected'`,
  verified_attendance: `SELECT e.date AS day, a.credited_email AS scout, a.id AS unit, NULL AS track_id, a.contact_id
    FROM events e CROSS JOIN event_participation a ON a.event_id = e.id WHERE a.attendance = 'attended' AND a.contact_id IS NOT NULL`,
  returning_participants: `SELECT e.date AS day, a.credited_email AS scout, a.contact_id AS unit, NULL AS track_id, a.contact_id
    FROM events e CROSS JOIN event_participation a ON a.event_id = e.id WHERE a.attendance = 'attended' AND a.contact_id IS NOT NULL
      AND (a.attended_before = 1 OR EXISTS (SELECT 1 FROM event_participation b JOIN events f ON f.id = b.event_id WHERE b.contact_id = a.contact_id AND b.attendance = 'attended' AND f.date < e.date))`,
  campus_connected: `SELECT occurred_on AS day, credited_email AS scout, entity_id AS unit, NULL AS track_id, NULL AS contact_id
    FROM scout_history WHERE entity = 'campus' AND action = 'stage' AND to_value = 'connected'`,
  content_published: `SELECT occurred_on AS day, credited_email AS scout, entity_id AS unit, NULL AS track_id, NULL AS contact_id
    FROM scout_history WHERE entity = 'content' AND action = 'published'`,
}

/** A unit that can only ever be one scout's, so the team's number is the scouts' added up, without counting twice over. */
const ONE_SCOUT = new Set<Metric>(['builders_discovered', 'conversations', 'event_invitations', 'connections_made', 'verified_attendance'])
const SHARED = METRICS.filter((metric) => !ONE_SCOUT.has(metric))

export type Counts = Record<Metric, number>
const zero = (): Counts => Object.fromEntries(METRICS.map((metric) => [metric, 0])) as Counts

export interface Tally {
  team: Counts
  of: (email: string) => Counts
  scouts: Map<string, Counts>
}

/** Every metric between two days, for the team and for each scout. `month` adds back what erasure took out of it. */
export async function tally(db: D1Database, from: string, to: string, month?: string): Promise<Tally> {
  const saved = await kept(db, `tally:${from}:${to}:${month ?? ''}`, () => count(db, from, to, month))
  const scouts = new Map(Object.entries(saved.scouts))
  return { team: saved.team, scouts, of: (email) => scouts.get(email.toLowerCase()) ?? zero() }
}

async function count(db: D1Database, from: string, to: string, month?: string): Promise<{ team: Counts; scouts: Record<string, Counts> }> {
  const results = await db.batch<{ scout: string | null; n: number }>([
    ...METRICS.map((metric) => db.prepare(`SELECT lower(scout) AS scout, COUNT(DISTINCT unit) AS n FROM (${EVENTS[metric]}) WHERE day BETWEEN ? AND ? GROUP BY lower(scout)`).bind(from, to)),
    ...SHARED.map((metric) => db.prepare(`SELECT NULL AS scout, COUNT(DISTINCT unit) AS n FROM (${EVENTS[metric]}) WHERE day BETWEEN ? AND ?`).bind(from, to)),
  ])
  const team = zero()
  const scouts = new Map<string, Counts>()
  const add = (email: string, metric: Metric, n: number) => {
    const counts = scouts.get(email) ?? zero()
    counts[metric] += n
    scouts.set(email, counts)
  }
  METRICS.forEach((metric, index) => {
    for (const row of results[index].results) {
      if (row.scout) add(row.scout, metric, row.n)
      if (ONE_SCOUT.has(metric)) team[metric] += row.n
    }
  })
  SHARED.forEach((metric, index) => {
    team[metric] = results[METRICS.length + index].results[0]?.n ?? 0
  })
  if (month) {
    const { results: erased } = await db.prepare('SELECT metric, lower(scout_email) AS scout, amount FROM scout_metric_adjustments WHERE month = ?').bind(month).all<{ metric: Metric; scout: string; amount: number }>()
    for (const row of erased) {
      team[row.metric] += row.amount
      if (row.scout) add(row.scout, row.metric, row.amount)
    }
  }
  return { team, scouts: Object.fromEntries(scouts) }
}

/**
 * Statements that keep past totals when someone (or one track) is deleted: only the numbers they
 * added, by month and scout, with nothing that points back to them. Run before the delete.
 */
export function keepTotals(db: D1Database, column: 'contact_id' | 'track_id' | 'campus_id', id: number, gate = '1'): D1PreparedStatement[] {
  // Deleting one track leaves the person's events alone.
  const metrics = column === 'campus_id' ? (['conversations'] as const) : column === 'track_id' ? (['builders_discovered', 'conversations', 'connections_made'] as const) : METRICS.filter((metric) => metric !== 'campus_connected' && metric !== 'content_published')
  return metrics.map((metric) =>
    db
      .prepare(
        `INSERT INTO scout_metric_adjustments (month, metric, scout_email, amount)
         SELECT substr(day, 1, 7), '${metric}', COALESCE(lower(scout), ''), COUNT(DISTINCT unit) FROM (${EVENTS[metric]}) WHERE ${column} = ? AND ${gate} GROUP BY 1, 3
         ON CONFLICT (month, metric, scout_email) DO UPDATE SET amount = amount + excluded.amount`,
      )
      .bind(id),
  )
}

/** The rows of an event that `where` picks (on `a`), added to the event's own numbers. Run before they're deleted. */
export function keepEventTotals(db: D1Database, where: string, param: number, gate = '1', cleared = false): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO event_attendance_totals (event_id, invited, registered, attended, no_show, came_back, cleared_at)
       SELECT event_id, SUM(status = 'invited'), SUM(registered), SUM(status = 'attended'), SUM(status = 'no_show'), SUM(status = 'attended' AND back), ${cleared ? "datetime('now')" : 'NULL'}
       FROM (SELECT a.event_id, a.registered_on IS NOT NULL AS registered, ${STATUS_SQL} AS status, a.contact_id IS NOT NULL AND (a.attended_before = 1 OR EXISTS
               (SELECT 1 FROM event_participation b JOIN events f ON f.id = b.event_id WHERE b.contact_id = a.contact_id AND b.attendance = 'attended' AND f.date < e.date)) AS back
             FROM event_participation a JOIN events e ON e.id = a.event_id LEFT JOIN event_checkins k ON k.event_id = a.event_id WHERE ${where} AND ${gate}) GROUP BY event_id
       ON CONFLICT (event_id) DO UPDATE SET invited = invited + excluded.invited, registered = registered + excluded.registered, attended = attended + excluded.attended,
         no_show = no_show + excluded.no_show, came_back = came_back + excluded.came_back, cleared_at = COALESCE(cleared_at, excluded.cleared_at)`,
    )
    .bind(param)
}

/** Everything one event added to the months' totals, for when its records are cleared. */
export function keepEventMetrics(db: D1Database, eventId: number, gate: string): D1PreparedStatement[] {
  const add = (metric: Metric, rows: string) =>
    db
      .prepare(
        `INSERT INTO scout_metric_adjustments (month, metric, scout_email, amount) SELECT substr(day, 1, 7), '${metric}', COALESCE(lower(scout), ''), COUNT(*) FROM (${rows}) WHERE ${gate} GROUP BY 1, 3
         ON CONFLICT (month, metric, scout_email) DO UPDATE SET amount = amount + excluded.amount`,
      )
      .bind(eventId)
  return [
    add('event_invitations', `${EVENTS.event_invitations} AND event_id = ?`),
    add('verified_attendance', `${EVENTS.verified_attendance} AND e.id = ?`),
    // Once a month each. If they came again that month, that later one still counts them.
    add('returning_participants', `${EVENTS.returning_participants} AND e.id = ? AND NOT EXISTS (SELECT 1 FROM event_participation o JOIN events g ON g.id = o.event_id
      WHERE o.contact_id = a.contact_id AND o.attendance = 'attended' AND o.id <> a.id AND substr(g.date, 1, 7) = substr(e.date, 1, 7))`),
  ]
}
