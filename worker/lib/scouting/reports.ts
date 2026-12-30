import { CHANNEL_LABELS, METRIC_LABELS, METRICS, EMAIL_DAY, REPORT_ADDRESS, SMALL_GROUP, type Edition, type Metric, type ReportKind, type ReportScheduleView } from '../../../shared/scouting.ts'
import { escapeHtml, renderEmail } from '../emailTemplate.ts'
import { sendPersonalEmail } from '../resend.ts'
import { heldRolesByEmail } from '../roles.ts'
import { effectiveAccess, parseAreas, type AdminLevel } from '../../../shared/access.ts'
import { loadSettings } from './access.ts'
import { addDays, monthRange, type Scouting } from './context.ts'
import { tally, type Counts } from './metrics.ts'
import type { Team } from './team.ts'

// The weekly digest and the monthly report: totals frozen when they're built, then sent once to
// each person on the list. Neither edition names anyone scouted, or says anything about them.
//
// Scouts' edition: exact totals, plus the reader's own numbers. Board edition: totals with small
// groups left vague, because "1 prospect connected" can be enough to work out who.

const ORIGIN = 'https://proto.boston'
export const smallNumber = (value: number) => (value > 0 && value < SMALL_GROUP ? `Fewer than ${SMALL_GROUP}` : String(value))

// ---- When ---------------------------------------------------------------------------------------

/** The day, hour and weekday it is in Boston. */
export function bostonClock(at: Date): { day: string; hour: number; weekday: number } {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(at).map((part) => [part.type, part.value]))
  const day = `${parts.year}-${parts.month}-${parts.day}`
  return { day, hour: Number(parts.hour), weekday: new Date(`${day}T12:00:00Z`).getUTCDay() }
}

export interface Schedule {
  id: number
  kind: ReportKind
  enabled: number
  weekday: number | null
  month_day: number | null
  local_hour: number
  next_note: string
  version: number
  updated_at: string
}

/**
 * The period a schedule owes a report for right now, or null. Asked every hour, so it doesn't
 * matter if an hour is missed or the clocks change. It never reaches back past a day, or to before
 * the schedule was last changed: turning it on midweek doesn't send Monday's.
 */
export function duePeriod(schedule: Pick<Schedule, 'kind' | 'enabled' | 'weekday' | 'month_day' | 'local_hour' | 'updated_at'>, now: Date): { from: string; to: string } | null {
  if (!schedule.enabled) return null
  const clock = bostonClock(now)
  const changed = bostonClock(new Date(`${schedule.updated_at.replace(' ', 'T')}Z`))
  for (const back of [0, 1]) {
    const day = addDays(clock.day, -back)
    if (back === 0 && clock.hour < schedule.local_hour) continue
    const right = schedule.kind === 'weekly' ? new Date(`${day}T12:00:00Z`).getUTCDay() === schedule.weekday : Number(day.slice(8)) === schedule.month_day
    if (!right) continue
    if (day < changed.day || (day === changed.day && schedule.local_hour < changed.hour)) return null
    if (schedule.kind === 'weekly') return { from: addDays(day, -7), to: addDays(day, -1) }
    return monthRange(addDays(`${day.slice(0, 7)}-01`, -1).slice(0, 7))
  }
  return null
}

// ---- What it says ----------------------------------------------------------------------------------

export interface ReportData {
  kind: ReportKind
  from: string
  to: string
  team: Counts
  before: Counts
  targets: Partial<Record<Metric, number>>
  now: { builders: number; prospects: number; campus: number; opportunities: number; awaitingReview: number; inReview: number }
  published: Record<string, number>
  /** How many, and never what they say: an email leaves the portal, and words in it could name someone. */
  announcements: number
  /** Each scout's own numbers, by email. Never in the board's edition. */
  scouts: Record<string, Counts>
}

export async function buildReport(db: D1Database, kind: ReportKind, from: string, to: string): Promise<ReportData> {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1
  const month = kind === 'monthly' ? from.slice(0, 7) : undefined
  const earlier = month ? monthRange(addDays(from, -1).slice(0, 7)) : { from: addDays(from, -days), to: addDays(from, -1) }
  // Restricted prospects are left out of what's going on now: next to the list a scout can see, an exact
  // total would say how many are hidden.
  const [current, before, rest] = await Promise.all([
    tally(db, from, to, month),
    tally(db, earlier.from, earlier.to, month && earlier.from.slice(0, 7)),
    db.batch([
      db.prepare(
        `SELECT (SELECT COUNT(*) FROM scout_tracks WHERE kind = 'builder' AND state <> 'closed' AND archived_at IS NULL) AS builders,
           (SELECT COUNT(*) FROM scout_tracks WHERE kind = 'prospect' AND visibility = 'team' AND state <> 'closed' AND archived_at IS NULL) AS prospects,
           (SELECT COUNT(*) FROM campus_relationships WHERE state <> 'closed' AND archived_at IS NULL) AS campus,
           (SELECT COUNT(*) FROM scout_opportunities o JOIN scout_tracks t ON t.id = o.track_id WHERE t.visibility = 'team' AND t.archived_at IS NULL AND o.status NOT IN ('connected', 'closed')) AS opportunities,
           (SELECT COUNT(*) FROM scout_opportunities o JOIN scout_tracks t ON t.id = o.track_id WHERE t.visibility = 'team' AND t.archived_at IS NULL AND o.status = 'review_requested') AS awaitingReview,
           (SELECT COUNT(*) FROM content_items WHERE status IN ('submitted', 'in_review')) AS inReview`,
      ),
      db.prepare(`SELECT metric, target FROM scout_targets WHERE month = ? AND scout_email = '' AND target IS NOT NULL`).bind(month ?? ''),
      db.prepare(`SELECT channel, COUNT(*) AS n FROM content_items WHERE published_at IS NOT NULL AND date(published_at) BETWEEN ? AND ? GROUP BY channel`).bind(from, to),
      db.prepare(`SELECT COUNT(*) AS n FROM scout_posts WHERE kind = 'announcement' AND archived_at IS NULL AND date(created_at) BETWEEN ? AND ?`).bind(from, to),
    ]),
  ])
  return {
    kind,
    from,
    to,
    team: current.team,
    before: before.team,
    now: rest[0].results[0] as ReportData['now'],
    targets: Object.fromEntries((rest[1].results as { metric: Metric; target: number }[]).map((row) => [row.metric, row.target])),
    published: Object.fromEntries((rest[2].results as { channel: string; n: number }[]).map((row) => [row.channel, row.n])),
    announcements: (rest[3].results[0] as { n: number }).n,
    scouts: Object.fromEntries(current.scouts),
  }
}

const dayText = (day: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric' }).format(new Date(`${day}T12:00:00Z`))
export const reportTitle = (data: Pick<ReportData, 'kind' | 'from' | 'to'>) =>
  data.kind === 'weekly'
    ? `Scouting digest: ${dayText(data.from)} to ${dayText(data.to)}`
    : `Scouting report: ${new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(`${data.from}T12:00:00Z`))}`

/** The report in words, for one edition. `reader` adds a scout's own numbers to theirs. */
export function reportText(data: ReportData, edition: Edition, note: string, reader?: string): string {
  const show = edition === 'board' ? smallNumber : String
  const line = (metric: Metric) => {
    const target = data.targets[metric]
    // A change worked out from two vague numbers would give them away again.
    const change = edition === 'scouts' && data.team[metric] !== data.before[metric] ? ` (${data.before[metric]} before)` : ''
    return `- ${METRIC_LABELS[metric]}: ${show(data.team[metric])}${target ? ` of ${target}` : ''}${change}`
  }
  const own = reader && edition === 'scouts' ? data.scouts[reader.toLowerCase()] : undefined
  const published = Object.entries(data.published)
  return [
    reportTitle(data),
    ...(note ? [`From scouting leadership: ${note}`] : []),
    `Community\n${(['builders_discovered', 'conversations', 'event_invitations', 'verified_attendance', 'returning_participants'] as Metric[]).map(line).join('\n')}`,
    `Support\n${line('connections_made')}\n- Open opportunities: ${show(data.now.opportunities)}\n- Waiting on a review: ${show(data.now.awaitingReview)}`,
    `Campus and content\n${line('campus_connected')}\n- Campus relationships: ${show(data.now.campus)}\n${line('content_published')}${published.length ? ` on ${published.map(([channel]) => CHANNEL_LABELS[channel as keyof typeof CHANNEL_LABELS] ?? channel).join(', ')}` : ''}`,
    `Right now: ${show(data.now.builders)} builders and ${show(data.now.prospects)} prospects in progress.`,
    ...(own ? [`Your numbers\n${METRICS.filter((metric) => own[metric] > 0).map((metric) => `- ${METRIC_LABELS[metric]}: ${own[metric]}`).join('\n') || '- Nothing recorded in this period'}`] : []),
    ...(data.announcements ? [`Announcements: ${data.announcements} new. They’re on the Scouting dashboard.`] : []),
    `Names, notes and records stay in the portal: ${ORIGIN}/admin/scouting`,
  ].join('\n\n')
}

/** The text as simple HTML, for the preview in the portal. */
export const reportHtml = (text: string) => text.split('\n\n').map((part) => `<p>${escapeHtml(part).replaceAll('\n', '<br>')}</p>`).join('')

// ---- Who it goes to -----------------------------------------------------------------------------------

/** The most someone may be sent, by their access today: a scout everything, the board its own edition, nobody else anything. */
export async function editionsAllowed(db: D1Database, team: Team): Promise<Map<string, Edition>> {
  const [held, { results }] = await Promise.all([heldRolesByEmail(db), db.prepare('SELECT lower(email) AS email, level, areas FROM admins').all<{ email: string; level: AdminLevel; areas: string }>()])
  const allowed = new Map<string, Edition>()
  for (const row of results) {
    if (team.assignable.has(row.email)) allowed.set(row.email, 'scouts')
    else if (effectiveAccess({ level: row.level, areas: parseAreas(row.areas) }, held.get(row.email)?.held ?? []).level === 'board') allowed.set(row.email, 'board')
  }
  for (const email of team.assignable) allowed.set(email, 'scouts')
  // Proto's own mailbox, which many people read: totals only, even if it's also someone's sign-in.
  allowed.set(REPORT_ADDRESS, 'board')
  return allowed
}

export async function loadSchedules({ db, access, team }: Scouting): Promise<ReportScheduleView[]> {
  const manage = access.can('manage_reports')
  const [schedules, recipients, runs] = await db.batch([
    db.prepare('SELECT * FROM report_schedules ORDER BY kind DESC'),
    db.prepare('SELECT schedule_id, email, edition FROM report_recipients ORDER BY email'),
    db.prepare(
      `SELECT r.id, r.schedule_id, r.period_start, r.period_end, r.revision, r.status, r.finished_at,
         SUM(d.status = 'accepted') AS delivered, SUM(d.status = 'failed') AS failed, SUM(d.status = 'pending') AS pending, SUM(d.status = 'logged') AS logged
       FROM report_runs r LEFT JOIN report_deliveries d ON d.run_id = r.id WHERE r.data IS NOT NULL GROUP BY r.id ORDER BY r.id DESC LIMIT 24`,
    ),
  ])
  const list = recipients.results as { schedule_id: number; email: string; edition: Edition }[]
  type RunRow = { id: number; schedule_id: number; period_start: string; period_end: string; revision: number; status: string; finished_at: string | null; delivered: number | null; failed: number | null; pending: number | null; logged: number | null }
  return (schedules.results as unknown as Schedule[]).map((row) => ({
    kind: row.kind,
    enabled: row.enabled === 1,
    weekday: row.weekday,
    monthDay: row.month_day,
    localHour: row.local_hour,
    // Who's on the list is for whoever runs it.
    recipients: manage ? list.filter((entry) => entry.schedule_id === row.id).map((entry) => ({ email: entry.email, name: team.mate(entry.email).name, edition: entry.edition })) : [],
    recipientCount: list.filter((entry) => entry.schedule_id === row.id).length,
    nextNote: manage ? row.next_note : '',
    version: row.version,
    runs: (runs.results as unknown as RunRow[])
      .filter((run) => run.schedule_id === row.id)
      .slice(0, 12)
      .map((run) => ({ id: run.id, from: run.period_start, to: run.period_end, revision: run.revision, status: run.status, finishedAt: run.finished_at, delivered: run.delivered ?? 0, failed: run.failed ?? 0, pending: run.pending ?? 0, logged: run.logged ?? 0 })),
  }))
}

/** The site's own email, with a footer that says why this one came. */
function scoutingEmail(input: Parameters<typeof renderEmail>[0]) {
  const email = renderEmail(input)
  const why = (text: string) => text.replaceAll('you were added as an admin of the Proto portal', 'you are on the list for Proto scouting reports')
  return { ...email, html: why(email.html), text: why(email.text) }
}

// ---- Sending ----------------------------------------------------------------------------------------------

/** How long to wait before trying a failed email again. After the last, it's marked failed and the Head is told. */
const RETRY_HOURS = [1, 4, 12]
/** Emails one hourly run sends. The rest go in the next: writing each one takes some of the run's 10 ms. */
const PER_RUN = 10
/** A run still owing emails after this long gives up on them: last week's digest isn't news. */
const GIVE_UP_DAYS = 5
/** Kept free for the rest of Proto (invites, asks, the inbox), whatever the reports' own limit says. */
const LEAVE = 15

/** How many more report emails may go today (UTC, as the provider counts), with the site's list emails taken off too. */
export async function emailsLeft(db: D1Database, daily: number, now = new Date()): Promise<number> {
  const today = now.toISOString().slice(0, 10)
  const row = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM report_deliveries WHERE status = 'accepted' AND updated_at >= ?1) + (SELECT COUNT(*) FROM scout_history WHERE entity = 'report' AND entity_id = 0 AND action = 'tested' AND recorded_at >= ?1) AS ours,
         (SELECT COALESCE(SUM(sent_count), 0) FROM email_campaigns WHERE created_at >= ?1) AS others`,
    )
    .bind(today)
    .first<{ ours: number; others: number }>()
  const { ours, others } = row!
  return Math.max(0, Math.min(daily - ours, EMAIL_DAY - LEAVE - others - ours))
}

/** One report to one person, exactly as the schedule sends it. */
async function sendOne(env: Env, team: Team, email: string, data: ReportData, edition: Edition, note: string, key: string, test = false): Promise<'sent' | 'logged' | 'failed' | 'quota'> {
  const subject = `${test ? '[Test] ' : ''}${reportTitle(data)}`
  const mail = scoutingEmail({ subject, body: reportText(data, edition, note, email), recipient: { email, name: team.mate(email).name }, reason: { kind: 'admin' }, origin: ORIGIN })
  let quota = false
  const sent = await sendPersonalEmail(env, { to: [email], cc: [], replyTo: String(env.EMAIL_REPLY_TO || env.EMAIL_FROM), subject: mail.subject, html: mail.html, text: mail.text, attachments: [] }, key, (status, detail) => {
    quota ||= status === 429 && detail.includes('quota_exceeded')
  })
  return sent === 'failed' && quota ? 'quota' : sent
}

/** Pausing a schedule ends whatever it was sending. Turning it back on starts with the next one due, never the rest of this one. */
export const stopSending = (db: D1Database, scheduleId: number, gate: string): D1PreparedStatement[] => [
  db.prepare(`UPDATE report_deliveries SET status = 'skipped', error_code = 'stopped', next_attempt_at = NULL, updated_at = datetime('now') WHERE status = 'pending' AND run_id IN (SELECT id FROM report_runs WHERE schedule_id = ?) AND ${gate}`).bind(scheduleId),
  db.prepare(`UPDATE report_runs SET status = 'stopped', finished_at = datetime('now') WHERE schedule_id = ? AND status IN ('building', 'sending') AND ${gate}`).bind(scheduleId),
]

/** Send someone the report as it would look now, to them alone. `key` is new for each test. */
export const sendTest = (env: Env, team: Team, email: string, data: ReportData, edition: Edition, note: string, key: string) => sendOne(env, team, email, data, edition, note, `scouting-test-${key}`, true)

/** Build a run if it hasn't been, then send whatever's still owed. Safe to call again at any point. */
export async function continueRun(env: Env, team: Team, runId: number, now = new Date()): Promise<void> {
  const db = env.DB
  const at = (hours: number) => new Date(now.getTime() + hours * 3_600_000).toISOString().slice(0, 19).replace('T', ' ')
  const stamp = at(0)
  const lease = at(1 / 6)
  const run = await db
    .prepare(`UPDATE report_runs SET lease_until = ? WHERE id = ? AND status IN ('building', 'sending') AND (lease_until IS NULL OR lease_until < ?) RETURNING *`)
    .bind(lease, runId, stamp)
    .first<{ id: number; schedule_id: number; period_start: string; period_end: string; status: string; data: string | null; leadership_note: string }>()
  if (!run) return
  try {
    const schedule = (await db.prepare('SELECT * FROM report_schedules WHERE id = ?').bind(run.schedule_id).first<Schedule>())!
    let note = run.leadership_note
    let data: ReportData
    if (run.data) data = JSON.parse(run.data) as ReportData
    else {
      data = await buildReport(db, schedule.kind, run.period_start, run.period_end)
      note = note || schedule.next_note
      await db.batch([
        db.prepare(`UPDATE report_runs SET data = ?, leadership_note = ?, status = 'sending' WHERE id = ? AND status IN ('building', 'sending')`).bind(JSON.stringify(data), note, run.id),
        db.prepare(`INSERT OR IGNORE INTO report_deliveries (run_id, email, edition) SELECT ?, email, edition FROM report_recipients WHERE schedule_id = ? AND EXISTS (SELECT 1 FROM report_schedules WHERE id = schedule_id AND enabled = 1)`).bind(run.id, run.schedule_id),
        // Said once. It isn't a change to the schedule itself, so its version and date stay.
        db.prepare(`UPDATE report_schedules SET next_note = '' WHERE id = ? AND next_note = ?`).bind(run.schedule_id, note),
      ])
    }
    await db
      .prepare(`UPDATE report_deliveries SET status = 'failed', error_code = 'too_late' WHERE run_id = ? AND status = 'pending' AND EXISTS (SELECT 1 FROM report_runs WHERE id = run_id AND created_at < ?)`)
      .bind(run.id, at(-GIVE_UP_DAYS * 24))
      .run()
    const { reports } = await loadSettings(db)
    const most = Math.min(PER_RUN, await emailsLeft(db, reports.dailyEmails, now))
    const allowed = await editionsAllowed(db, team)
    const { results: owed } = await db
      .prepare(`SELECT * FROM report_deliveries WHERE run_id = ? AND status = 'pending' AND (next_attempt_at IS NULL OR next_attempt_at <= ?) ORDER BY id LIMIT ?`)
      .bind(run.id, stamp, most)
      .all<{ id: number; email: string; edition: Edition; attempts: number }>()
    for (const row of owed) {
      const top = allowed.get(row.email.toLowerCase())
      // Whoever lost their access since they were added gets nothing; a scout who left for the board gets the board's.
      const edition: Edition | null = !top ? null : top === 'board' ? 'board' : row.edition
      const save = (status: string, attempts: number, next: string | null, code = '') =>
        db.prepare(`UPDATE report_deliveries SET status = ?, attempts = ?, next_attempt_at = ?, error_code = ?, updated_at = ? WHERE id = ?`).bind(status, attempts, next, code, stamp, row.id).run()
      if (!edition) {
        await save('skipped', row.attempts, null, 'no_access')
        continue
      }
      // Asked again right before each one: paused, or off the list, since this run began means it isn't sent.
      const go = await db
        .prepare(`UPDATE report_deliveries SET updated_at = ? WHERE id = ? AND status = 'pending' AND EXISTS (SELECT 1 FROM report_runs r JOIN report_schedules s ON s.id = r.schedule_id
          JOIN report_recipients p ON p.schedule_id = s.id AND p.email = report_deliveries.email WHERE r.id = run_id AND r.status = 'sending' AND s.enabled = 1) RETURNING id`)
        .bind(stamp, row.id)
        .first()
      if (!go) {
        await db.prepare(`UPDATE report_deliveries SET status = 'skipped', error_code = 'stopped', next_attempt_at = NULL, updated_at = ? WHERE id = ? AND status = 'pending'`).bind(stamp, row.id).run()
        continue
      }
      // The same key every attempt, so an email whose answer got lost can't go out twice.
      const sent = await sendOne(env, team, row.email, data, edition, note, `scouting-report-${row.id}`)
      if (sent === 'quota') {
        // Nobody's fault and nothing to retry today: the rest wait for tomorrow's, with their tries intact.
        await db.prepare(`UPDATE report_deliveries SET next_attempt_at = ?, error_code = 'quota' WHERE run_id = ? AND status = 'pending'`).bind(`${new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10)} 00:30:00`, run.id).run()
        break
      }
      if (sent === 'sent') await save('accepted', row.attempts + 1, null)
      else if (sent === 'logged') await save('logged', row.attempts + 1, null)
      else if (row.attempts >= RETRY_HOURS.length) await save('failed', row.attempts + 1, null, 'send_failed')
      else await save('pending', row.attempts + 1, at(RETRY_HOURS[row.attempts]), 'send_failed')
    }
    const left = (await db.prepare(`SELECT SUM(status = 'pending') AS pending, SUM(status = 'failed') AS failed, SUM(status IN ('accepted', 'logged')) AS done FROM report_deliveries WHERE run_id = ?`).bind(run.id).first<{ pending: number | null; failed: number | null; done: number | null }>())!
    if (!left.pending) {
      // Nobody was left on it to send to: that isn't sent.
      const status = left.failed ? (left.done ? 'partial' : 'failed') : left.done ? 'sent' : 'stopped'
      await db.prepare(`UPDATE report_runs SET status = ?, finished_at = datetime('now') WHERE id = ? AND status = 'sending'`).bind(status, run.id).run()
      if (left.failed) await tellHeads(db, team, run.id)
    }
  } catch (error) {
    // Left as it is for the next hour to pick up. Only the kind of error is kept, never what was in it.
    console.error(`[scouting] report run ${runId} stopped:`, error instanceof Error ? error.name : 'unknown')
    await db.prepare(`UPDATE report_runs SET error_code = 'interrupted' WHERE id = ?`).bind(runId).run()
  } finally {
    await db.prepare('UPDATE report_runs SET lease_until = NULL WHERE id = ? AND lease_until = ?').bind(runId, lease).run()
  }
}

async function tellHeads(db: D1Database, team: Team, runId: number): Promise<void> {
  if (!team.heads.length) return
  await db.batch(team.heads.map((email) => db.prepare(`INSERT OR IGNORE INTO notifications (recipient_email, type, entity, entity_id, dedupe_key) VALUES (?, 'report_failed', 'report', ?, ?)`).bind(email, runId, `report_failed:${runId}`)))
}
