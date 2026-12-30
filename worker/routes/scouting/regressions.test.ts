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

const WIN = { kind: 'Hackathon', project: 'Lamp Post', blurb: '', event: 'HackMIT', date: '', placement: '1st', track: '', photo: '', gallery: [], description: '', stack: [], github: '', devpost: '', funding: '', nextSteps: '', position: 0, placeholder: false, published: false }

/** A win on the site, everyone's consent recorded on the Wins page, which only takes a name. */
async function liveWin({ ana, ben, admin }: Awaited<ReturnType<typeof scoutingTeam>>, names: string[]) {
  const win = { ...WIN, team: names.map((name) => ({ name, href: '' })) }
  const { id } = ok(await admin.post('/api/admin/content/wins', win), 201).item
  for (const name of names) ok(await ana.put(`/wins/${id}/consents`, { name, status: 'given', evidence: 'Texted back yes' }))
  ok(await ben.post(`/wins/${id}/approvals`, { version: 0, as: 'scout', give: true }))
  ok(await admin.post(`/wins/${id}/approvals`, { version: 0, as: 'admin', give: true }))
  ok(await admin.put(`/api/admin/content/wins/${id}`, { ...win, published: true }))
  return id as number
}

test('erasing someone takes them off a win and content that only had their name typed in', async () => {
  const app = await scoutingTeam()
  const { ana, admin, reviewer, raw, count } = app
  const maya = await person(ana, ['builder'], { name: 'Maya Brooks' })
  const id = await liveWin(app, ['maya brooks', 'Leo Park'])
  const { item } = ok(await ana.post('/content', { kind: 'copy', title: 'Demo', channel: 'instagram' }), 201)
  ok(await reviewer.put(`/content/${item.id}/consents`, { personName: 'Maya Brooks', channel: 'instagram', status: 'given', evidence: 'Email' }))
  const { mentions } = ok(await admin.post(`/people/${maya.id}/erase`, { confirmName: 'Maya Brooks' }))
  assert.deepEqual(mentions, [])
  const win = raw.prepare('SELECT published, team FROM wins WHERE id = ?').get(id) as { published: number; team: string }
  assert.deepEqual([win.published, JSON.parse(win.team).map((entry: { name: string }) => entry.name)], [0, ['Leo Park']])
  assert.deepEqual(raw.prepare('SELECT person_name AS name FROM win_consents WHERE win_id = ?').all(id).map((row) => (row as { name: string }).name), ['Leo Park'])
  assert.equal(count("SELECT COUNT(*) FROM content_consents WHERE person_name LIKE 'maya%' OR evidence <> ''"), 0)
})

test('a name two people share stays on the win, and whoever erases one of them is told where', async () => {
  const app = await scoutingTeam()
  const { ana, admin, count } = app
  const maya = await person(ana, ['builder'], { name: 'Maya Brooks' })
  await person(ana, ['builder'], { name: 'Maya Brooks', confirmNew: true })
  const id = await liveWin(app, ['Maya Brooks'])
  const { mentions } = ok(await admin.post(`/people/${maya.id}/erase`, { confirmName: 'Maya Brooks' }))
  assert.deepEqual(mentions, [{ where: 'Win', id }])
  assert.equal(count('SELECT published FROM wins WHERE id = ?', id), 1)
})

const MEMBER = `INSERT INTO members (id, name, email, year, track, unsubscribe_token) VALUES (7, 'Maya Brooks', 'maya@bu.edu', 'Junior', 'Founder', 't')`

test('deleting a member takes them off their wins, with or without a contact', async () => {
  for (const tracked of [true, false]) {
    const app = await scoutingTeam()
    app.exec(MEMBER)
    if (tracked) ok(await app.ana.post('/people', { personKey: 'm7', tracks: ['builder'] }), 201)
    const id = await liveWin(app, ['Maya Brooks', 'Leo Park'])
    assert.equal((await app.admin.del('/api/admin/members/7')).status, 204)
    assert.deepEqual([app.count('SELECT published FROM wins WHERE id = ?', id), app.count("SELECT COUNT(*) FROM wins WHERE team LIKE '%Maya%'"), app.count("SELECT COUNT(*) FROM win_consents WHERE person_name = 'Maya Brooks'")], [0, 0, 0])
  }
})

test('deleting a member that fails part way leaves everything as it was', async () => {
  const { ana, admin, exec, count } = await scoutingTeam()
  exec(MEMBER)
  ok(await ana.post('/people', { personKey: 'm7', tracks: ['builder'] }), 201)
  const held = () => [count('SELECT COUNT(*) FROM members WHERE id = 7'), count('SELECT COUNT(*) FROM scout_tracks'), count('SELECT COUNT(*) FROM contacts WHERE member_id = 7')]
  exec("CREATE TRIGGER stuck BEFORE DELETE ON members BEGIN SELECT RAISE(ABORT, 'stuck'); END")
  assert.equal((await admin.del('/api/admin/members/7')).status, 500)
  assert.deepEqual(held(), [1, 1, 1])
  exec('DROP TRIGGER stuck')
  assert.equal((await admin.del('/api/admin/members/7')).status, 204)
  assert.deepEqual(held(), [0, 0, 0])
  assert.equal((await admin.del('/api/admin/members/7')).status, 404)
})

test('adding a second track for a teammate offers them that one, not the one you already had', async () => {
  const { ana, raw } = await scoutingTeam()
  const maya = await person(ana, ['builder'])
  ok(await ana.post('/people', { personKey: `c${maya.id}`, tracks: ['prospect'], ownerEmail: 'ben@proto.test' }), 201)
  const offered = raw.prepare("SELECT t.kind FROM scout_requests r JOIN scout_tracks t ON t.id = r.track_id WHERE r.status NOT IN ('accepted', 'expired')").all()
  assert.deepEqual(offered.map((row) => (row as { kind: string }).kind), ['prospect'])
})

test('a member linked to a contact with another address is one person in People, with both addresses’ history', async () => {
  const { ana, admin, exec } = await scoutingTeam()
  exec(MEMBER)
  const maya = await person(ana, ['builder'], { name: 'Maya B', email: 'maya@gmail.com' })
  exec(`UPDATE contacts SET member_id = 7 WHERE id = ${maya.id};
    INSERT INTO fund_interest (name, email, year, target, spend, amount) VALUES ('Maya', 'maya@gmail.com', 'Junior', 'Hack', 'Parts', '$50');
    INSERT INTO mail_threads (id, subject, token) VALUES (1, 'Hello', 'a');
    INSERT INTO mail_messages (id, thread_id, direction, kind, from_email, to_addrs, cc_addrs, status) VALUES (1, 1, 'in', 'message', 'maya@gmail.com', '[]', '[]', 'received')`)
  for (const q of ['maya', 'maya@gmail.com']) assert.deepEqual(ok(await admin.get(`/api/admin/people?q=${q}`)).items.map((row: { key: string }) => row.key), ['m7'])
  const { item } = ok(await admin.get(`/api/admin/people/c${maya.id}`))
  assert.equal(item.key, 'm7')
  const kinds = item.timeline.map((entry: { kind: string }) => entry.kind)
  assert.ok(kinds.includes('fund') && kinds.includes('email'), kinds.join())
})

test('an event whose check-in was only opened can be deleted; one with anything recorded can’t', async () => {
  const { community, admin, event, count } = await scoutingTeam()
  const path = (id: number) => `/api/admin/content/events/${id}`
  const [opened, counted, attended] = [event('Opened', day(0)), event('Counted', day(0)), event('Attended', day(0))]
  const open = (id: number, headcount: number | null) => community.put(`/events/${id}/checkin`, { formUrl: '', headcount, helpers: [], closed: false })
  for (const id of [opened, attended]) ok(await open(id, null))
  ok(await open(counted, 12))
  ok(await community.post(`/events/${attended}/walk-ins`, { name: 'Sam', email: '', evidence: 'Saw them' }), 201)
  assert.deepEqual(await Promise.all([opened, counted, attended].map(async (id) => (await admin.del(path(id))).status)), [204, 409, 409])
  assert.equal(count('SELECT COUNT(*) FROM event_checkins'), 2)
  assert.equal((await admin.del(path(opened))).status, 404)
})

test('erasing an address with an underscore leaves one that only looks like it', async () => {
  const { ana, admin, exec, raw } = await scoutingTeam()
  const long = `jo_${'x'.repeat(50)}@bu.edu`
  const maya = await person(ana, ['builder'], { name: 'Jo', email: long })
  exec(`INSERT INTO mail_threads (id, subject, token) VALUES (1, 'x', 'a');
    INSERT INTO mail_messages (id, thread_id, direction, kind, from_email, to_addrs, cc_addrs, status) VALUES
      (1, 1, 'out', 'message', 'hello@proto.boston', '["Jo <${long}>"]', '[]', 'sent'), (2, 1, 'out', 'message', 'hello@proto.boston', '["Joe <${long.replace('_', 'e')}>"]', '[]', 'sent')`)
  ok(await admin.post(`/people/${maya.id}/erase`, { confirmName: 'Jo' }))
  assert.deepEqual(raw.prepare('SELECT id FROM mail_messages').all().map((row) => (row as { id: number }).id), [2])
})
