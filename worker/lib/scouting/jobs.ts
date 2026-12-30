import { loadSettings, scoutingOn } from './access.ts'
import { bostonClock, continueRun, duePeriod, type Schedule } from './reports.ts'
import { retire } from './retention.ts'
import { loadTeam } from './team.ts'

// Scouting's own jobs: reports that are due, reminders, and clearing out what's past its time. The
// site's one trigger fires every hour, and worker/index.ts hands this every hour but the one the daily
// imports have. A run on the free plan gets 10 ms of CPU, so each does a little and leaves the rest
// for the next; every part can be run again, late or twice.

export function runScoutingJobs(env: Env, ctx: Pick<ExecutionContext, 'waitUntil'>): void {
  if (scoutingOn(env)) ctx.waitUntil(hourly(env))
}

export async function hourly(env: Env, now = new Date()): Promise<void> {
  // One failing part mustn't stop the others.
  for (const job of [reports, reminders, tidy]) {
    await job(env, now).catch((error: unknown) => console.error(`[scouting] ${job.name} failed:`, error instanceof Error ? error.message : 'unknown'))
  }
}

async function reports(env: Env, now: Date): Promise<void> {
  const db = env.DB
  const stamp = now.toISOString().slice(0, 19).replace('T', ' ')
  const { results: schedules } = await db.prepare('SELECT * FROM report_schedules').all<Schedule>()
  for (const schedule of schedules) {
    const period = duePeriod(schedule, now)
    // One run per schedule and period, whatever else happens: the table's own rule.
    if (period) await db.prepare('INSERT OR IGNORE INTO report_runs (schedule_id, period_start, period_end, created_at) VALUES (?, ?, ?, ?)').bind(schedule.id, period.from, period.to, stamp).run()
  }
  // One that's only trying an address again, or waiting to, doesn't hold up one that hasn't gone out.
  const open = await db.prepare(`SELECT r.id FROM report_runs r WHERE r.status IN ('building', 'sending') AND (r.lease_until IS NULL OR r.lease_until < ?1)
      AND (r.status = 'building' OR NOT EXISTS (SELECT 1 FROM report_deliveries d WHERE d.run_id = r.id AND d.status = 'pending')
        OR EXISTS (SELECT 1 FROM report_deliveries d WHERE d.run_id = r.id AND d.status = 'pending' AND (d.next_attempt_at IS NULL OR d.next_attempt_at <= ?1)))
      ORDER BY r.status = 'sending' AND NOT EXISTS (SELECT 1 FROM report_deliveries d WHERE d.run_id = r.id AND d.status = 'pending' AND d.attempts = 0), r.id LIMIT 1`).bind(stamp).first<{ id: number }>()
  if (open) await continueRun(env, await loadTeam(env), open.id, now)
}

/** The hours it looks: a few a day is plenty for something due on a day, and each look reads every open task. */
const REMIND_AT = [8, 12, 16, 20]

/** Once per due date: moving the date is a new reminder, and the next look isn't. */
async function reminders(env: Env, now: Date): Promise<void> {
  const { day, hour } = bostonClock(now)
  if (!REMIND_AT.includes(hour)) return
  const insert = 'INSERT OR IGNORE INTO notifications (recipient_email, type, entity, entity_id, dedupe_key)'
  await env.DB.batch([
    env.DB.prepare(`${insert} SELECT owner_email, 'task_due', 'task', id, 'task_due:' || id || ':' || due_on FROM scout_tasks k WHERE done_at IS NULL AND due_on <= ?
      AND NOT EXISTS (SELECT 1 FROM scout_tracks t WHERE t.id = COALESCE(k.track_id, (SELECT track_id FROM scout_opportunities WHERE id = k.opportunity_id)) AND t.archived_at IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM campus_relationships r WHERE r.id = k.campus_id AND r.archived_at IS NOT NULL)`).bind(day),
    env.DB.prepare(`${insert} SELECT owner_email, 'opportunity_due', 'opportunity', id, 'opportunity_due:' || id || ':' || due_on FROM scout_opportunities o WHERE status NOT IN ('connected', 'closed') AND due_on <= ?
      AND EXISTS (SELECT 1 FROM scout_tracks t WHERE t.id = o.track_id AND t.archived_at IS NULL)`).bind(day),
    env.DB.prepare(`${insert} SELECT to_email, 'request_due', 'request', id, 'request_due:' || id || ':' || due_on FROM scout_requests WHERE status IN ('open', 'in_progress', 'accepted') AND due_on <= ?`).bind(day),
  ])
}

/** Overnight in Boston, a little each hour. */
async function tidy(env: Env, now: Date): Promise<void> {
  if (bostonClock(now).hour > 3) return
  await env.DB.prepare(`DELETE FROM notifications WHERE read_at < datetime('now', '-90 days')`).run()
  const { retention } = await loadSettings(env.DB)
  if (retention.automatic) await retire(env.DB, retention, 'retention')
}
