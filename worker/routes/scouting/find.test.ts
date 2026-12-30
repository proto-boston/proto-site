import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { FoundPerson } from '../../../shared/scouting.ts'
import { ok, person, scoutingTeam } from '../../test/scouting.ts'

// Starting from people Proto already has, without making anyone twice.

async function known() {
  const app = await scoutingTeam()
  const event = app.event('Night 1', '2026-12-10')
  app.exec(`
    INSERT INTO members (id, name, email, year, track, unsubscribe_token, unsubscribed) VALUES (50, 'Maya Brooks', 'maya@bu.edu', 'Junior', 'Founder', 't', 1);
    INSERT INTO contacts (id, name, email, kind, created_by) VALUES (60, 'Leo Lead', 'leo@bu.edu', 'lead', 'x'), (61, 'M. Brooks', 'MAYA@bu.edu', 'lead', 'x');
    INSERT INTO rsvps (event_id, name, email) VALUES (${event}, 'Maya B', 'Maya@bu.edu'), (${event}, 'Rae Visitor', 'rae@bu.edu');
    INSERT INTO fund_interest (name, email, year, target, spend, amount) VALUES ('Rae Visitor', 'rae@bu.edu', 'Junior', 'Private answer', 'x', 'x');`)
  const find = async (who: typeof app.ana, q: string): Promise<FoundPerson[]> => ok(await who.get(`/find?q=${encodeURIComponent(q)}`)).items
  return { ...app, find }
}

test('one search covers members, leads and sign-ups, and shows each person once', async () => {
  const { ana, plain, find, count } = await known()
  const maya = await find(ana, 'maya')
  assert.deepEqual(maya.map((item) => [item.key, item.from, item.unsubscribed]), [['m50', ['member'], true]])
  assert.deepEqual((await find(ana, 'leo')).map((item) => item.key), ['c60'])
  const [rae, ...none] = await find(ana, 'rae')
  assert.deepEqual([rae.from, none.length], [['rsvp', 'fund'], 0])
  assert.doesNotMatch(JSON.stringify(rae), /Private answer/)
  assert.ok((await find(ana, '')).length >= 3)
  assert.equal((await find(ana, "%' OR 1=1")).length, 0)
  assert.equal((await plain.get('/find?q=maya')).status, 403)
  // Looking adds nobody.
  assert.equal(count('SELECT COUNT(*) FROM scout_profiles'), 0)
})

test('adding a member, a lead or a sign-up uses their one record', async () => {
  const { ana, find, count } = await known()
  const before = count('SELECT COUNT(*) FROM contacts')
  ok(await ana.post('/people', { personKey: 'm50', tracks: ['builder'] }), 201)
  ok(await ana.post('/people', { personKey: 'c60', tracks: ['prospect'] }), 201)
  assert.equal(count('SELECT COUNT(*) FROM contacts'), before)
  assert.deepEqual((await find(ana, 'maya'))[0].tracks, ['builder'])
  // The sign-up's person is new to People, so they're added once, and the second sign-up finds them.
  const [rae] = await find(ana, 'rae')
  const { item } = ok(await ana.post('/people', { personKey: rae.key, tracks: ['builder'] }), 201)
  assert.deepEqual([item.name, item.identity.email, item.builder.private.source], ['Rae Visitor', 'rae@bu.edu', 'Event RSVP'])
  const again = ok(await ana.post('/people', { personKey: 'fund:1', tracks: ['builder'] }))
  assert.deepEqual([again.existing, again.item.id], [true, item.id])
  assert.equal(count('SELECT COUNT(*) FROM contacts'), before + 1)
  assert.equal((await ana.post('/people', { personKey: 'rsvp:999', tracks: ['builder'] })).status, 404)
  assert.equal((await ana.post('/people', { personKey: 'admins:1', tracks: ['builder'] })).status, 400)
})

test('the search never says someone is on a restricted track', async () => {
  const { head, ben, find } = await known()
  const leo = ok(await head.post('/people', { personKey: 'c60', tracks: ['prospect'] }), 201).item
  ok(await head.patch(`/tracks/${leo.prospect.id}`, { version: 1, visibility: 'restricted' }))
  const [seen] = await find(ben, 'leo')
  assert.deepEqual([seen.tracks, seen.personId], [[], null])
  assert.deepEqual((await find(head, 'leo'))[0].tracks, ['prospect'])
  assert.ok(await person(ben))
})
