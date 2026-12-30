import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { day, ok, person, scoutingTeam, today } from '../../test/scouting.ts'

// Found in the security review, each kept as a test, and a sweep over every route there is.

const ROUTES = readdirSync(import.meta.dirname)
  .filter((file) => !file.includes('.test.'))
  .flatMap((file) => [...readFileSync(join(import.meta.dirname, file), 'utf8').matchAll(/^app\.(get|post|put|patch|delete)\('([^']+)'/gm)].map(([, method, path]) => ({ method: method.toUpperCase(), path })))

test('every route refuses someone signed out, another site, and a teammate with no part in Scouting', async () => {
  assert.ok(ROUTES.length > 75, String(ROUTES.length))
  const { request, plain, ana } = await scoutingTeam()
  await person(ana, ['builder', 'prospect'])
  // What someone with no role may ask: who am I, my own notifications, events they help at (none), and which wins
  // were checked. Everyone in the portal sees the wins themselves.
  const open = new Set(['GET /notifications', 'POST /notifications/read', 'GET /events', 'GET /wins'])
  for (const { method, path } of ROUTES) {
    const url = path.replace(':kind/:target', 'org/1').replace(':email', 'ana@proto.test').replace(':kind', 'weekly').replace(':key', path.includes('settings') ? 'general' : 'build_night').replace(/:\w+/g, '1')
    const name = `${method} ${path}`
    const init = { method, ...(method !== 'GET' && { headers: { Origin: 'https://proto.test' } }) }
    assert.equal((await request(`/api/admin/scouting${url}`, init)).status, 401, name)
    if (method !== 'GET') assert.equal((await request(`/api/admin/scouting${url}`, { method, headers: { Origin: 'https://evil.test' } })).status, 403, name)
    if (open.has(name)) continue
    const call = { GET: plain.get, POST: plain.post, PUT: plain.put, PATCH: plain.patch, DELETE: plain.del }[method]!
    const { status, body } = await call(url, method === 'GET' ? undefined : {})
    // 400 is a body turned away before anything's looked up. Never a yes, and never a crash.
    assert.ok([400, 403, 404, 503].includes(status), `${name}: ${status} ${JSON.stringify(body)}`)
  }
})

test('odd input is refused or stored as text, never run and never a crash', async () => {
  const { ana, head, count } = await scoutingTeam()
  const nasty = `Robert'); DROP TABLE scout_tracks;--<img src=x onerror=alert(1)>`
  const item = await person(ana, ['builder'], { name: nasty, source: nasty })
  assert.equal(ok(await ana.get(`/people?q=${encodeURIComponent(nasty)}&source=${encodeURIComponent(nasty)}`)).items[0].name, nasty)
  for (const path of [`/people?profile=${encodeURIComponent("x' OR 1=1--")}&stage='&sort='&page=-1`, "/records?owner=x'--", "/campus?q=%25'&stage='", "/engagement?event='&status='", "/opportunities?type='&status='", "/targets?month=2026-13&scout='", '/people/1e9', '/people/-1', "/scouts/x'--"]) assert.ok((await ana.get(path)).status < 500, path)
  for (const url of ['javascript:alert(1)', 'http://plain.test', 'data:text/html,x', '//evil.test']) assert.equal((await ana.post(`/tracks/${item.builder.id}/artifacts`, { label: 'x', url })).status, 400, url)
  ok(await head.post('/posts', { kind: 'announcement', title: nasty, body: nasty }), 201)
  assert.doesNotMatch(ok(await head.get('/reports/preview?kind=weekly')).html, /<img/)
  assert.equal(count('SELECT COUNT(*) FROM scout_tracks'), 1)
})

test('having a collaborator ask doesn’t let someone approve their own', async () => {
  const { ana, head, admin } = await scoutingTeam()
  const maya = await person(head, ['prospect'])
  ok(await head.put(`/tracks/${maya.prospect.id}/collaborators/ana@proto.test`))
  const { id } = ok(await head.post('/opportunities', { trackId: maya.prospect.id, type: 'vc_introduction', title: 'Meet Acme' }), 201).item
  ok(await head.post(`/opportunities/${id}/interest`, { version: 1, interest: 'confirmed', scope: 'x', on: today }))
  ok(await ana.post(`/opportunities/${id}/step`, { version: 2, step: 'request_review' }))
  assert.equal((await head.post(`/opportunities/${id}/step`, { version: 3, step: 'approve' })).status, 403)
  ok(await admin.post(`/opportunities/${id}/step`, { version: 3, step: 'approve' }))
})

test('a file added after a reviewer opened it stops their approval', async () => {
  const { ana, reviewer, env } = await scoutingTeam()
  Object.assign(env, { SCOUT_MEDIA: { put: async (_key: string, body: ReadableStream) => ({ size: (await new Response(body).arrayBuffer()).byteLength }), delete: async () => {} } })
  const { id, version } = ok(await ana.post('/content', { title: 'Photo', kind: 'photo', channel: 'other' }), 201).item
  // A name that doesn't decode is no reason to fall over.
  ok(await ana.post(`/content/${id}/files`, 'RIFF0000WEBPdata', { 'Content-Type': 'image/webp', 'X-File-Name': '%E0%A4%A' }), 201)
  assert.equal((await reviewer.post(`/content/${id}/step`, { version, step: 'approve', consentNeeded: false })).status, 409)
})

test('a member’s email can’t be used to turn someone into them', async () => {
  const { ana, raw } = await scoutingTeam()
  raw.prepare("INSERT INTO members (name, email, year, track, unsubscribe_token) VALUES ('Real Member', 'real@bu.edu', 'Junior', 'x', 't')").run()
  const maya = await person(ana)
  assert.equal((await ana.patch(`/people/${maya.id}`, { version: 1, email: 'real@bu.edu' })).status, 409)
  ok(await ana.patch(`/people/${maya.id}`, { version: 1, email: 'maya@bu.edu' }))
})

test('being told to wait for the Head doesn’t say a restricted prospect exists', async () => {
  const { ana, ben, head } = await scoutingTeam()
  const [open, hidden] = [await person(ana), await person(ana, ['builder', 'prospect'])]
  ok(await head.patch(`/tracks/${hidden.prospect.id}`, { version: 1, visibility: 'restricted' }))
  const [a, b] = [await ben.post('/people', { personKey: `c${open.id}`, tracks: ['prospect'] }), await ben.post('/people', { personKey: `c${hidden.id}`, tracks: ['prospect'] })]
  assert.deepEqual([a.status, a.body], [b.status, b.body])
  assert.equal(a.status, 202)
})

test('totals don’t give away restricted prospects, and private invitations stay private', async () => {
  const { ana, ben, head, community, event } = await scoutingTeam()
  const leo = await person(ana, ['prospect'])
  ok(await head.patch(`/tracks/${leo.prospect.id}`, { version: 1, visibility: 'restricted' }))
  ok(await ana.post('/opportunities', { trackId: leo.prospect.id, type: 'other', title: 'x' }), 201)
  const night = event('Night 1', day(3))
  ok(await ana.post('/engagement', { eventId: night, contactId: leo.id, status: 'invited' }), 201)
  assert.match(ok(await ben.get('/reports/preview?kind=weekly')).html, /0 prospects/)
  assert.equal(ok(await ben.get('/dashboard?view=team')).dashboard.outcomes.openOpportunities, 0)
  ok(await community.put(`/events/${night}/checkin`, {}))
  assert.equal(ok(await community.get(`/events/${night}/checkin`)).item.rows.length, 0)
  ok(await ben.post('/people', { name: 'Someone else', tracks: ['builder'] }), 201)
  // The Head adds a builder track: the earlier invitation still isn't everyone's to see.
  ok(await head.post('/people', { personKey: `c${leo.id}`, tracks: ['builder'] }), 201)
  assert.deepEqual(ok(await ben.get(`/people/${leo.id}`)).item.engagement, [])
})

test('a helper sees who’s here, not what scouts wrote', async () => {
  const { ana, plain, community, event } = await scoutingTeam()
  const maya = await person(ana)
  const night = event('Night 1', day(-1))
  ok(await ana.post('/engagement', { eventId: night, contactId: maya.id, status: 'attended', evidence: 'Told me about her visa' }), 201)
  ok(await community.put(`/events/${night}/checkin`, { helpers: ['plain@proto.test'] }))
  assert.doesNotMatch(JSON.stringify(ok(await plain.get(`/events/${night}/checkin`))), /visa/)
})

test('a scout who leaves keeps nothing, and the Head sees who needs someone', async () => {
  const { ana, head, exec } = await scoutingTeam()
  const maya = await person(ana, ['builder'], { nextStep: 'Call' })
  exec("DELETE FROM role_holders WHERE email = 'ana@proto.test'")
  assert.equal((await ana.get(`/people/${maya.id}`)).status, 404)
  assert.ok(ok(await head.get('/dashboard')).dashboard.queue.some((item: { kind: string }) => item.kind === 'unassigned'))
})

test('nonsense in any write answers with a reason, never a crash, and changes nothing it shouldn’t', async () => {
  const { head, ana, admin, community, event, count } = await scoutingTeam()
  // Something real behind every number the routes ask for.
  const maya = await person(ana, ['builder', 'prospect'], { nextStep: 'x' })
  ok(await ana.post('/campus', { kind: 'collaboration', title: 'x' }), 201)
  ok(await ana.post('/opportunities', { trackId: maya.prospect.id, type: 'other', title: 'x' }), 201)
  ok(await ana.post('/content', { title: 'x', kind: 'copy', channel: 'other' }), 201)
  ok(await ana.post('/requests', { type: 'general', title: 'x', to: 'ben@proto.test' }), 201)
  ok(await community.put(`/events/${event('Night', day(-1))}/checkin`, {}))
  const long = 'x'.repeat(50_000)
  const bodies: unknown[] = ['null', '[]', '"text"', '{', '', '12', {}, { version: 'one' }, { version: 1, stage: ['x'] }, { version: -1 }, { version: 1e308 }, JSON.parse('{"__proto__":{"admin":true},"constructor":1}'), { version: 1, title: long, name: long, body: long, note: long, confirmName: long }, { version: 1, step: 'approve', status: 'done', archived: 'yes' }, { version: 1, on: '2027-02-31', dueOn: '9999-99-99', month: '0000-00' }, { version: 1, ownerEmail: "x'@y", email: '\u0000@x.y', to: {} }, { version: 1, recipients: Array(5000).fill({}), answers: Array(5000).fill(0) }, { source: 'google_form', csv: `"${long}`, preview: false }, { source: 'luma', csv: '\u0000,\u0000\n"', preview: false }]
  for (const { method, path } of ROUTES.filter((route) => route.method !== 'GET')) {
    const url = path.replace(':kind/:target', 'person/%00').replace(':email', '%F0%9F%98%80').replace(':kind', 'weekly').replace(':key', path.includes('settings') ? 'general' : 'build_night').replace(/:\w+/g, '1')
    for (const caller of [head, admin]) {
      for (const body of bodies) {
        const reply = await { POST: caller.post, PUT: caller.put, PATCH: caller.patch, DELETE: caller.del }[method]!(url, body)
        assert.ok(reply.status < 500 || reply.status === 503, `${method} ${path} ${JSON.stringify(body)?.slice(0, 80)}: ${reply.status} ${JSON.stringify(reply.body)}`)
      }
    }
  }
  assert.equal(count('SELECT COUNT(*) FROM scout_tracks'), 2)
  assert.equal(count('SELECT COUNT(*) FROM contacts'), 1)
  assert.equal(count("SELECT COUNT(*) FROM scout_opportunities WHERE status <> 'needs_discussion'"), 0)
})

test('nonsense in any address is a 4xx or an ordinary answer', async () => {
  const { head } = await scoutingTeam()
  for (const { path } of ROUTES.filter((route) => route.method === 'GET')) {
    for (const bad of ['0', '-1', '1.5', '1e3', '99999999999999999999', 'NaN', '%00', "1'--", '..%2F..', '%F0%9F%98%80']) {
      const query = `?page=${bad}&scope=${bad}&stage=${bad}&sort=${bad}&event=${bad}&month=${bad}&kind=${bad}&profile=${bad}&days=${bad}&status=${bad}&edition=${bad}&owner=${bad}&q=${bad}`
      const reply = await head.get(path.replace(/:\w+/g, bad) + query)
      assert.ok(reply.status < 500, `${path} ${bad}: ${reply.status} ${JSON.stringify(reply.body)}`)
    }
  }
})

test('two scouts adding the same person at the same moment make one', async () => {
  const { ana, ben, count } = await scoutingTeam()
  for (const body of [{ name: 'Maya', email: 'maya@bu.edu' }, { name: 'No Email' }]) {
    const replies = await Promise.all([ana, ben, ana, ben].map((who) => who.post('/people', { ...body, tracks: ['builder'] })))
    assert.equal(replies.filter((reply) => reply.status === 201).length, 1, JSON.stringify(replies.map((reply) => reply.body.error)))
  }
  assert.equal(count('SELECT COUNT(*) FROM contacts'), 2)
  // Really two people with one name: said so, and it's allowed.
  ok(await ana.post('/people', { name: 'No Email', tracks: ['builder'], confirmNew: true }), 201)
})

test('no page asks the database for more than Cloudflare allows in one go', async () => {
  const { head, ana, raw, community, event } = await scoutingTeam()
  await person(ana, ['builder', 'prospect'])
  ok(await community.put(`/events/${event('Night', day(-1))}/checkin`, {}))
  let queries = 0
  const prepare = raw.prepare.bind(raw)
  raw.prepare = ((sql: string) => (queries++, prepare(sql))) as typeof raw.prepare
  const most: [number, string][] = []
  for (const { path } of ROUTES.filter((route) => route.method === 'GET')) {
    queries = 0
    await head.get(path.replace(':email', 'ana@proto.test').replace(':key', 'build_night').replace(/:\w+/g, '1') + '?kind=weekly&view=team&scope=team')
    most.push([queries, path])
  }
  most.sort((a, b) => b[0] - a[0])
  // 50 on Cloudflare's free plan, 1,000 on the paid one.
  assert.ok(most[0][0] <= 50, JSON.stringify(most.slice(0, 5)))
})
