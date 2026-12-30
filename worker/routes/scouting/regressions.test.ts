import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hourly } from '../../lib/scouting/jobs.ts'
import { day, month, ok, person, scoutingTeam } from '../../test/scouting.ts'

// Bugs found in review, each with the thing that would bring it back.

test('emptying a target takes it away, and a scout can take back what they asked for', async () => {
  const { head, ana, raw } = await scoutingTeam()
  const card = async (scout = '') => ok(await head.get(`/targets?month=${month}${scout}`)).items.find((row: { metric: string }) => row.metric === 'conversations')
  ok(await head.put('/targets', { month, scoutEmail: null, targets: { conversations: 16, builders_discovered: 5 } }), 204)
  assert.equal((await card()).target, 16)
  ok(await head.put('/targets', { month, scoutEmail: null, targets: { conversations: null, builders_discovered: 5 } }), 204)
  assert.equal((await card()).target, null)
  const own = { month, scoutEmail: 'ana@proto.test' }
  ok(await head.put('/targets', { ...own, targets: { conversations: 8 } }), 204)
  ok(await ana.put('/targets', { ...own, targets: { conversations: 4 } }), 204)
  // Hers to withdraw; the Head's number isn't hers to remove.
  ok(await ana.put('/targets', { ...own, targets: { conversations: null } }), 204)
  ok(await ana.put('/targets', { ...own, targets: { conversations: null } }), 204)
  assert.deepEqual([(await card('&scout=ana@proto.test')).target, (await card('&scout=ana@proto.test')).proposed], [8, null])
  ok(await ana.put('/targets', { ...own, targets: { connections_made: 3 } }), 204)
  ok(await ana.put('/targets', { ...own, targets: { connections_made: null } }), 204)
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM scout_targets WHERE metric = 'connections_made'").get()!.n, 0)
})

test('a report waiting to retry one address doesn’t hold up the other report', async () => {
  const { admin, env, raw, exec } = await scoutingTeam({ RESEND_API_KEY: 'test' })
  const base = { version: 1, enabled: true, localHour: 9 }
  ok(await admin.put('/reports/schedules/weekly', { ...base, weekday: 5, recipients: [{ email: 'ana@proto.test', edition: 'board' }] }))
  ok(await admin.put('/reports/schedules/monthly', { ...base, monthDay: 1, recipients: [{ email: 'board@proto.test', edition: 'board' }] }))
  exec("UPDATE report_schedules SET updated_at = '2026-01-01 00:00:00'")
  const real = globalThis.fetch
  globalThis.fetch = (async (_url: string, init: RequestInit) => (String(init.body).includes('ana@proto.test') ? new Response('{}', { status: 422 }) : new Response('{}'))) as typeof fetch
  try {
    // January 1st, 2027 is a Friday: both are due.
    await hourly(env, new Date('2027-01-01T15:17:00Z'))
    await hourly(env, new Date('2027-01-01T16:17:00Z'))
    const status = (email: string) => (raw.prepare('SELECT status FROM report_deliveries WHERE email = ?').get(email) as { status: string } | undefined)?.status
    assert.deepEqual([status('board@proto.test'), status('ana@proto.test')], ['accepted', 'pending'])
    // The refused one still gets its other tries.
    await hourly(env, new Date('2027-01-01T17:17:00Z'))
    assert.equal((raw.prepare("SELECT attempts FROM report_deliveries WHERE email = 'ana@proto.test'").get() as { attempts: number }).attempts, 2)
  } finally {
    globalThis.fetch = real
  }
})

test('a report with nobody left on it isn’t called sent', async () => {
  const { admin, env, exec, count } = await scoutingTeam({ RESEND_API_KEY: 'test' })
  ok(await admin.put('/reports/schedules/weekly', { version: 1, enabled: true, weekday: 1, localHour: 9, recipients: [{ email: 'board@proto.test', edition: 'board' }] }))
  exec("UPDATE report_schedules SET updated_at = '2026-01-01 00:00:00'; DELETE FROM admins WHERE email = 'board@proto.test'")
  await hourly(env, new Date('2027-03-08T14:17:00Z'))
  assert.equal(count("SELECT COUNT(*) FROM report_runs WHERE status = 'stopped'"), 1)
})

test('one answer with only a name counts once, by script and by sheet; a second person of that name is asked about', async () => {
  const { community, event, request, raw, count } = await scoutingTeam({ CHECKIN_HOOK_SECRET: 's' })
  const night = event('Night', day(-1))
  ok(await community.put(`/events/${night}/checkin`, {}))
  const { code } = raw.prepare('SELECT code FROM event_checkins').get() as { code: string }
  const hook = await request('/api/scouting/checkin', { method: 'POST', headers: { Authorization: 'Bearer s', 'Content-Type': 'application/json' }, body: JSON.stringify({ code, responseId: 'r1', name: 'Sam Ito', email: '', submittedAt: `${day(-1)}T23:30:00.400Z` }) })
  assert.equal(hook.status, 200)
  const rows = [{ externalId: 'c1', name: 'sam ito', email: '', at: `${day(-1)} 23:30:00` }, { externalId: 'c2', name: 'Sam Ito', email: '', at: `${day(-1)} 23:50:00` }, { externalId: 'c3', name: 'Ola Berg', email: '', at: `${day(-1)} 23:31:00` }, { externalId: 'c4', name: 'Ola Berg', email: '', at: `${day(-1)} 23:45:00` }]
  const run = async (preview: boolean) => ok(await community.post(`/events/${night}/import`, { source: 'google_form', preview, rows })).result
  const seen = await run(true)
  assert.deepEqual([seen.already, seen.walkIns, seen.unclear], [1, 1, 2])
  const saved = await run(false)
  assert.deepEqual([saved.already, saved.walkIns, saved.unclear], [1, 1, 2])
  assert.equal((await run(false)).already, 4)
  assert.equal(count("SELECT COUNT(*) FROM event_participation WHERE attendance = 'attended'"), 2)
  assert.equal(ok(await community.get(`/events/${night}/checkin`)).item.unclear.length, 2)
})

test('pausing something archived by hand leaves it in the archive; only reopening a closed one brings it back', async () => {
  const { ana } = await scoutingTeam()
  const maya = await person(ana)
  const patch = async (body: object) => {
    const { item } = ok(await ana.get(`/people/${maya.id}`))
    return ok(await ana.patch(`/tracks/${maya.builder.id}`, { version: item.builder.version, ...body })).item.builder
  }
  await patch({ archived: true })
  assert.deepEqual([(await patch({ state: 'paused' })).archived, (await patch({ state: 'active' })).archived], [true, true])
  assert.equal((await patch({ archived: false })).archived, false)
  assert.equal((await patch({ state: 'closed', closeReason: 'other' })).archived, true)
  assert.equal((await patch({ state: 'active' })).archived, false)
  const { item: club } = ok(await ana.post('/campus', { kind: 'collaboration', title: 'Joint night' }), 201)
  const put = async (version: number, body: object) => ok(await ana.patch(`/campus/${club.id}`, { version, ...body })).item
  assert.equal((await put(1, { archived: true })).archived, true)
  assert.equal((await put(2, { state: 'paused' })).archived, true)
})

test('closing or archiving a record ends a handoff nobody has answered', async () => {
  const { ana, ben, count } = await scoutingTeam()
  const maya = await person(ana)
  const { item } = ok(await ana.post('/requests', { type: 'handoff', title: 'Take on Maya', to: 'ben@proto.test', record: { kind: 'track', id: maya.builder.id } }), 201)
  ok(await ana.patch(`/tracks/${maya.builder.id}`, { version: 1, state: 'closed', closeReason: 'inactive' }))
  assert.equal(count("SELECT COUNT(*) FROM scout_requests WHERE status = 'expired'"), 1)
  assert.notEqual((await ben.post(`/requests/${item.id}/status`, { version: item.version + 1, status: 'accepted' })).status, 200)
  assert.equal(count("SELECT COUNT(*) FROM scout_tracks WHERE owner_email = 'ana@proto.test'"), 1)
})

test('what an opportunity needs follows today’s policy until it’s under way', async () => {
  const { ana, admin } = await scoutingTeam()
  const maya = await person(ana)
  const { item } = ok(await ana.post('/opportunities', { trackId: maya.builder.id, type: 'mentorship', title: 'Mentor' }), 201)
  assert.equal(item.reviewRequired, false)
  const { settings } = ok(await admin.get('/settings'))
  ok(await admin.put('/settings/opportunities', { version: 0, value: { ...settings.opportunities, mentorship: { review: true, approvers: ['head'] } } }), 204)
  assert.equal(ok(await ana.get(`/opportunities/${item.id}`)).item.reviewRequired, true)
})

test('an approved nomination waits with whoever can move it, not with a publisher who can’t', async () => {
  const { ana, reviewer, publisher, head } = await scoutingTeam()
  const { item } = ok(await ana.post('/content', { kind: 'win_nomination', title: 'Best Hack', channel: 'wins_wall' }), 201)
  ok(await reviewer.post(`/content/${item.id}/step`, { step: 'approve', version: 1, consentNeeded: false }))
  const queue = ok(await head.get('/dashboard')).dashboard.queue.filter((row: { kind: string }) => row.kind === 'content')
  assert.deepEqual(queue.map((row: { detail: string }) => row.detail), ['Approved: add it to Wins'])
  assert.ok(!ok(await publisher.get(`/content/${item.id}`)).item.steps.includes('publish'))
})

test('only an admin is offered the admin’s approval to take back', async () => {
  const { ana, admin } = await scoutingTeam()
  const made = ok(await admin.post('/api/admin/content/wins', { kind: 'Hackathon', project: 'Lamp Post', blurb: '', event: 'x', date: '', placement: 'x', track: '', team: [], photo: '', gallery: [], description: '', stack: [], github: '', devpost: '', funding: '', nextSteps: '', position: 0, placeholder: false, published: false }), 201).item.id
  assert.deepEqual([ok(await ana.get(`/wins/${made}`)).item.can.final, ok(await admin.get(`/wins/${made}`)).item.can.final], [false, true])
})
