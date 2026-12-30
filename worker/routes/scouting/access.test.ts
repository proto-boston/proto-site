import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { testApp } from '../../test/api.ts'
import { ok, person, scoutingTeam, today } from '../../test/scouting.ts'

test('switched off, Scouting isn’t there: no routes, no jobs, for anyone', async () => {
  const app = testApp({ SCOUTING_ENABLED: 'off', CHECKIN_HOOK_SECRET: 'secret' })
  const admin = await app.as('admin@proto.test', { level: 'admin' })
  assert.equal((await admin.get('/me')).status, 404)
  assert.equal((await app.request('/api/scouting/checkin', { method: 'POST' })).status, 404)
  await app.cron('2027-01-04T15:17:00Z')
})

test('it deploys switched on, in production and in previews', () => {
  const config = readFileSync('wrangler.jsonc', 'utf8')
  assert.equal(config.match(/"SCOUTING_ENABLED": "on"/g)?.length, 2)
  assert.doesNotMatch(config, /"SCOUTING_ENABLED": "off"/)
})

test('only a role opens it; a teammate without one gets nothing, and the board gets totals', async () => {
  const { anon, plain, board, ana, head, admin } = await scoutingTeam()
  await person(ana, ['builder', 'prospect'], { name: 'Maya Secret' })
  assert.equal((await anon.get('/me')).status, 401)
  assert.equal(ok(await plain.get('/me')).role, null)
  assert.equal(ok(await board.get('/me')).role, 'board')
  assert.equal(ok(await ana.get('/me')).role, 'scout')
  assert.equal(ok(await head.get('/me')).role, 'head')
  assert.equal(ok(await admin.get('/me')).role, 'admin')
  const reads = ['/people?kind=prospect&scope=team', '/people/mine', '/campus', '/engagement', '/requests', '/scouts', '/fit/profiles', '/posts', '/records', '/targets', '/content']
  for (const path of reads) {
    assert.equal((await plain.get(path)).status, 403, `plain ${path}`)
    assert.equal((await board.get(path)).status, 403, `board ${path}`)
  }
  assert.equal((await plain.get('/dashboard')).status, 403)
  assert.equal((await plain.get('/reports/preview?kind=weekly')).status, 403)
  const view = await board.get('/dashboard')
  assert.deepEqual(Object.keys(view.body), ['board'])
  assert.doesNotMatch(JSON.stringify(view.body), /Maya/)
  // One prospect is few enough to guess who it is.
  assert.equal(view.body.board.totals[1].value, 'Fewer than 5')
  assert.equal(view.headers.get('cache-control'), 'private, no-store')
})

test('nobody outside the team can write either', async () => {
  const { plain, board, ana } = await scoutingTeam()
  const maya = await person(ana, ['prospect'])
  const writes: [string, unknown][] = [
    ['/people', { name: 'X', tracks: ['builder'] }],
    [`/tracks/${maya.prospect.id}/claim`, { version: 1 }],
    ['/campus', { kind: 'collaboration', title: 'X' }],
    ['/requests', { type: 'general', title: 'X', to: 'ana@proto.test' }],
    ['/posts', { kind: 'team_note', body: 'X' }],
    ['/tasks', { title: 'X' }],
    ['/objectives', { month: today.slice(0, 7), title: 'X', ownerEmail: null }],
    ['/content', { title: 'X', kind: 'copy', channel: 'other' }],
    ['/opportunities', { trackId: maya.prospect.id, type: 'other', title: 'X' }],
  ]
  for (const caller of [plain, board]) for (const [path, body] of writes) assert.ok([403, 404].includes((await caller.post(path, body)).status), path)
})

test('losing the role, or portal access, takes effect on the next request', async () => {
  const { ana, exec } = await scoutingTeam()
  ok(await ana.get('/people'))
  exec("DELETE FROM role_holders WHERE email = 'ana@proto.test'")
  assert.equal((await ana.get('/people')).status, 403)
  exec("DELETE FROM admins WHERE email = 'ana@proto.test'")
  assert.equal((await ana.get('/people')).status, 401)
})

test('another scout sees who a prospect is and where they are, and none of what’s private', async () => {
  const { ana, ben, head } = await scoutingTeam()
  const maya = await person(ana, ['prospect'], { source: 'Met through a VC', nextStep: 'Ask about funding', email: 'maya@bu.edu' })
  ok(await ana.post(`/tracks/${maya.prospect.id}/conversations`, { kind: 'coffee', happenedOn: today, body: 'Worried about her cofounder' }), 201)
  ok(await ana.patch(`/tracks/${maya.prospect.id}`, { version: 1, supportNeeds: 'Bridge money' }))
  ok(await ana.post('/opportunities', { trackId: maya.prospect.id, type: 'vc_introduction', title: 'Meet Acme Ventures' }), 201)

  const list = ok(await ben.get('/people?kind=prospect&scope=team'))
  assert.equal(list.items[0].name, maya.name)
  assert.equal(list.items[0].owner.name, 'ana')
  assert.equal(list.items[0].details, null)
  const record = ok(await ben.get(`/people/${maya.id}`)).item
  assert.equal(record.prospect.private, null)
  assert.equal(record.identity, null)
  const seen = [list, record, ok(await ben.get('/dashboard?view=team')), ok(await ben.get('/opportunities?scope=team')), ok(await ben.get('/requests')), ok(await ben.get('/engagement?scope=team'))].map((part) => JSON.stringify(part)).join()
  for (const secret of ['VC', 'cofounder', 'funding', 'Bridge', 'Acme', 'maya@']) assert.ok(!seen.includes(secret), secret)
  // The Head sees it all.
  assert.match(JSON.stringify(ok(await head.get(`/people/${maya.id}`))), /cofounder/)

  // And can't change it, by any route.
  const track = maya.prospect.id
  for (const reply of [
    await ben.patch(`/tracks/${track}`, { version: 2, stage: 'connected' }),
    await ben.post(`/tracks/${track}/conversations`, { kind: 'note', happenedOn: today, body: 'x' }),
    await ben.post(`/tracks/${track}/artifacts`, { label: 'x', url: 'https://x.test' }),
    await ben.put(`/tracks/${track}/collaborators/ben@proto.test`),
    await ben.put(`/tracks/${track}/owner`, { version: 2, ownerEmail: 'ben@proto.test' }),
    await ben.post(`/tracks/${track}/fit`, { versionId: 2, answers: [] }),
    await ben.post('/tasks', { title: 'x', trackId: track }),
    await ben.patch(`/people/${maya.id}`, { version: 1, headline: 'x' }),
    await ben.post('/opportunities', { trackId: track, type: 'other', title: 'x' }),
  ]) assert.equal(reply.status, 403, JSON.stringify(reply.body))
  assert.equal((await ben.get('/opportunities/1')).status, 404)
})

test('searching and filtering can’t be used to guess at private parts', async () => {
  const { ana, ben } = await scoutingTeam()
  await person(ana, ['prospect'], { source: 'Hidden source', email: 'secret@bu.edu' })
  assert.equal(ok(await ben.get('/people?kind=prospect&scope=team&q=hidden')).total, 0)
  assert.equal(ok(await ben.get('/people?kind=prospect&scope=team&q=secret')).total, 0)
  for (const filter of ['source=Hidden%20source', 'evidence=unassessed', 'identity=no_member']) assert.equal(ok(await ben.get(`/people?kind=prospect&scope=team&${filter}`)).total, 0, filter)
  assert.deepEqual(ok(await ben.get('/people?kind=prospect&scope=team')).sources, [])
  assert.equal(ok(await ana.get('/people?kind=prospect&q=hidden')).total, 1)
})

test('a restricted prospect doesn’t exist for anyone who doesn’t look after them', async () => {
  const { ana, ben, head, raw } = await scoutingTeam()
  const leo = await person(ana, ['builder', 'prospect'], { name: 'Leo Hidden' })
  const track = leo.prospect.id
  assert.equal((await ana.patch(`/tracks/${track}`, { version: 1, visibility: 'restricted' })).status, 403)
  ok(await head.patch(`/tracks/${track}`, { version: 1, visibility: 'restricted' }))
  // Told while it was still visible to the team.
  raw.prepare("INSERT INTO notifications (recipient_email, type, entity, entity_id, dedupe_key) VALUES ('ben@proto.test', 'assigned', 'track', ?, 'x')").run(track)

  assert.equal(ok(await ben.get('/people?kind=prospect&scope=team')).total, 0)
  const record = ok(await ben.get(`/people/${leo.id}`)).item
  assert.equal('prospect' in record, false)
  assert.equal(ok(await ben.get('/people?kind=builder&scope=team')).items[0].other, null)
  assert.equal((await ben.patch(`/tracks/${track}`, { version: 2, stage: 'connected' })).status, 404)
  assert.equal((await ben.post(`/tracks/${track}/claim`, { version: 2 })).status, 404)
  assert.equal((await ben.post('/requests', { type: 'general', title: 'x', to: 'ana@proto.test', record: { kind: 'track', id: track } })).status, 404)
  assert.deepEqual(ok(await ben.get('/notifications')).items, [])
  assert.equal(ok(await ben.get('/me')).unread, 0)
  assert.equal(ok(await ben.get('/scouts')).items.find((card: { scout: { name: string } }) => card.scout.name === 'ana').prospects, 0)
  assert.doesNotMatch(JSON.stringify(ok(await ben.get('/dashboard?view=team')).dashboard.queue), /prospects&person/)
  // Adding them as a prospect says only that the Head has to confirm, as it does for someone who asked not to be contacted.
  const again = await ben.post('/people', { personKey: `c${leo.id}`, tracks: ['prospect'] })
  assert.equal(again.status, 202)
  const nina = await person(ana)
  ok(await ana.patch(`/people/${nina.id}`, { version: 1, doNotContact: true }))
  assert.deepEqual((await ben.post('/people', { personKey: `c${nina.id}`, tracks: ['prospect'] })).body, again.body)
  assert.equal(ok(await head.get('/notifications')).items.filter((item: { kind: string }) => item.kind === 'Needs you').length, 2)
})

test('the rest of the portal never learns what’s in Scouting', async () => {
  const { ana, plain } = await scoutingTeam()
  const maya = await person(ana, ['prospect'], { headline: 'Climate thing', source: 'Quiet tip', nextStep: 'Call her investor' })
  ok(await ana.post(`/tracks/${maya.prospect.id}/conversations`, { kind: 'call', happenedOn: today, body: 'Runway is short' }), 201)
  assert.equal((await ana.post(`/tracks/${maya.prospect.id}/conversations`, { kind: 'call', happenedOn: today, body: 'x', alsoShare: true })).status, 422)
  const paths = [`/api/admin/people/c${maya.id}`, '/api/admin/people', '/api/admin/interactions', '/api/admin/follow-ups', '/api/admin/today', '/api/admin/queue', '/api/admin/stats', '/api/admin/contacts']
  for (const path of paths) {
    const reply = await plain.get(path)
    assert.equal(reply.status, 200, path)
    assert.doesNotMatch(reply.body && JSON.stringify(reply.body), /Climate|Quiet tip|investor|Runway/, path)
  }
})

test('leadership can change who may do what, and only an admin can change who that is', async () => {
  const { ana, ben, head, admin } = await scoutingTeam()
  await person(ana, ['prospect'])
  assert.equal((await head.put('/settings/permissions', { version: 0, value: { assign: 'scout' } })).status, 403)
  assert.equal((await ana.put('/settings/general', { version: 0, value: {} })).status, 403)
  ok(await admin.put('/settings/permissions', { version: 0, value: { see_team_prospects: 'head' } }), 204)
  assert.equal(ok(await ben.get('/people?kind=prospect&scope=team')).total, 0)
  assert.equal(ok(await ana.get('/people?kind=prospect')).total, 1)
  assert.equal((await admin.put('/settings/permissions', { version: 0, value: {} })).status, 409)
  assert.equal((await admin.put('/settings/permissions', { version: 1, value: { made_up: 'scout' } })).status, 400)
})

test('unknown fields are refused, so nobody can slip in an owner, an approver or a score', async () => {
  const { ana } = await scoutingTeam()
  const { builder } = await person(ana)
  for (const extra of [{ owner_email: 'ana@proto.test' }, { createdBy: 'x' }, { approvedBy: 'x' }]) assert.equal((await ana.patch(`/tracks/${builder.id}`, { version: 1, ...extra })).status, 400)
  assert.equal((await ana.post(`/tracks/${builder.id}/fit`, { versionId: 1, answers: [], score: 100 })).status, 400)
  assert.equal((await ana.post('/opportunities', { trackId: builder.id, type: 'other', title: 'x', status: 'connected' })).status, 400)
  assert.equal((await ana.post('/requests', { type: 'general', title: 'x', to: 'ben@proto.test', status: 'done' })).status, 400)
})

test('the public site is never told which roles open Scouting', async () => {
  const { request, admin, head } = await scoutingTeam()
  assert.ok(head)
  const publicRoles = (await request('/api/content/roles')).body.items as Record<string, unknown>[]
  assert.ok(publicRoles.every((role) => !('scouting' in role) && !('contentAccess' in role)))
  assert.ok((await admin.get('/api/admin/content/roles')).body.items.some((role: { scouting: string }) => role.scouting === 'head'))
})
