import type { z } from 'zod'
import type { RetentionView, retentionSetting } from '../../../shared/scouting.ts'
import { bostonToday } from '../dates.ts'
import { Commit } from './commit.ts'
import { keepEventMetrics, keepEventTotals } from './metrics.ts'
import { deleteTrack } from './people.ts'

// Clearing out what Proto no longer needs. Who came to which event goes a year after it, leaving the
// event's numbers. Scouting records are archived instead, and stay there unless an admin sets an end to
// that. How long each lasts is a setting, 0 for no end.

type Settings = z.output<typeof retentionSetting>

const GONE = 'Removed: past how long we keep notes.'

/** The first day still kept, or null when that kind is kept for good. */
function cutoff(months: number): string | null {
  if (!months) return null
  const [year, month, day] = bostonToday().split('-').map(Number)
  // The last day of a shorter month stands in for a day it doesn't have.
  const last = new Date(Date.UTC(year, month - months, 0)).getUTCDate()
  return new Date(Date.UTC(year, month - 1 - months, Math.min(day, last))).toISOString().slice(0, 10)
}

const ARCHIVED = 'FROM scout_tracks t WHERE t.archived_at IS NOT NULL AND t.archived_at < ?'
const NOTES = `FROM scout_conversations WHERE happened_on < ? AND body <> '${GONE}'`
/** By the event's own day, however late anything about it was typed in. */
const EVENTS = 'FROM events e WHERE e.date < ? AND (EXISTS (SELECT 1 FROM event_participation a WHERE a.event_id = e.id) OR EXISTS (SELECT 1 FROM event_import_rows r WHERE r.event_id = e.id))'

export async function overdue(db: D1Database, settings: Settings): Promise<RetentionView['due']> {
  const n = (sql: string, months: number) => db.prepare(`SELECT COUNT(*) AS n ${sql}`).bind(cutoff(months) ?? '')
  const [archived, notes, events] = await db.batch<{ n: number }>([n(ARCHIVED, settings.archivedMonths), n(NOTES, settings.notesMonths), n(EVENTS, settings.checkinMonths)])
  const of = (result: D1Result<{ n: number }>) => result.results[0]?.n ?? 0
  return { archived: of(archived), notes: of(notes), events: of(events) }
}

/** Clear a little of it: few enough for one run on the free plan. Call again for the rest. */
export async function retire(db: D1Database, settings: Settings, by: string): Promise<void> {
  const events = cutoff(settings.checkinMonths)
  if (events) {
    // Oldest first: a later event has to know someone had been before.
    const { results } = await db.prepare(`SELECT e.id ${EVENTS} ORDER BY e.date, e.id LIMIT 3`).bind(events).all<{ id: number }>()
    for (const event of results) await clearEvent(db, event.id, by)
  }
  const archived = cutoff(settings.archivedMonths)
  if (archived) {
    const { results } = await db.prepare(`SELECT t.id, t.profile_id, t.kind, t.version ${ARCHIVED} ORDER BY t.archived_at LIMIT 5`).bind(archived).all<{ id: number; profile_id: number; kind: string; version: number }>()
    for (const track of results) await deleteTrack(db, await Commit.start(db, by), track, 'retention').run()
  }
  const notes = cutoff(settings.notesMonths)
  if (notes) await clearNotes(db, by, notes)
}

/** One event's people, answers and guest list, all at once or not at all. Its numbers stay, with nobody in them. */
async function clearEvent(db: D1Database, eventId: number, by: string): Promise<void> {
  const commit = await Commit.start(db, by)
  const { gate } = commit
  await commit
    .first(`UPDATE events SET updated_at = updated_at WHERE id = ?`, [eventId], { entity: 'retention', id: eventId, action: 'cleared', to: 'event' })
    .add([
      ...keepEventMetrics(db, eventId, gate),
      keepEventTotals(db, 'a.event_id = ?', eventId, gate, true),
      // Whoever came back later still counts as having come back.
      db
        .prepare(
          `UPDATE event_participation SET attended_before = 1 WHERE attendance = 'attended' AND contact_id IN (SELECT contact_id FROM event_participation WHERE event_id = ?1 AND attendance = 'attended' AND contact_id IS NOT NULL)
             AND event_id IN (SELECT id FROM events WHERE date > (SELECT date FROM events WHERE id = ?1)) AND ${gate}`,
        )
        .bind(eventId),
    ])
    .and(`DELETE FROM event_import_rows WHERE event_id = ? AND ${gate}`, [eventId])
    .and(`DELETE FROM event_participation WHERE event_id = ? AND ${gate}`, [eventId])
    // An event with only a guest list and nobody on it is cleared too.
    .and(`INSERT INTO event_attendance_totals (event_id, cleared_at) SELECT ?, datetime('now') WHERE ${gate} ON CONFLICT (event_id) DO UPDATE SET cleared_at = COALESCE(cleared_at, excluded.cleared_at)`, [eventId])
    .run()
}

/** Words only: when it happened and who had it stay. A line of history says how many. */
async function clearNotes(db: D1Database, by: string, before: string): Promise<void> {
  await db.batch([
    db.prepare(`UPDATE scout_conversations SET body = '${GONE}' WHERE id IN (SELECT id ${NOTES} LIMIT 200)`).bind(before),
    db
      .prepare(
        `INSERT INTO scout_history (change_id, entity, entity_id, action, to_value, reason_code, actor_email, occurred_on)
         SELECT 'retention:' || lower(hex(randomblob(16))), 'retention', 0, 'cleared', 'notes', changes(), ?, ? WHERE changes() > 0`,
      )
      .bind(by, bostonToday()),
  ])
}
