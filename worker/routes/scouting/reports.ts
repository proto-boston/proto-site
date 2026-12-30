import { Hono, type Context } from 'hono'
import { EDITIONS, generalSetting, opportunityPolicySetting, permissionsSetting, REPORT_KINDS, reportsSetting, retentionSetting, scheduleInput, settingInput, testReportInput, type Edition, type ReportKind, type RetentionView } from '../../../shared/scouting.ts'
import { requireGate } from '../../lib/access.ts'
import { bostonToday } from '../../lib/dates.ts'
import { ApiError, idParam, parseInput, readBody } from '../../lib/http.ts'
import { notFound, requireCan } from '../../lib/scouting/access.ts'
import { addDays, monthRange, scouting, type Scouting } from '../../lib/scouting/context.ts'
import { buildReport, continueRun, editionsAllowed, emailsLeft, loadSchedules, reportHtml, reportText, reportTitle, sendTest, stopSending, type ReportData, type Schedule } from '../../lib/scouting/reports.ts'
import { overdue, retire } from '../../lib/scouting/retention.ts'
import { accessReview } from '../../lib/scouting/review.ts'
import type { AppEnv } from '../../types.ts'

// Reports: when they go, who gets them, what the next one would say and what past ones said. And
// the settings leadership can change.

const app = new Hono<AppEnv>()

/** Which editions someone may read here: scouts both, the board only its own. */
function readable(ctx: Scouting, wanted: string | undefined): Edition {
  const edition: Edition = (EDITIONS as readonly string[]).includes(wanted ?? '') ? (wanted as Edition) : ctx.access.scout ? 'scouts' : 'board'
  if (ctx.access.scout) return edition
  if (ctx.access.role === 'board') return 'board'
  throw new ApiError(403, 'Scouting is for the scouting team.')
}
const kindOf = (c: Context): ReportKind => {
  const kind = c.req.param('kind') ?? c.req.query('kind') ?? ''
  if (!(REPORT_KINDS as readonly string[]).includes(kind)) throw notFound()
  return kind as ReportKind
}

app.get('/reports/preview', async (c) => {
  const ctx = await scouting(c)
  const edition = readable(ctx, c.req.query('edition'))
  const kind = kindOf(c)
  const today = bostonToday()
  const { from, to } = kind === 'weekly' ? { from: addDays(today, -7), to: addDays(today, -1) } : monthRange(today.slice(0, 7))
  const data = await buildReport(ctx.db, kind, from, to)
  const schedule = await ctx.db.prepare('SELECT next_note FROM report_schedules WHERE kind = ?').bind(kind).first<{ next_note: string }>()
  // A note that hasn't gone out yet is still leadership's.
  const note = ctx.access.can('manage_reports') ? (schedule?.next_note ?? '') : ''
  return c.json({ title: reportTitle(data), html: reportHtml(reportText(data, edition, note, ctx.me)) })
})

app.get('/reports/runs/:id', async (c) => {
  const ctx = await scouting(c)
  const edition = readable(ctx, c.req.query('edition'))
  const run = await ctx.db.prepare('SELECT data, leadership_note FROM report_runs WHERE id = ? AND data IS NOT NULL').bind(idParam(c)).first<{ data: string; leadership_note: string }>()
  if (!run) throw notFound()
  const data = JSON.parse(run.data) as ReportData
  return c.json({ title: reportTitle(data), html: reportHtml(reportText(data, edition, run.leadership_note, ctx.me)) })
})

app.put('/reports/schedules/:kind', async (c) => {
  const ctx = await scouting(c)
  requireCan(ctx.access, 'manage_reports')
  const kind = kindOf(c)
  const input = await readBody(c, scheduleInput)
  if ((kind === 'weekly' && input.weekday === null) || (kind === 'monthly' && input.monthDay === null)) throw new ApiError(400, 'Pick the day it goes out.', { day: 'Required' })
  // Being on this list gives nobody any access: each person can only be sent what theirs already allows.
  const { dailyEmails } = ctx.access.settings.reports
  if (input.recipients.length > dailyEmails) throw new ApiError(422, `That’s more than the ${dailyEmails} report emails a day set in Settings.`, { recipients: `Up to ${dailyEmails}` })
  const allowed = await editionsAllowed(ctx.db, ctx.team)
  for (const entry of input.recipients) {
    const most = allowed.get(entry.email)
    if (!most) throw new ApiError(422, `${ctx.team.mate(entry.email).name} isn’t on the board or the scouting team.`, { recipients: 'Board members, scouts and Proto’s own address only' })
    if (entry.edition === 'scouts' && most === 'board') throw new ApiError(422, `${ctx.team.mate(entry.email).name} can only get the board’s edition.`, { recipients: 'Board edition only' })
  }
  if (new Set(input.recipients.map((entry) => entry.email)).size !== input.recipients.length) throw new ApiError(400, 'Someone is on the list twice.', { recipients: 'Listed twice' })
  const current = (await ctx.db.prepare('SELECT * FROM report_schedules WHERE kind = ?').bind(kind).first<Schedule>())!
  const commit = await ctx.commit()
  commit
    .first(
      `UPDATE report_schedules SET enabled = ?, weekday = ?, month_day = ?, local_hour = ?, next_note = ?, version = version + 1, updated_by = ?, updated_at = datetime('now') WHERE id = ? AND version = ?`,
      [Number(input.enabled), kind === 'weekly' ? input.weekday : null, kind === 'monthly' ? input.monthDay : null, input.localHour, input.nextNote, ctx.me, current.id, input.version],
      { entity: 'report', id: current.id, action: 'schedule_changed', from: current.enabled ? 'on' : 'off', to: input.enabled ? 'on' : 'off' },
    )
    .and(`DELETE FROM report_recipients WHERE schedule_id = ? AND ${commit.gate}`, [current.id])
  for (const entry of input.recipients) commit.and(`INSERT INTO report_recipients (schedule_id, email, edition, added_by) SELECT ?, ?, ?, ? WHERE ${commit.gate}`, [current.id, entry.email, entry.edition, ctx.me])
  if (!input.enabled) commit.add(stopSending(ctx.db, current.id, commit.gate))
  await commit.run()
  return c.json({ items: await loadSchedules(ctx) })
})

/** Tests one person may send themselves in a day. */
const TESTS = 5
/** Send the report as it would look now to whoever asks, and nobody else. */
app.post('/reports/test', async (c) => {
  const ctx = await scouting(c)
  requireCan(ctx.access, 'manage_reports')
  const input = await readBody(c, testReportInput)
  if ((await emailsLeft(ctx.db, ctx.access.settings.reports.dailyEmails)) < 1) throw new ApiError(429, 'Today’s report emails are used up. Try tomorrow, or use Preview.')
  const today = bostonToday()
  const { from, to } = input.kind === 'weekly' ? { from: addDays(today, -7), to: addDays(today, -1) } : monthRange(today.slice(0, 7))
  const data = await buildReport(ctx.db, input.kind, from, to)
  const schedule = await ctx.db.prepare('SELECT id, next_note FROM report_schedules WHERE kind = ?').bind(input.kind).first<{ id: number; next_note: string }>()
  const commit = await ctx.commit()
  // Counted before it goes, inside the same statement that checks the count, so pressing fast can't get past it.
  const id = await commit
    .first(
      `UPDATE report_schedules SET next_note = next_note WHERE id = ? AND (SELECT COUNT(*) FROM scout_history WHERE entity = 'report' AND entity_id = 0 AND action = 'tested' AND actor_email = ? AND recorded_at >= date('now')) < ${TESTS}`,
      [schedule!.id, ctx.me],
      { entity: 'report', id: 0, action: 'tested', to: input.kind },
    )
    .run()
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 409) throw new ApiError(429, `${TESTS} tests a day each. Use Preview until tomorrow.`)
      throw error
    })
  const sent = await sendTest(c.env, ctx.team, ctx.me, data, input.edition, schedule!.next_note, `${ctx.me}-${id}-${crypto.randomUUID()}`)
  if (sent === 'quota') throw new ApiError(429, 'Proto’s email service has no more emails left today.')
  if (sent === 'failed') throw new ApiError(502, 'The email service didn’t take it. Check that proto.boston is verified there.')
  return c.json({ to: ctx.me, sent: sent === 'sent' })
})

/** Nothing goes out by hand either while a report is paused. */
async function requireOn({ db }: Scouting, runId: number): Promise<void> {
  const row = await db.prepare('SELECT s.enabled FROM report_runs r JOIN report_schedules s ON s.id = r.schedule_id WHERE r.id = ?').bind(runId).first<{ enabled: number }>()
  if (!row) throw notFound()
  if (!row.enabled) throw new ApiError(409, 'This report is paused. Turn it on first.')
}

/** Try the emails that failed again. Ones that went out don't go twice. */
app.post('/reports/runs/:id/retry', async (c) => {
  const ctx = await scouting(c)
  requireCan(ctx.access, 'manage_reports')
  const id = idParam(c)
  await requireOn(ctx, id)
  const commit = await ctx.commit()
  await commit
    .first(`UPDATE report_runs SET status = 'sending', finished_at = NULL, lease_until = NULL WHERE id = ? AND status IN ('partial', 'failed') AND data IS NOT NULL`, [id], { entity: 'report', id, action: 'retried' })
    .and(`UPDATE report_deliveries SET status = 'pending', attempts = 0, next_attempt_at = NULL, error_code = '' WHERE run_id = ? AND status = 'failed' AND ${commit.gate}`, [id])
    .run()
  c.executionCtx.waitUntil(continueRun(c.env, ctx.team, id))
  return c.json({ items: await loadSchedules(ctx) })
})

/** Build the period again from today's records and send it as a correction. The first one stays in the archive. */
app.post('/reports/runs/:id/correct', async (c) => {
  const ctx = await scouting(c)
  requireCan(ctx.access, 'manage_reports')
  const body = ((await c.req.json().catch(() => null)) ?? {}) as { note?: unknown }
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : ''
  if (!note) throw new ApiError(400, 'Say what changed.', { note: 'Required' })
  await requireOn(ctx, idParam(c))
  const commit = await ctx.commit()
  const id = await commit
    .first(
      `INSERT INTO report_runs (schedule_id, period_start, period_end, revision, leadership_note)
       SELECT schedule_id, period_start, period_end, revision + 1, ? FROM report_runs r WHERE id = ? AND data IS NOT NULL AND status IN ('sent', 'partial', 'failed')
         AND NOT EXISTS (SELECT 1 FROM report_runs n WHERE n.schedule_id = r.schedule_id AND n.period_start = r.period_start AND n.revision > r.revision)`,
      [`Correction: ${note}`, idParam(c)],
      { entity: 'report', action: 'corrected' },
    )
    .run()
  c.executionCtx.waitUntil(continueRun(c.env, ctx.team, id))
  return c.json({ items: await loadSchedules(ctx) }, 201)
})

// ---- Settings ----------------------------------------------------------------------------------------------

const SETTINGS = { permissions: permissionsSetting, opportunities: opportunityPolicySetting, general: generalSetting, reports: reportsSetting, retention: retentionSetting } as const

app.get('/settings', async (c) => {
  const ctx = await scouting(c)
  requireCan(ctx.access, 'set_targets')
  const { results } = await ctx.db.prepare('SELECT key, version FROM scout_settings').all<{ key: string; version: number }>()
  return c.json({ settings: ctx.access.settings, versions: Object.fromEntries(results.map((row) => [row.key, row.version])) })
})

app.put('/settings/:key', async (c) => {
  const ctx = await scouting(c)
  const key = c.req.param('key') as keyof typeof SETTINGS
  if (!Object.hasOwn(SETTINGS, key)) throw notFound()
  // Who may do and approve what is decided above the people it applies to.
  if (key === 'general') requireCan(ctx.access, 'set_targets')
  else requireGate(c, 'admin')
  const { version, value } = await readBody(c, settingInput)
  const clean = JSON.stringify(parseInput(SETTINGS[key], value))
  const commit = await ctx.commit()
  await commit
    .first(
      version === 0
        ? `INSERT INTO scout_settings (key, value, updated_by) VALUES (?, ?, ?)`
        : `UPDATE scout_settings SET value = ?2, updated_by = ?3, version = version + 1, updated_at = datetime('now') WHERE key = ?1 AND version = ${Math.trunc(version)}`,
      [key, clean, ctx.me],
      { entity: 'setting', id: 0, action: 'changed', to: key },
    )
    .run()
  return c.body(null, 204)
})

// ---- Who can get in, and how long things stay -----------------------------------------------------------------

/** Every portal account, what Scouting shows them, and why. */
app.get('/access-review', async (c) => {
  requireGate(c, 'admin')
  return c.json({ item: await accessReview(await scouting(c)) })
})

app.get('/retention', async (c) => {
  requireGate(c, 'admin')
  const { db, access } = await scouting(c)
  const { retention } = access.settings
  return c.json({ item: { settings: retention, due: await overdue(db, retention) } satisfies RetentionView })
})
/** Clear one part of what's past its time. The page asks again until none is left. */
app.post('/retention/clear', async (c) => {
  requireGate(c, 'admin')
  const { db, access, me } = await scouting(c)
  const { retention } = access.settings
  await retire(db, retention, me)
  return c.json({ item: { settings: retention, due: await overdue(db, retention) } satisfies RetentionView })
})

export default app
