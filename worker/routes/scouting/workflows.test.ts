import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { readExport } from '../../../shared/checkinFile.ts'
import { hourly } from '../../lib/scouting/jobs.ts'
import { duePeriod } from '../../lib/scouting/reports.ts'
import { scoreOf } from '../../lib/scouting/fit.ts'
import { day, month, ok, person, scoutingTeam, today } from '../../test/scouting.ts'

// ---- Attendance ---------------------------------------------------------------------------------

test('an RSVP isn’t attendance, and attendance needs a source and a day that has come', async () => {
  const { ana, event } = await scoutingTeam()
  const maya = await person(ana)
  const [past, future] = [event('Night 1', day(-1)), event('Night 2', day(5))]
  const row = ok(await ana.post('/engagement', { eventId: past, contactId: maya.id, status: 'registered' }), 201).item
  assert.equal(row.status, 'registered')
  assert.equal((await ana.post('/engagement', { eventId: past, contactId: maya.id, status: 'attended' })).status, 400)
  assert.equal((await ana.post('/engagement', { eventId: future, contactId: maya.id, status: 'attended', evidence: 'x' })).status, 422)
  const there = ok(await ana.post('/engagement', { eventId: past, contactId: maya.id, status: 'attended', evidence: 'I saw her' })).item
  assert.equal(there.id, row.id)
  assert.equal(ok(await ana.get('/engagement')).totals.attended, 1)
})

test('the check-in form and Luma land on one row per person, however often they’re sent', async () => {
  const { ana, community, event, count, exec } = await scoutingTeam()
  const maya = await person(ana, ['builder'], { email: 'maya@bu.edu' })
  const night = event('Night 1', '2026-12-10')
  assert.equal((await ana.put(`/events/${night}/checkin`, { formUrl: '' })).status, 403)
  ok(await community.put(`/events/${night}/checkin`, { formUrl: 'https://forms.gle/x' }))
  const luma = 'api_id,name,email,approval_status,created_at\ng1,Maya B,maya@bu.edu,approved,2026-12-01T12:00:00Z\ng2,Sam Ito,sam@bu.edu,approved,2026-12-01T12:00:00Z\n'
  const form = 'Timestamp,Full name,Email address\n12/10/2026 18:04:12,Maya B,maya@bu.edu\n12/10/2026 18:05:12,Sam Ito,sam@bu.edu\n12/12/2026 18:05:12,Late Lee,lee@bu.edu\n'
  const send = (source: string, csv: string, preview = false) => community.post(`/events/${night}/import`, { source, preview, rows: readExport(csv, source as 'luma').rows })
  assert.equal(ok(await send('luma', luma, true)).result.matched, 1)
  assert.equal(count('SELECT COUNT(*) FROM event_participation'), 0)
  ok(await send('luma', luma))
  assert.equal(ok(await community.get(`/events/${night}/checkin`)).item.totals.attended, 0)
  const first = ok(await send('google_form', form))
  assert.deepEqual([first.result.matched, first.result.walkIns, first.result.unclear], [1, 1, 1])
  assert.equal(ok(await send('google_form', form)).result.already, 3)
  const { totals, rows, unclear } = ok(await community.get(`/events/${night}/checkin`)).item
  assert.deepEqual([rows.length, totals.registered, totals.attended, totals.unidentified, unclear.length], [2, 2, 2, 1, 1])
  // Someone unidentified is on the event but isn't counted as a person.
  assert.equal(ok(await ana.get('/engagement')).totals.attended, 1)
  // Found out who Sam was: the rows combine if Sam was already on it.
  const sam = await person(ana, ['builder'], { name: 'Sam I' })
  const walkIn = rows.find((entry: { unidentified: string | null }) => entry.unidentified)
  ok(await community.post(`/events/${night}/identify`, { rowId: walkIn.id, personKey: `c${maya.id}` }))
  assert.equal(count('SELECT COUNT(*) FROM event_participation'), 1)
  assert.ok(sam)
  exec("UPDATE contacts SET email = NULL WHERE email = 'maya@bu.edu'")
})

test('our own RSVPs come in a page at a time, and the chosen columns are remembered', async () => {
  const { community, ana, event, raw, count } = await scoutingTeam()
  const night = event('Night 1', day(-1))
  ok(await community.put(`/events/${night}/checkin`, {}))
  for (let n = 0; n < 45; n++) raw.prepare('INSERT INTO rsvps (event_id, name, email) VALUES (?, ?, ?)').run(night, `Guest ${n}`, `g${n}@bu.edu`)
  let after: number | null = 0
  let calls = 0
  for (; after !== null; calls++) after = ok(await community.post(`/events/${night}/import`, { source: 'site', preview: false, after })).result.next
  assert.equal(calls, 3)
  assert.equal(count('SELECT COUNT(*) FROM event_participation WHERE registered_on IS NOT NULL'), 45)
  assert.equal((await ana.put('/attendance/columns', { luma: { email: 'Mail' } })).status, 403)
  ok(await community.put('/attendance/columns', { luma: { email: 'Mail' } }), 204)
  assert.equal(ok(await community.get('/me')).settings.attendance.luma.email, 'Mail')
  const many = Array.from({ length: 21 }, (_, n) => ({ externalId: `x${n}`, name: 'A', email: '', at: '2026-12-10 12:00:00' }))
  assert.equal((await community.post(`/events/${night}/import`, { source: 'luma', preview: false, rows: many })).status, 400)
})

test('two records of one person can’t both be on an event', async () => {
  const { ana, event, raw } = await scoutingTeam()
  const maya = await person(ana, ['builder'], { email: 'maya@bu.edu' })
  const night = event('Night 1', day(-1))
  ok(await ana.post('/engagement', { eventId: night, contactId: maya.id, status: 'invited' }), 201)
  const twin = Number(raw.prepare("INSERT INTO contacts (name, email, created_by) VALUES ('Maya', 'MAYA@bu.edu', 'x')").run().lastInsertRowid)
  ok(await ana.post('/people', { personKey: `c${twin}`, tracks: ['builder'] }), 201)
  assert.equal((await ana.post('/engagement', { eventId: night, contactId: twin, status: 'invited' })).status, 409)
})

test('the form’s hook needs its secret and an open event, and gives nothing away', async () => {
  const { community, event, request, env, count } = await scoutingTeam({ CHECKIN_HOOK_SECRET: 'right' })
  const night = event('Night 1', '2026-12-10')
  const { code, version } = ok(await community.put(`/events/${night}/checkin`, {})).item
  const send = (secret: string, body: object) => request('/api/scouting/checkin', { method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const answer = { code, responseId: 'r1', name: 'Sam', email: 'sam@bu.edu', submittedAt: '2026-12-10T23:04:00Z' }
  assert.equal((await send('wrong', answer)).status, 401)
  assert.equal((await send('right', { ...answer, code: 'nope' })).status, 404)
  assert.deepEqual(ok(await send('right', answer)), { ok: true })
  ok(await send('right', answer))
  assert.equal(count("SELECT COUNT(*) FROM event_participation WHERE attendance = 'attended'"), 1)
  ok(await community.put(`/events/${night}/checkin`, { version, closed: true }))
  assert.equal((await send('right', { ...answer, responseId: 'r2' })).status, 404)
  delete (env as { CHECKIN_HOOK_SECRET?: string }).CHECKIN_HOOK_SECRET
  assert.equal((await send('right', answer)).status, 404)
})

test('closing check-in turns the registered into no-shows, and then only Community corrects it', async () => {
  const { ana, community, event } = await scoutingTeam()
  const maya = await person(ana)
  const night = event('Night 1', day(-1))
  ok(await ana.post('/engagement', { eventId: night, contactId: maya.id, status: 'registered' }), 201)
  ok(await community.put(`/events/${night}/checkin`, {}))
  ok(await community.put(`/events/${night}/checkin`, { version: 1, closed: true }))
  assert.equal(ok(await ana.get('/engagement')).items[0].status, 'no_show')
  const fix = { eventId: night, contactId: maya.id, status: 'attended', evidence: 'On the photo' }
  assert.equal((await ana.post('/engagement', fix)).status, 409)
  assert.equal(ok(await community.post('/engagement', fix)).item.status, 'attended')
})

test('a helper runs their event’s check-in and nothing else', async () => {
  const { plain, community, event } = await scoutingTeam()
  const [one, two] = [event('Night 1', day(-1)), event('Night 2', day(-1))]
  ok(await community.put(`/events/${one}/checkin`, { helpers: ['plain@proto.test'] }))
  ok(await community.put(`/events/${two}/checkin`, {}))
  ok(await plain.post(`/events/${one}/walk-ins`, { name: 'Sam', evidence: 'At the door' }), 201)
  assert.equal((await plain.get(`/events/${two}/checkin`)).status, 403)
  assert.equal((await plain.get('/people')).status, 403)
})

// ---- Opportunities --------------------------------------------------------------------------------

test('a VC introduction needs their yes, someone else’s approval, and proof', async () => {
  const { ana, ben, head, board } = await scoutingTeam()
  const maya = await person(ana, ['prospect'])
  const { item } = ok(await ana.post('/opportunities', { trackId: maya.prospect.id, type: 'vc_introduction', title: 'Meet Acme' }), 201)
  const step = (who: typeof ana, version: number, body: object) => who.post(`/opportunities/${item.id}/step`, { version, ...body })
  assert.equal((await step(ana, 1, { step: 'request_review' })).status, 422)
  assert.equal((await step(ana, 1, { step: 'arrange' })).status, 422)
  ok(await ana.post(`/opportunities/${item.id}/interest`, { version: 1, interest: 'confirmed', scope: 'One call', on: today }))
  ok(await step(ana, 2, { step: 'request_review' }))
  assert.equal((await step(ana, 3, { step: 'approve' })).status, 403)
  assert.equal((await step(ben, 3, { step: 'approve' })).status, 404)
  assert.equal((await step(board, 3, { step: 'approve' })).status, 404)
  ok(await step(head, 3, { step: 'approve' }))
  ok(await step(ana, 4, { step: 'arrange' }))
  assert.equal((await step(ana, 5, { step: 'connect', on: today, outcome: 'Met', evidenceKind: 'statement', evidenceText: 'x' })).status, 422)
  assert.equal((await step(ana, 5, { step: 'connect', on: today, outcome: 'Met', evidenceKind: 'intro', evidenceRef: 99 })).status, 422)
  assert.equal(ok(await step(ana, 5, { step: 'connect', on: today, outcome: 'Met', evidenceKind: 'meeting', evidenceText: 'Call on Zoom' })).item.status, 'connected')
  assert.equal(ok(await ana.get('/dashboard')).dashboard.cards[3].actual, 1)
})

test('the Head can’t approve their own, informal help skips the review, and policy is a setting', async () => {
  const { ana, head, admin } = await scoutingTeam()
  const mine = await person(head, ['prospect'])
  const own = ok(await head.post('/opportunities', { trackId: mine.prospect.id, type: 'founders_circle', title: 'Refer' }), 201).item
  ok(await head.post(`/opportunities/${own.id}/interest`, { version: 1, interest: 'confirmed', scope: 'x', on: today }))
  ok(await head.post(`/opportunities/${own.id}/step`, { version: 2, step: 'request_review' }))
  assert.equal((await head.post(`/opportunities/${own.id}/step`, { version: 3, step: 'approve' })).status, 403)
  ok(await admin.post(`/opportunities/${own.id}/step`, { version: 3, step: 'approve' }))

  const maya = await person(ana)
  const chat = ok(await ana.post('/opportunities', { trackId: maya.builder.id, type: 'mentorship', title: 'Chat' }), 201).item
  ok(await ana.post(`/opportunities/${chat.id}/interest`, { version: 1, interest: 'confirmed', scope: 'x', on: today }))
  const { settings } = ok(await admin.get('/settings'))
  ok(await admin.put('/settings/opportunities', { version: 0, value: { ...settings.opportunities, mentorship: { review: true, approvers: ['head'] } } }), 204)
  assert.equal((await ana.post(`/opportunities/${chat.id}/step`, { version: 2, step: 'arrange' })).status, 422)
  ok(await admin.put('/settings/opportunities', { version: 1, value: settings.opportunities }), 204)
  ok(await ana.post(`/opportunities/${chat.id}/step`, { version: 2, step: 'arrange' }))
})

test('withdrawing interest undoes an approval', async () => {
  const { ana, head } = await scoutingTeam()
  const maya = await person(ana, ['prospect'])
  const { id } = ok(await ana.post('/opportunities', { trackId: maya.prospect.id, type: 'private_event', title: 'Dinner' }), 201).item
  ok(await ana.post(`/opportunities/${id}/interest`, { version: 1, interest: 'confirmed', scope: 'x', on: today }))
  ok(await ana.post(`/opportunities/${id}/step`, { version: 2, step: 'request_review' }))
  ok(await head.post(`/opportunities/${id}/step`, { version: 3, step: 'approve' }))
  assert.equal(ok(await ana.post(`/opportunities/${id}/interest`, { version: 4, interest: 'withdrawn', on: today })).item.status, 'needs_discussion')
  assert.equal((await ana.post(`/opportunities/${id}/step`, { version: 5, step: 'request_review' })).status, 422)
})

// ---- Fit Meter --------------------------------------------------------------------------------------

test('scores need coverage and carry their range (the prototype’s Maya: 85, 64 to 89)', () => {
  const maya = [30, 30, 25, 15].map((weight, index) => ({ weight, rating: [75, 100, null, 75][index] }))
  assert.deepEqual(scoreOf(maya, 60), { score: 8500, low: 6375, high: 8875, coverage: 7500 })
  assert.equal(scoreOf(maya, 76).score, null)
  assert.equal(scoreOf([{ weight: 0, rating: 100 }], 60).score, null)
})

test('new weights leave old scores alone, and evidence has to be this person’s', async () => {
  const { ana, ben, head } = await scoutingTeam()
  const [maya, other] = [await person(ana), await person(ana)]
  const profile = ok(await ana.get('/fit/profiles')).items.find((entry: { key: string }) => entry.key === 'build_night')
  const rate = (evidence: object) => profile.criteria.map((criterion: { id: number }) => ({ criterionId: criterion.id, rating: 75, observedOn: today, ...evidence }))
  const link = { evidenceKind: 'link', evidenceUrl: 'https://github.com/x' }
  assert.equal((await ana.post(`/tracks/${maya.builder.id}/fit`, { versionId: profile.versionId, answers: rate({ evidenceKind: 'link' }) })).status, 400)
  const { item } = ok(await ana.post(`/tracks/${other.builder.id}/artifacts`, { label: 'Repo', url: 'https://x.test' }), 201)
  assert.equal((await ana.post(`/tracks/${maya.builder.id}/fit`, { versionId: profile.versionId, answers: rate({ evidenceKind: 'artifact', evidenceRef: item.builder.private.artifacts[0].id }) })).status, 422)
  assert.equal(ok(await ana.post(`/tracks/${maya.builder.id}/fit`, { versionId: profile.versionId, answers: rate(link) }), 201).items[0].meter.score, 75)

  const edit = { key: 'build_night', baseVersion: 1, name: profile.name, trackKind: 'builder', criteria: profile.criteria.map(({ key, label, guidance }: Record<string, string>, index: number) => ({ key, label, guidance, weight: index ? 0 : 100 })) }
  assert.equal((await ana.post('/fit/profiles', edit)).status, 403)
  ok(await head.post('/fit/profiles', edit), 201)
  const { meter } = ok(await ana.get(`/people/${maya.id}`)).item.builder.private.fit[0]
  assert.deepEqual([meter.score, meter.olderWeights], [75, true])
  // A scout's own profile is theirs alone.
  ok(await ana.post('/fit/profiles', { name: 'Mine', trackKind: 'any', criteria: [{ key: 'a', label: 'A', weight: 10 }] }), 201)
  assert.equal(ok(await ben.get('/fit/profiles')).items.length, 5)
  assert.equal(ok(await ana.get('/fit/profiles')).items.length, 6)
})

// ---- Content -----------------------------------------------------------------------------------------

test('content: nobody approves their own, publishing needs its own role and consent, edits start over', async () => {
  const { ana, head, reviewer, publisher, ben } = await scoutingTeam()
  const maya = await person(ana)
  const { item } = ok(await ana.post('/content', { title: 'Spotlight', kind: 'photo', channel: 'instagram', contactId: maya.id, assets: [{ kind: 'trov', reference: '58' }] }), 201)
  const step = (who: typeof ana, version: number, body: object) => who.post(`/content/${item.id}/step`, { version, ...body })
  assert.equal((await ben.get(`/content/${item.id}`)).status, 404)
  assert.equal((await step(ana, 1, { step: 'approve', consentNeeded: true })).status, 403)
  assert.equal((await step(publisher, 1, { step: 'approve', consentNeeded: true })).status, 403)
  const approved = ok(await step(reviewer, 1, { step: 'approve', consentNeeded: true })).item
  assert.equal(approved.status, 'ready')
  assert.equal((await step(head, approved.version, { step: 'publish' })).status, 403)
  assert.equal((await step(publisher, approved.version, { step: 'publish' })).status, 422)
  ok(await ana.put(`/content/${item.id}/consents`, { contactId: maya.id, personName: maya.name, channel: 'instagram', status: 'given', evidence: 'Texted yes' }))
  // A new channel: not approved, and not agreed to.
  const moved = ok(await ana.post(`/content/${item.id}/revisions`, { version: approved.version, title: 'Spotlight', channel: 'linkedin' }), 201).item
  assert.equal(moved.status, 'submitted')
  const again = ok(await step(reviewer, moved.version, { step: 'approve', consentNeeded: true })).item
  assert.equal((await step(publisher, again.version, { step: 'publish' })).status, 422)
  ok(await ana.put(`/content/${item.id}/consents`, { contactId: maya.id, personName: maya.name, channel: 'linkedin', status: 'given', evidence: 'Yes' }))
  assert.equal(ok(await step(publisher, again.version, { step: 'publish' })).item.status, 'published')
  assert.equal(ok(await ana.put(`/content/${item.id}/consents`, { contactId: maya.id, personName: maya.name, channel: 'linkedin', status: 'withdrawn' })).item.takedownNeeded, true)
})

test('an approved nomination becomes an unpublished win, once', async () => {
  const { ana, head, count, request } = await scoutingTeam()
  const { item } = ok(await ana.post('/content', { title: 'Best Hack', kind: 'win_nomination', channel: 'other' }), 201)
  assert.equal(item.channel, 'wins_wall')
  assert.equal((await head.post(`/content/${item.id}/nominate`)).status, 422)
  ok(await head.post(`/content/${item.id}/step`, { version: 1, step: 'approve', consentNeeded: false }))
  ok(await head.post(`/content/${item.id}/nominate`))
  assert.equal((await head.post(`/content/${item.id}/nominate`)).status, 409)
  assert.equal(count("SELECT COUNT(*) FROM wins WHERE project = 'Best Hack' AND published = 0"), 1)
  assert.doesNotMatch(JSON.stringify((await request('/api/content/wins')).body), /Best Hack/)
})

test('uploads are off without a private bucket; with one, files are checked and stay private', async () => {
  const files = new Map<string, Uint8Array>()
  const bucket = {
    put: async (key: string, body: ReadableStream) => (files.set(key, new Uint8Array(await new Response(body).arrayBuffer())), { size: files.get(key)!.length }),
    get: async (key: string) => (files.has(key) ? { body: new Blob([files.get(key)! as unknown as ArrayBuffer]).stream(), size: files.get(key)!.length, httpMetadata: { contentType: 'image/png' } } : null),
    delete: async (key: string) => void files.delete(key),
  }
  const { ana, ben, anon, reviewer, plain, env } = await scoutingTeam()
  const { item } = ok(await ana.post('/content', { title: 'Photo', kind: 'photo', channel: 'other' }), 201)
  const send = (who: typeof ana, body: string) => who.post(`/content/${item.id}/files`, body, { 'Content-Type': 'image/png', 'X-File-Name': 'a.png' })
  assert.equal((await send(ana, 'x')).status, 503)
  Object.assign(env, { SCOUT_MEDIA: bucket })
  assert.equal((await send(ana, '<html>')).status, 415)
  assert.equal(files.size, 0)
  // The PNG signature starts with a byte outside ASCII, so this one goes as WebP.
  const webp = await ana.post(`/content/${item.id}/files`, 'RIFF0000WEBPdata', { 'Content-Type': 'image/webp' })
  const { url } = ok(webp, 201).item.assets[0]
  assert.equal((await send(ben, 'x')).status, 404)
  for (const [who, status] of [[ana, 200], [reviewer, 200], [ben, 404], [plain, 404], [anon, 401]] as const) assert.equal((await who.get(url)).status, status)
  assert.match((await ana.get(url)).headers.get('cache-control') ?? '', /no-store/)
})

// ---- Reports and jobs -----------------------------------------------------------------------------------

test('one trigger: the daily imports get their hour, Scouting gets the others, and never both', async () => {
  assert.match(readFileSync('wrangler.jsonc', 'utf8'), /"crons": \["17 \* \* \* \*"\]/)
  const { cron, raw } = await scoutingTeam()
  const seen: string[] = []
  const prepare = raw.prepare.bind(raw)
  raw.prepare = ((sql: string) => (seen.push(sql), prepare(sql))) as typeof raw.prepare
  const real = globalThis.fetch
  let calls = 0
  globalThis.fetch = (async () => (calls++, new Response('', { status: 500 }))) as typeof fetch
  try {
    await cron('2027-01-04T15:17:00Z')
    assert.equal(calls, 0)
    assert.ok(seen.some((sql) => sql.includes('report_schedules')) && !seen.some((sql) => /hackathon|FROM asks/.test(sql)))
    seen.length = 0
    await cron('2027-01-04T09:17:00Z')
    assert.ok(calls > 0)
    assert.ok(!seen.some((sql) => /report_|scout_/.test(sql)))
  } finally {
    globalThis.fetch = real
  }
})

test('a report is due once its Boston hour comes, across the clock change, and never for the past', () => {
  const weekly = { kind: 'weekly' as const, enabled: 1, weekday: 1, month_day: null, local_hour: 9, updated_at: '2027-01-01 00:00:00' }
  assert.equal(duePeriod(weekly, new Date('2027-03-08T13:59:00Z')), null)
  assert.deepEqual(duePeriod(weekly, new Date('2027-03-08T14:05:00Z')), { from: '2027-03-01', to: '2027-03-07' })
  // A week later Boston is an hour closer to UTC.
  assert.deepEqual(duePeriod(weekly, new Date('2027-03-15T13:05:00Z')), { from: '2027-03-08', to: '2027-03-14' })
  assert.equal(duePeriod({ ...weekly, updated_at: '2027-03-08 20:00:00' }, new Date('2027-03-08T21:05:00Z')), null)
  assert.equal(duePeriod({ ...weekly, enabled: 0 }, new Date('2027-03-08T14:05:00Z')), null)
  assert.deepEqual(duePeriod({ ...weekly, kind: 'monthly', weekday: null, month_day: 1 }, new Date('2027-03-01T15:05:00Z')), { from: '2027-02-01', to: '2027-02-28' })
})

test('reports go out by themselves, once each, name nobody, and retry what failed', async () => {
  const { ana, head, env, raw, count, exec } = await scoutingTeam({ RESEND_API_KEY: 'test' })
  await person(ana, ['builder', 'prospect'], { name: 'Maya Secret', source: 'Quiet tip' })
  const put = (recipients: object[]) => head.put('/reports/schedules/weekly', { version: 1, enabled: true, weekday: 1, localHour: 9, nextNote: 'Great week', recipients })
  assert.equal((await put([{ email: 'plain@proto.test', edition: 'board' }])).status, 422)
  assert.equal((await put([{ email: 'board@proto.test', edition: 'scouts' }])).status, 422)
  assert.equal((await ana.put('/reports/schedules/weekly', { version: 1, enabled: true, weekday: 1, localHour: 9, recipients: [] })).status, 403)
  ok(await put([{ email: 'ana@proto.test', edition: 'scouts' }, { email: 'board@proto.test', edition: 'board' }]))
  exec("UPDATE report_schedules SET updated_at = '2026-01-01 00:00:00'; UPDATE scout_history SET occurred_on = '2027-03-02'")

  const sent: { to: string; key: string; text: string }[] = []
  let failFor = 'board@proto.test'
  const real = globalThis.fetch
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body))
    if (body.to[0] === failFor) return new Response('no', { status: 422 })
    sent.push({ to: body.to[0], key: (init.headers as Record<string, string>)['Idempotency-Key'], text: body.text })
    return new Response('{}')
  }) as typeof fetch
  try {
    const at = (time: string) => hourly(env, new Date(time))
    await Promise.all([at('2027-03-08T14:05:00Z'), at('2027-03-08T14:05:00Z')])
    await at('2027-03-08T14:06:00Z')
    assert.equal(count('SELECT COUNT(*) FROM report_runs'), 1)
    assert.deepEqual(sent.map((mail) => mail.to), ['ana@proto.test'])
    failFor = ''
    await at('2027-03-08T16:05:00Z')
    await at('2027-03-08T17:05:00Z')
  } finally {
    globalThis.fetch = real
  }
  assert.deepEqual(sent.map((mail) => mail.to), ['ana@proto.test', 'board@proto.test'])
  const [scouts, board] = sent
  for (const mail of sent) {
    assert.doesNotMatch(mail.text, /Maya|Quiet tip/)
    assert.match(mail.text, /Great week/)
    assert.match(mail.text, /on the list for Proto scouting reports/)
  }
  assert.match(scouts.text, /Builders discovered: 1\b/)
  assert.match(scouts.text, /Your numbers/)
  assert.match(board.text, /Builders discovered: Fewer than 5/)
  assert.doesNotMatch(board.text, /Your numbers|ana@/)
  assert.equal((raw.prepare('SELECT status FROM report_runs').get() as { status: string }).status, 'sent')
  // Said once.
  assert.equal(count("SELECT COUNT(*) FROM report_schedules WHERE next_note <> ''"), 0)
})

test('a reminder comes once per due date', async () => {
  const { ana, env } = await scoutingTeam()
  ok(await ana.post('/tasks', { title: 'Call Sam', dueOn: today }), 201)
  const noon = new Date(`${today}T17:00:00Z`)
  await hourly(env, noon)
  await hourly(env, noon)
  assert.deepEqual(ok(await ana.get('/notifications')).items.map((item: { title: string }) => item.title), ['Call Sam'])
})

// ---- Identity, deletion and the rest of the portal ------------------------------------------------------------

test('someone with no email works across the portal, and nobody makes one up', async () => {
  const { ana, plain } = await scoutingTeam()
  const maya = await person(ana)
  const seen = ok(await plain.get(`/api/admin/people/c${maya.id}`)).item
  assert.equal(seen.email, '')
  assert.equal(ok(await plain.get('/api/admin/contacts')).items.find((entry: { id: number }) => entry.id === maya.id).email, '')
  assert.equal((await plain.post('/api/admin/asks', { to: { contactId: maya.id }, request: 'Hello there', followUpDays: 0 })).status, 422)
  await person(ana)
  // Two people without an email aren't the same person.
  assert.equal(ok(await ana.get('/people')).total, 2)
})

test('the same person isn’t added twice', async () => {
  const { ana, ben } = await scoutingTeam()
  const maya = await person(ana, ['builder'], { name: 'Maya B', email: 'maya@bu.edu' })
  assert.equal((await ben.post('/people', { name: 'M', email: 'MAYA@bu.edu', tracks: ['builder'] })).body.issues.duplicate, `c${maya.id}`)
  assert.equal((await ben.post('/people', { name: 'maya b', tracks: ['builder'] })).body.issues.possible, `c${maya.id}`)
  assert.equal(ok(await ben.post('/people', { personKey: `c${maya.id}`, tracks: ['builder'] })).existing, true)
})

test('deleting someone for good is an admin’s, takes everything private, and keeps past totals', async () => {
  const { ana, plain, head, admin, count, event } = await scoutingTeam()
  const maya = await person(ana, ['builder', 'prospect'], { name: 'Maya B', email: 'maya@bu.edu' })
  ok(await ana.post(`/tracks/${maya.prospect.id}/conversations`, { kind: 'call', happenedOn: today, body: 'x' }), 201)
  const night = event('Night 1', day(0))
  ok(await ana.post('/engagement', { eventId: night, contactId: maya.id, status: 'attended', evidence: 'x' }), 201)
  for (const who of [plain, ana, head]) {
    assert.equal((await who.del(`/api/admin/people/c${maya.id}`)).status, 403)
    assert.equal((await who.del(`/api/admin/contacts/${maya.id}`)).status, 403)
    assert.equal((await who.post(`/people/${maya.id}/erase`, { confirmName: 'Maya B' })).status, 403)
  }
  assert.equal((await admin.del(`/api/admin/content/events/${night}`)).status, 409)
  const cards = async () => ok(await head.get(`/targets?month=${month}`)).items.map((card: { actual: number }) => card.actual)
  const before = await cards()
  assert.equal((await admin.post(`/people/${maya.id}/erase`, { confirmName: 'Maya' })).status, 409)
  ok(await admin.post(`/people/${maya.id}/erase`, { confirmName: 'Maya B' }))
  assert.deepEqual(await cards(), before)
  for (const table of ['contacts', 'scout_profiles', 'scout_tracks', 'scout_conversations', 'event_participation']) assert.equal(count(`SELECT COUNT(*) FROM ${table}`), 0, table)
})

test('the Head can delete one track; the person and their other track stay', async () => {
  const { ana, head } = await scoutingTeam()
  const maya = await person(ana, ['builder', 'prospect'])
  assert.equal((await ana.del(`/tracks/${maya.prospect.id}`, { confirmName: maya.name })).status, 403)
  ok(await head.del(`/tracks/${maya.prospect.id}`, { confirmName: maya.name }), 204)
  const { item } = ok(await ana.get(`/people/${maya.id}`))
  assert.ok(item.builder && !item.prospect)
})

test('merging two records of one person keeps their strongest attendance and one of each event', async () => {
  const { ana, admin, event, count } = await scoutingTeam()
  const [keep, drop] = [await person(ana, ['builder']), await person(ana, ['prospect'], { email: 'maya@bu.edu' })]
  const [one, two] = [event('Night 1', day(-3)), event('Night 2', day(-2))]
  ok(await ana.post('/engagement', { eventId: one, contactId: keep.id, status: 'registered' }), 201)
  ok(await ana.post('/engagement', { eventId: one, contactId: drop.id, status: 'attended', evidence: 'Seen' }), 201)
  ok(await ana.post('/engagement', { eventId: two, contactId: drop.id, status: 'attended', evidence: 'Seen' }), 201)
  const merge = { keepContactId: keep.id, mergeContactId: drop.id }
  assert.equal((await ana.post('/people/merge', { ...merge, preview: false })).status, 403)
  assert.deepEqual(ok(await admin.post('/people/merge', merge)).conflicts, [])
  ok(await admin.post('/people/merge', { ...merge, preview: false }))
  const { item } = ok(await ana.get(`/people/${keep.id}`))
  assert.ok(item.builder && item.prospect)
  assert.equal(item.identity.email, 'maya@bu.edu')
  assert.deepEqual(item.engagement.map((row: { status: string }) => row.status), ['attended', 'attended'])
  assert.equal(count('SELECT COUNT(*) FROM contacts'), 1)
})

test('campus: an org is reused, one relationship each, several scouts, and unscouted people stay ordinary', async () => {
  const { ana, ben, raw, count } = await scoutingTeam()
  raw.prepare("INSERT INTO orgs (name, kind, created_by) VALUES ('Robotics Society', 'campus', 'x')").run()
  const { item } = ok(await ana.post('/campus', { kind: 'organization', title: 'robotics society' }), 201)
  assert.equal(count('SELECT COUNT(*) FROM orgs'), 1)
  assert.equal((await ben.post('/campus', { kind: 'organization', orgId: item.orgId })).status, 409)
  const maya = await person(ana)
  const joint = ok(await ana.post('/campus', { kind: 'collaboration', title: 'Joint night', nextStep: 'Book a room' }), 201).item
  for (const link of [{ orgId: item.orgId }, { personKey: `c${maya.id}`, part: 'Builder' }, { scoutEmail: 'ben@proto.test' }]) ok(await ana.post(`/campus/${joint.id}/links`, link), 201)
  assert.equal(ok(await ben.patch(`/campus/${joint.id}`, { version: 1, stage: 'connected' })).item.stage, 'connected')
  assert.deepEqual(ok(await ana.get(`/campus/${item.id}`)).item.collaborations, [{ id: joint.id, title: 'Joint night' }])
  assert.equal((await ben.patch(`/campus/${item.id}`, { version: 1, stage: 'talking' })).status, 403)
})
