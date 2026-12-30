import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hourly } from '../../lib/scouting/jobs.ts'
import { day, ok, person, scoutingTeam } from '../../test/scouting.ts'

// Email limits, how long things are kept, who can get in, and a copy of what's held.

/** Stand in for the email service, answering each request with `reply`. */
async function mail<T>(reply: (to: string) => Response, work: (sent: { to: string; subject: string; text: string; key: string }[]) => Promise<T>): Promise<T> {
  const sent: { to: string; subject: string; text: string; key: string }[] = []
  const real = globalThis.fetch
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body))
    const answer = reply(body.to[0])
    if (answer.ok) sent.push({ to: body.to[0], subject: body.subject, text: body.text, key: (init.headers as Record<string, string>)['Idempotency-Key'] })
    return answer
  }) as typeof fetch
  try {
    return await work(sent)
  } finally {
    globalThis.fetch = real
  }
}
const yes = () => new Response('{}')

async function weekly(people: number, daily = 30) {
  const app = await scoutingTeam({ RESEND_API_KEY: 'test' })
  const recipients: { email: string; edition: string }[] = []
  for (let n = 0; n < people; n++) {
    await app.as(`b${n}@proto.test`, { level: 'board' })
    recipients.push({ email: `b${n}@proto.test`, edition: 'board' })
  }
  ok(await app.admin.put('/settings/reports', { version: 0, value: { dailyEmails: daily } }), 204)
  const save = () => app.head.put('/reports/schedules/weekly', { version: 1, enabled: true, weekday: 1, localHour: 9, recipients })
  const at = (time: string) => hourly(app.env, new Date(time))
  return { ...app, save, at, ready: () => app.exec("UPDATE report_schedules SET updated_at = '2026-01-01 00:00:00'") }
}

test('a report goes out ten an hour, stops at the day’s limit, and finishes the next day without repeats', async () => {
  const { save, at, ready, count } = await weekly(25, 25)
  ok(await save())
  ready()
  await mail(yes, async (sent) => {
    for (const hour of ['14', '15', '16']) await at(`2027-03-08T${hour}:17:00Z`)
    assert.equal(sent.length, 25)
    assert.equal(count("SELECT COUNT(*) FROM report_runs WHERE status = 'sent'"), 1)
    await at('2027-03-08T17:17:00Z')
    assert.equal(new Set(sent.map((entry) => entry.key)).size, 25)
  })
})

test('list emails sent that day come off what reports may use', async () => {
  const { save, at, ready, exec, count } = await weekly(12)
  ok(await save())
  ready()
  exec("INSERT INTO email_campaigns (subject, body, audience, sent_count, status, sent_by, created_at) VALUES ('x', 'x', '{}', 80, 'sent', 'x', '2027-03-08 10:00:00')")
  await mail(yes, async (sent) => {
    await at('2027-03-08T14:17:00Z')
    await at('2027-03-08T15:17:00Z')
    assert.equal(sent.length, 5)
    await at('2027-03-09T14:17:00Z')
    assert.equal(sent.length, 12)
  })
  assert.equal(count('SELECT COUNT(*) FROM report_runs'), 1)
})

test('a used-up quota waits for tomorrow and costs nobody a try; a report that can’t finish gives up', async () => {
  const { save, at, ready, count } = await weekly(3)
  ok(await save())
  ready()
  let asked = 0
  const full = () => (asked++, new Response('{"name":"daily_quota_exceeded"}', { status: 429 }))
  await mail(full, async () => {
    await at('2027-03-08T14:17:00Z')
    await at('2027-03-08T15:17:00Z')
    assert.equal(asked, 1)
    assert.equal(count('SELECT SUM(attempts) FROM report_deliveries'), 0)
    await at('2027-03-09T14:17:00Z')
    assert.equal(asked, 2)
  })
  await mail(yes, async (sent) => {
    // The run was made "now", so a week on from now it's too old to send.
    await at(new Date(Date.now() + 400 * 86_400_000).toISOString())
    assert.equal(sent.length, 0)
  })
  assert.equal(count("SELECT COUNT(*) FROM report_deliveries WHERE error_code = 'too_late'"), 3)
})

test('nobody can put more people on a report than may be emailed in a day', async () => {
  const { save, head } = await weekly(6, 5)
  assert.equal((await save()).status, 422)
  assert.equal((await head.put('/settings/reports', { version: 1, value: { dailyEmails: 80 } })).status, 403)
})

test('a test report goes to whoever asked, five times a day at most', async () => {
  const { head, ana, count } = await scoutingTeam({ RESEND_API_KEY: 'test' })
  assert.equal((await ana.post('/reports/test', { kind: 'weekly', edition: 'board' })).status, 403)
  await mail(yes, async (sent) => {
    const tries = await Promise.all(Array.from({ length: 8 }, () => head.post('/reports/test', { kind: 'monthly', edition: 'board' })))
    assert.deepEqual([tries.filter((reply) => reply.status === 200).length, tries.filter((reply) => reply.status === 429).length], [5, 3])
    assert.ok(sent.every((entry) => entry.to === 'head@proto.test' && entry.subject.startsWith('[Test] ')))
    assert.equal(sent.length, 5)
  })
  assert.equal(count('SELECT COUNT(*) FROM report_runs'), 0)
})

test('a year after an event, who came goes and its numbers stay; archived records and notes stay put', async () => {
  const { ana, head, admin, community, env, count, event, raw, exec } = await scoutingTeam()
  const [old, recent] = [event('Long ago', '2020-03-05'), event('Lately', day(-20))]
  const [maya, leo] = [await person(ana, ['builder'], { name: 'Maya B', email: 'maya@bu.edu' }), await person(ana, ['builder'], { name: 'Leo M' })]
  for (const night of [old, recent]) ok(await community.post('/engagement', { eventId: night, contactId: maya.id, status: 'attended', evidence: 'door' }), 201)
  ok(await ana.post('/engagement', { eventId: old, contactId: leo.id, status: 'registered' }), 201)
  ok(await community.put(`/events/${old}/checkin`, {}))
  ok(await community.post(`/events/${old}/walk-ins`, { name: 'Passing Guest', email: 'guest@bu.edu', evidence: 'door' }), 201)
  ok(await community.post(`/events/${old}/import`, { source: 'google_form', preview: false, rows: [{ externalId: 'a1', name: 'Late Answer', email: 'late@bu.edu', at: '2020-03-05 23:30:00' }] }))
  ok(await ana.post(`/tracks/${leo.builder.id}/conversations`, { kind: 'call', happenedOn: '2020-01-01', body: 'Old words' }), 201)
  ok(await ana.patch(`/tracks/${leo.builder.id}`, { version: 1, state: 'closed', closeReason: 'inactive' }))
  exec(`UPDATE scout_tracks SET archived_at = '2020-01-01 00:00:00' WHERE id = ${leo.builder.id}`)
  const totals = async (id: number) => ok(await community.get(`/events/${id}/checkin`)).item.totals
  ok(await community.put(`/events/${recent}/checkin`, {}))
  const scoreOf = async (month: string) => ok(await head.get(`/targets?month=${month}&scout=ana@proto.test`)).items.map((row: { metric: string; actual: number }) => [row.metric, row.actual])
  const months = ['2020-03', day(-20).slice(0, 7)]
  const before = [await totals(old), await totals(recent), await scoreOf(months[0]), await scoreOf(months[1]), ok(await head.get('/dashboard?view=team')).dashboard.outcomes]
  assert.deepEqual([before[0].attended, before[0].registered, before[1].returning], [3, 1, 1])

  // On by default for events, and only for them.
  assert.equal((await head.get('/retention')).status, 403)
  const { item } = ok(await admin.get('/retention'))
  assert.deepEqual([item.settings, item.due], [{ automatic: true, checkinMonths: 12, archivedMonths: 0, notesMonths: 0 }, { archived: 0, notes: 0, events: 1 }])
  await hourly(env, new Date(`${day(0)}T18:17:00Z`))
  assert.equal(count('SELECT COUNT(*) FROM event_participation WHERE event_id = ?', old), 4)
  await hourly(env, new Date(`${day(0)}T07:17:00Z`))
  assert.equal(count('SELECT (SELECT COUNT(*) FROM event_participation WHERE event_id = ?1) + (SELECT COUNT(*) FROM event_import_rows WHERE event_id = ?1)', old), 0)
  for (const table of ['event_participation', 'event_import_rows', 'event_attendance_totals', 'scout_metric_adjustments']) assert.doesNotMatch(JSON.stringify(raw.prepare(`SELECT * FROM ${table}`).all()), /Passing|guest@|Late|late@/, table)
  assert.equal(count('SELECT COUNT(*) FROM event_participation WHERE event_id = ?', recent), 1)

  // Every number is what it was, and coming back still counts as coming back.
  const after = [await totals(old), await totals(recent), await scoreOf(months[0]), await scoreOf(months[1]), ok(await head.get('/dashboard?view=team')).dashboard.outcomes]
  before[0].unidentified = 0
  assert.deepEqual(after, before)
  // Nothing goes back on it to be counted twice, and it can't be deleted from under its totals.
  assert.equal((await community.post(`/events/${old}/import`, { source: 'google_form', preview: false, rows: [{ externalId: 'a1', name: 'Late Answer', email: 'late@bu.edu', at: '2020-03-05 23:30:00' }] })).status, 409)
  assert.equal((await community.post('/engagement', { eventId: old, contactId: maya.id, status: 'attended', evidence: 'again' })).status, 409)
  assert.equal((await admin.del(`/api/admin/content/events/${old}`)).status, 409)

  // The archive and its notes have no end until an admin gives them one.
  assert.equal(count('SELECT COUNT(*) FROM scout_tracks WHERE archived_at IS NOT NULL'), 1)
  assert.equal(count("SELECT COUNT(*) FROM scout_conversations WHERE body = 'Old words'"), 1)
  ok(await admin.put('/settings/retention', { version: 0, value: { ...item.settings, automatic: false, archivedMonths: 24, notesMonths: 24 } }), 204)
  await hourly(env, new Date(`${day(0)}T07:17:00Z`))
  assert.deepEqual(ok(await admin.get('/retention')).item.due, { archived: 1, notes: 1, events: 0 })
  assert.deepEqual(ok(await admin.post('/retention/clear')).item.due, { archived: 0, notes: 0, events: 0 })
  assert.equal(count("SELECT COUNT(*) FROM contacts WHERE name = 'Leo M'"), 1)
})

test('closing a record archives it whole: out of the work, kept for its scouts, and back when reopened', async () => {
  const { ana, ben, head, admin, env, event, community, count } = await scoutingTeam()
  const maya = await person(ana, ['prospect'], { name: 'Maya B', nextStep: 'Call her', nextDue: day(-1) })
  ok(await head.patch(`/tracks/${maya.prospect.id}`, { version: 1, visibility: 'restricted' }))
  ok(await ana.post(`/tracks/${maya.prospect.id}/conversations`, { kind: 'call', happenedOn: day(-1), body: 'Wants a mentor' }), 201)
  ok(await community.post('/engagement', { eventId: event('Night', day(-1)), contactId: maya.id, status: 'attended', evidence: 'door' }), 201)
  ok(await ana.patch(`/tracks/${maya.prospect.id}`, { version: 2, state: 'closed', closeReason: 'completed' }))
  const list = async (who: typeof ana, archived: string) => ok(await who.get(`/people?kind=prospect&scope=team${archived}`)).total
  assert.deepEqual([await list(ana, ''), await list(ana, '&archived=1'), await list(ben, '&archived=1'), await list(head, '&archived=1')], [0, 1, 0, 1])
  assert.equal((await ben.get(`/people/${maya.id}`)).status, 404)
  assert.match(JSON.stringify(ok(await ana.get(`/people/${maya.id}`))), /Wants a mentor/)
  const { dashboard } = ok(await ana.get('/dashboard'))
  assert.deepEqual([dashboard.queue.length, dashboard.outcomes.attendance], [0, 1])
  assert.equal(ok(await head.get('/dashboard?view=team')).dashboard.pipeline.prospect.closed, 1)
  assert.deepEqual(ok(await ana.get('/people/mine')).items, [])
  await hourly(env, new Date(`${day(0)}T17:17:00Z`))
  assert.equal(count("SELECT COUNT(*) FROM notifications WHERE type = 'task_due'"), 0)
  assert.equal((await ana.patch(`/tracks/${maya.prospect.id}`, { version: 3, archived: false })).status, 422)
  const { item } = ok(await ana.patch(`/tracks/${maya.prospect.id}`, { version: 3, state: 'active' }))
  assert.deepEqual([item.prospect.archived, item.prospect.private.conversations.length], [false, 1])
  // Erasing reaches the archive too.
  ok(await ana.patch(`/tracks/${maya.prospect.id}`, { version: 4, state: 'closed', closeReason: 'inactive' }))
  ok(await admin.post(`/people/${maya.id}/erase`, { confirmName: 'Maya B' }))
  assert.equal(count('SELECT COUNT(*) FROM scout_tracks'), 0)
})

test('pausing a report, or taking someone off it, stops what hasn’t gone out; turning it on again doesn’t send the rest', async () => {
  const { save, at, ready, head, count } = await weekly(25)
  ok(await save())
  ready()
  await mail(yes, async (sent) => {
    await at('2027-03-08T14:17:00Z')
    assert.equal(sent.length, 10)
    const [weeklyNow] = ok(await head.get('/dashboard?view=team')).dashboard.reports
    const put = (version: number, enabled: boolean, recipients: { email: string; edition: string }[]) => head.put('/reports/schedules/weekly', { version, enabled, weekday: 1, localHour: 9, recipients })
    const list = weeklyNow.recipients.map(({ email, edition }: { email: string; edition: string }) => ({ email, edition }))
    // Off the list mid-way: the next hour's goes to whoever is still on it.
    const without = sent.map((entry) => entry.to)
    const gone = list.find((entry: { email: string }) => !without.includes(entry.email))
    ok(await put(2, true, list.filter((entry: { email: string }) => entry !== gone)))
    ready()
    await at('2027-03-08T15:17:00Z')
    assert.equal(sent.some((entry) => entry.to === gone.email), false)
    const so = sent.length
    ok(await put(3, false, list))
    await at('2027-03-08T16:17:00Z')
    assert.equal(sent.length, so)
    assert.equal(count("SELECT COUNT(*) FROM report_runs WHERE status = 'stopped'"), 1)
    assert.equal(count("SELECT COUNT(*) FROM report_deliveries WHERE status = 'pending'"), 0)
    // By hand either.
    assert.equal((await head.post('/reports/runs/1/correct', { note: 'x' })).status, 409)
    assert.equal((await head.post('/reports/runs/1/retry')).status, 409)
    ok(await put(4, true, list))
    ready()
    await at('2027-03-08T17:17:00Z')
    assert.equal(sent.length, so)
    await at('2027-03-15T14:17:00Z')
    assert.equal(sent.length, so + 10)
  })
})

test('reports are set to Proto’s own address, which only ever gets totals', async () => {
  const { ana, head, admin, env, exec } = await scoutingTeam({ RESEND_API_KEY: 'test' })
  await person(ana, ['prospect'], { name: 'Maya Secret' })
  ok(await head.post('/posts', { kind: 'announcement', title: 'Meet Maya Secret', body: 'She raised a round' }), 201)
  const { reports } = ok(await head.get('/dashboard?view=team')).dashboard
  assert.deepEqual(reports.map((row: { enabled: boolean; recipients: object[] }) => [row.enabled, row.recipients.length]), [[false, 1], [false, 1]])
  const put = (edition: string) => head.put('/reports/schedules/weekly', { version: 1, enabled: true, weekday: 1, localHour: 9, recipients: [{ email: 'hello@proto.boston', edition }] })
  // Even if someone also signs in with it.
  exec("INSERT INTO admins (email, added_by, level) VALUES ('hello@proto.boston', 'x', 'admin')")
  assert.equal((await put('scouts')).status, 422)
  ok(await put('board'))
  exec("UPDATE report_schedules SET updated_at = '2026-01-01 00:00:00'")
  await mail(yes, async (sent) => {
    await hourly(env, new Date('2027-03-08T14:17:00Z'))
    assert.deepEqual(sent.map((entry) => entry.to), ['hello@proto.boston'])
    assert.doesNotMatch(sent[0].text, /Maya|raised|Your numbers/)
  })
  assert.ok(admin)
})

test('erasing someone takes email to and from them, and nobody else’s', async () => {
  const { admin, ana, raw, exec, count } = await scoutingTeam()
  exec(`INSERT INTO members (id, name, email, year, track, unsubscribe_token) VALUES (7, 'Maya Brooks', 'maya@bu.edu', 'Junior', 'Founder', 't'), (8, 'Leo Park', 'leo@bu.edu', 'Junior', 'Founder', 'u');
    INSERT INTO contacts (id, name, email, created_by) VALUES (90, 'Ada Teacher', 'ada@bu.edu', 'x');
    INSERT INTO asks (contact_id, to_email, to_name, request, owner_email) VALUES (NULL, 'maya@bu.edu', 'Maya', 'x', 'x'), (90, 'ada@bu.edu', 'Ada', 'x', 'x');
    INSERT INTO mail_threads (id, subject, token, contact_id) VALUES (1, 'Never linked', 'a', NULL), (2, 'Ada’s', 'b', 90), (3, 'Someone else', 'c', NULL), (4, 'Not maya', 'd', NULL);
    INSERT INTO mail_messages (id, thread_id, direction, kind, from_email, to_addrs, cc_addrs, status) VALUES
      (1, 1, 'in', 'message', 'Maya@bu.edu', '["hello@proto.boston"]', '[]', 'received'), (2, 1, 'out', 'reply', 'hello@proto.boston', '["Maya <maya@bu.edu>"]', '[]', 'sent'),
      (3, 2, 'in', 'message', 'ada@bu.edu', '["hello@proto.boston"]', '["maya@bu.edu"]', 'received'), (4, 2, 'in', 'message', 'maya@bu.edu', '["ada@bu.edu"]', '[]', 'received'),
      (5, 3, 'in', 'message', 'leo@bu.edu', '["hello@proto.boston"]', '[]', 'received'), (6, 4, 'in', 'message', 'notmaya@bu.edu', '["hello@proto.boston"]', '[]', 'received');
    INSERT INTO admins (email, added_by, level) VALUES ('maya@bu.edu', 'x', 'team')`)
  const { item } = ok(await ana.post('/people', { personKey: 'm7', tracks: ['builder'] }), 201)
  ok(await admin.post(`/people/${item.id}/erase`, { confirmName: 'Maya Brooks' }))
  assert.deepEqual(raw.prepare('SELECT id FROM mail_messages ORDER BY id').all().map((row) => (row as { id: number }).id), [3, 5, 6])
  assert.deepEqual(raw.prepare('SELECT id FROM mail_threads ORDER BY id').all().map((row) => (row as { id: number }).id), [2, 3, 4])
  assert.equal((raw.prepare('SELECT cc_addrs FROM mail_messages WHERE id = 3').get() as { cc_addrs: string }).cc_addrs, '[]')
  assert.equal(count("SELECT COUNT(*) FROM asks"), 1)
  assert.deepEqual([count('SELECT COUNT(*) FROM members WHERE id IN (7, 8)'), count("SELECT COUNT(*) FROM admins WHERE email = 'maya@bu.edu'"), count('SELECT COUNT(*) FROM contacts WHERE id = 90')], [1, 1, 1])
})

test('merging keeps “asked not to be contacted”, whichever record had it', async () => {
  const { ana, admin, count, raw } = await scoutingTeam()
  for (const flagged of ['keep', 'drop']) {
    const [keep, drop] = [await person(ana, ['builder']), await person(ana, ['prospect'], { url: `https://${flagged}.test` })]
    ok(await ana.patch(`/people/${(flagged === 'keep' ? keep : drop).id}`, { version: 1, doNotContact: true }))
    ok(await admin.post('/people/merge', { keepContactId: keep.id, mergeContactId: drop.id, preview: false }))
    assert.equal(count('SELECT do_not_contact FROM scout_profiles WHERE contact_id = ?', keep.id), 1, flagged)
    assert.equal((raw.prepare('SELECT profile_url AS url FROM scout_profiles WHERE contact_id = ?').get(keep.id) as { url: string }).url, `https://${flagged}.test`)
  }
})

test('the access review matches what each person can really do, and keeps names out of the changes', async () => {
  const { admin, head, ana, exec, raw } = await scoutingTeam()
  const maya = await person(ana, ['prospect'], { name: 'Maya Secret' })
  ok(await head.patch(`/tracks/${maya.prospect.id}`, { version: 1, visibility: 'restricted' }))
  assert.equal((await head.get('/access-review')).status, 403)
  const { item } = ok(await admin.get('/access-review'))
  const sees = Object.fromEntries(item.people.map((row: { person: { email: string }; sees: string }) => [row.person.email, row.sees]))
  assert.deepEqual(
    [sees['owner@proto.test'], sees['admin@proto.test'], sees['head@proto.test'], sees['plain@proto.test'], sees['board@proto.test']],
    ['Every record, and all settings', 'Every record, and all settings', 'Every record', 'Nothing', 'Totals and announcements'],
  )
  assert.match(sees['ana@proto.test'], /Their own in full/)
  assert.match(sees['reviewer@proto.test'], /Only what they review/)
  const said = item.changes.map((row: { text: string }) => row.text)
  assert.ok(said.includes('Restricted a prospect') && said.some((text: string) => text.includes('ana@proto.test')))
  assert.doesNotMatch(JSON.stringify(item), /Maya/)
  // Taking a role away is written down, whichever part of the portal did it.
  exec("DELETE FROM role_holders WHERE email = 'ana@proto.test'")
  assert.equal((raw.prepare("SELECT from_value FROM scout_history WHERE entity = 'access' AND action = 'taken'").get() as { from_value: string }).from_value, 'ana@proto.test')
  assert.equal((await ana.get('/people')).status, 403)
})

test('a copy of what’s held is an admin’s to make, is written down, and erasing says where a name is left', async () => {
  const { admin, head, ana, count } = await scoutingTeam()
  const maya = await person(ana, ['prospect'], { name: 'Maya Brooks', email: 'maya@bu.edu' })
  ok(await ana.post(`/tracks/${maya.prospect.id}/conversations`, { kind: 'call', happenedOn: day(-1), body: 'Wants a mentor' }), 201)
  ok(await ana.post('/requests', { type: 'general', title: 'Help with Maya Brooks', to: 'ben@proto.test' }), 201)
  assert.equal((await head.get(`/people/${maya.id}/copy`)).status, 403)
  const copy = ok(await admin.get(`/people/${maya.id}/copy`))
  assert.equal(copy.person[0].email, 'maya@bu.edu')
  assert.equal(copy.conversations[0].body, 'Wants a mentor')
  assert.equal(count("SELECT COUNT(*) FROM scout_history WHERE action = 'copied'"), 1)
  const { mentions } = ok(await admin.post(`/people/${maya.id}/erase`, { confirmName: 'Maya Brooks' }))
  assert.deepEqual(mentions.map((row: { where: string }) => row.where), ['Request'])
  assert.equal((await admin.get(`/people/${maya.id}/copy`)).status, 404)
})
