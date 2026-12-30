import assert from 'node:assert/strict'
import { test } from 'node:test'
import { month, ok, person, scoutingTeam, today } from '../../test/scouting.ts'

const handoff = (trackId: number, to: string) => ({ type: 'handoff', title: 'Take over', to, record: { kind: 'track', id: trackId } })

test('the recipient alone can accept a handoff; asking changes nothing', async () => {
  const { ana, ben, count } = await scoutingTeam()
  const maya = await person(ana, ['prospect'], { nextStep: 'Call' })
  const { item } = ok(await ana.post('/requests', handoff(maya.prospect.id, 'ben@proto.test')), 201)
  assert.equal(ok(await ana.get(`/people/${maya.id}`)).item.prospect.owner.name, 'ana')
  // The asker can't accept their own request.
  assert.equal((await ana.post(`/requests/${item.id}/status`, { version: 1, status: 'accepted' })).status, 422)
  ok(await ben.post(`/requests/${item.id}/status`, { version: 1, status: 'accepted' }))
  assert.equal(ok(await ben.get(`/people/${maya.id}`)).item.prospect.owner.name, 'ben')
  // The old scout keeps the summary only, and the next step moved along.
  assert.equal(ok(await ana.get(`/people/${maya.id}`)).item.prospect.private, null)
  assert.equal(count("SELECT COUNT(*) FROM scout_tasks WHERE owner_email = 'ben@proto.test'"), 1)
  // Once only.
  assert.notEqual((await ben.post(`/requests/${item.id}/status`, { version: 1, status: 'accepted' })).status, 200)
  assert.equal(count("SELECT COUNT(*) FROM scout_history WHERE entity = 'track' AND action = 'owner'"), 1)
})

test('the Head alone can approve one, or reassign directly', async () => {
  const { ana, head } = await scoutingTeam()
  const maya = await person(ana)
  const { item } = ok(await ana.post('/requests', handoff(maya.builder.id, 'ben@proto.test')), 201)
  const done = ok(await head.post(`/requests/${item.id}/status`, { version: 1, status: 'accepted' })).item
  assert.equal(done.decidedBy.name, 'head')
  const record = ok(await head.get(`/people/${maya.id}`)).item.builder
  assert.equal(record.owner.name, 'ben')
  assert.equal(ok(await head.put(`/tracks/${record.id}/owner`, { version: record.version, ownerEmail: 'ana@proto.test' })).item.builder.owner.name, 'ana')
})

test('a request left behind by a reassignment can’t move the record later', async () => {
  const { ana, ben, head } = await scoutingTeam()
  const maya = await person(ana)
  const { item } = ok(await ana.post('/requests', handoff(maya.builder.id, 'ben@proto.test')), 201)
  ok(await head.put(`/tracks/${maya.builder.id}/owner`, { version: 1, ownerEmail: 'head@proto.test' }))
  assert.equal((await ben.post(`/requests/${item.id}/status`, { version: 1, status: 'accepted' })).status, 409)
  assert.equal(ok(await head.get(`/people/${maya.id}`)).item.builder.owner.name, 'head')
})

test('two people deciding at once move it once', async () => {
  const { ana, ben, head, count } = await scoutingTeam()
  const maya = await person(ana)
  const { item } = ok(await ana.post('/requests', handoff(maya.builder.id, 'ben@proto.test')), 201)
  const replies = await Promise.all([ben, head].map((who) => who.post(`/requests/${item.id}/status`, { version: 1, status: 'accepted' })))
  assert.equal(replies.filter((reply) => reply.status === 200).length, 1)
  assert.equal(count("SELECT COUNT(*) FROM scout_history WHERE entity = 'track' AND action = 'owner'"), 1)
})

test('nobody can move a record between two other people, or open a second transfer for it', async () => {
  const { ana, ben, as } = await scoutingTeam()
  const cam = await as('cam@proto.test', { role: { scouting: 'scout', tier: 'team' } })
  const maya = await person(ana)
  assert.equal((await cam.post('/requests', handoff(maya.builder.id, 'ben@proto.test'))).status, 422)
  // Asking its scout for it is fine: that scout decides.
  const { item } = ok(await cam.post('/requests', handoff(maya.builder.id, 'ana@proto.test')), 201)
  assert.equal(item.newOwner.name, 'cam')
  assert.equal((await ana.post('/requests', handoff(maya.builder.id, 'ben@proto.test'))).status, 409)
  // And it's nobody else's to see or settle.
  assert.equal((await ben.post(`/requests/${item.id}/status`, { version: 1, status: 'accepted' })).status, 404)
  ok(await ana.post(`/requests/${item.id}/status`, { version: 1, status: 'accepted' }))
  assert.equal(ok(await cam.get(`/people/${maya.id}`)).item.builder.owner.name, 'cam')
})

test('an exchange moves both or neither', async () => {
  const { ana, ben, head } = await scoutingTeam()
  const [mine, theirs] = [await person(ana), await person(ben)]
  const swap = { type: 'exchange', title: 'Swap', to: 'ben@proto.test', record: { kind: 'track', id: mine.builder.id }, swap: { kind: 'track', id: theirs.builder.id } }
  const owners = async () => [ok(await head.get(`/people/${mine.id}`)).item.builder.owner.name, ok(await head.get(`/people/${theirs.id}`)).item.builder.owner.name]
  const first = ok(await ana.post('/requests', swap), 201).item
  ok(await ben.post(`/requests/${first.id}/status`, { version: 1, status: 'accepted' }))
  assert.deepEqual(await owners(), ['ben', 'ana'])
  // Now one half goes elsewhere before the next is settled.
  const second = ok(await ana.post('/requests', { ...swap, record: swap.swap, swap: swap.record }), 201).item
  const version = ok(await head.get(`/people/${mine.id}`)).item.builder.version
  ok(await head.put(`/tracks/${mine.builder.id}/owner`, { version, ownerEmail: 'head@proto.test' }))
  assert.equal((await ben.post(`/requests/${second.id}/status`, { version: 1, status: 'accepted' })).status, 409)
  assert.deepEqual(await owners(), ['head', 'ana'])
})

test('an objective for another scout is an offer until someone says yes', async () => {
  const { ana, ben } = await scoutingTeam()
  assert.equal(ok(await ana.post('/objectives', { month, title: 'Visit the robotics club', ownerEmail: 'ben@proto.test' }), 201).proposed, true)
  const [request] = ok(await ben.get('/requests?box=incoming')).items
  assert.equal(ok(await ben.get('/dashboard')).dashboard.objectives.length, 0)
  ok(await ben.post(`/requests/${request.id}/status`, { version: 1, status: 'accepted' }))
  assert.equal(ok(await ben.get('/dashboard')).dashboard.objectives[0].title, 'Visit the robotics club')
})

test('an unassigned relationship is claimed once', async () => {
  const { ana, ben, head } = await scoutingTeam()
  const maya = await person(head, ['prospect'], { ownerEmail: null })
  const replies = await Promise.all([ana, ben].map((who) => who.post(`/tracks/${maya.prospect.id}/claim`, { version: 1 })))
  assert.deepEqual(replies.map((reply) => reply.status).sort(), [200, 409])
})

test('a stale change loses, says so, and leaves no trace', async () => {
  const { ana, head, count } = await scoutingTeam()
  const maya = await person(ana)
  ok(await ana.patch(`/tracks/${maya.builder.id}`, { version: 1, stage: 'contacted' }))
  const before = count('SELECT COUNT(*) FROM scout_history')
  assert.equal((await head.patch(`/tracks/${maya.builder.id}`, { version: 1, stage: 'engaged' })).status, 409)
  assert.equal(count('SELECT COUNT(*) FROM scout_history'), before)
})

test('the same save sent twice happens once', async () => {
  const { ana, count } = await scoutingTeam()
  const key = { 'Idempotency-Key': 'same' }
  ok(await ana.post('/tasks', { title: 'Call' }, key), 201)
  assert.equal((await ana.post('/tasks', { title: 'Call' }, key)).status, 409)
  assert.equal(count('SELECT COUNT(*) FROM scout_tasks'), 1)
})

test('stages can skip, go back and close, and closing one track leaves the other', async () => {
  const { ana } = await scoutingTeam()
  const maya = await person(ana, ['builder', 'prospect'])
  const track = `/tracks/${maya.builder.id}`
  ok(await ana.patch(track, { version: 1, stage: 'engaged' }))
  ok(await ana.patch(track, { version: 2, stage: 'contacted' }))
  assert.equal((await ana.patch(track, { version: 3, state: 'closed' })).status, 400)
  const { item } = ok(await ana.patch(track, { version: 3, state: 'closed', closeReason: 'inactive' }))
  assert.equal(item.builder.state, 'closed')
  assert.equal(item.builder.stage, 'contacted')
  assert.equal(item.prospect.state, 'active')
  assert.equal((await ana.patch(track, { version: 4, stage: 'referral_review' })).status, 400)
})

test('a scout’s own targets are a proposal; the Head sets them', async () => {
  const { ana, head } = await scoutingTeam()
  assert.equal((await ana.put('/targets', { month, scoutEmail: null, targets: { conversations: 5 } })).status, 403)
  assert.equal((await ana.put('/targets', { month: '2027-19', scoutEmail: 'ana@proto.test', targets: { conversations: 5 } })).status, 400)
  ok(await ana.put('/targets', { month, scoutEmail: 'ana@proto.test', targets: { conversations: 5 } }), 204)
  const card = async () => ok(await ana.get('/dashboard')).dashboard.cards.find((entry: { metric: string }) => entry.metric === 'conversations')
  assert.deepEqual(await card(), { metric: 'conversations', actual: 0, target: null, proposed: 5 })
  ok(await head.put('/targets', { month, scoutEmail: 'ana@proto.test', targets: { conversations: 4 } }), 204)
  assert.deepEqual(await card(), { metric: 'conversations', actual: 0, target: 4, proposed: null })
})

test('the queue builds itself: next steps, gaps, requests and Trov tickets', async () => {
  const { ana, ben } = await scoutingTeam()
  await person(ana, ['builder'], { nextStep: 'Invite them', nextDue: '2026-01-05' })
  await person(ana)
  ok(await ben.post('/requests', { type: 'review', title: 'Look at this', to: 'ana@proto.test' }), 201)
  assert.equal((await ana.post('/tasks', { title: 'Poster', source: 'trov', reference: 'https://evil.test/tickets/5' })).status, 400)
  ok(await ana.post('/tasks', { title: 'Poster', source: 'trov', reference: '#58' }), 201)
  ok(await ana.post('/tasks', { title: 'Met the club', done: true }), 201)
  const { queue } = ok(await ana.get('/dashboard')).dashboard
  assert.deepEqual(queue.map((item: { kind: string }) => item.kind).sort(), ['missing_step', 'request', 'task', 'trov'])
  assert.equal(queue[0].overdue, true)
  assert.match(queue.find((item: { kind: string }) => item.kind === 'trov').href, /^https:\/\/trov\.dev\//)
  assert.ok(today)
})
