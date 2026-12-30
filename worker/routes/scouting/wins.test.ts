import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Caller } from '../../test/api.ts'
import { day, ok, person, scoutingTeam } from '../../test/scouting.ts'

// Checking a win, and what it takes to put one on the site: consent, a scout, then an admin.

const WIN = { kind: 'Hackathon', project: 'Lamp Post', blurb: 'Dinner from leftovers', event: 'HackMIT', date: '2026-10-04', placement: '1st', track: '', team: [{ name: 'Maya B', href: '' }, { name: 'Leo M', href: '' }], photo: '', gallery: [], description: '', stack: [], github: '', devpost: '', funding: '', nextSteps: '', position: 0, placeholder: false, published: false }
const WINS = '/api/admin/content/wins'

async function setup(vars: Record<string, unknown> = {}) {
  const app = await scoutingTeam(vars)
  // Runs the Wins page, and nothing in Scouting.
  const editor = await app.as('editor@proto.test', { level: 'board', areas: 'scouting' })
  const { item } = ok(await editor.post(WINS, WIN), 201)
  const id = item.id as number
  const save = (who: Caller, change: object = {}) => who.put(`${WINS}/${id}`, { ...WIN, ...change })
  const consent = (name: string, status = 'given') => app.ana.put(`/wins/${id}/consents`, { name, status, evidence: 'Texted back yes' })
  const approve = async (who: Caller, as: 'scout' | 'admin', give = true) => who.post(`/wins/${id}/approvals`, { version: ok(await app.admin.get(`/wins/${id}`)).item.version, as, give })
  const live = async () => (await app.request('/api/content/wins')).body.items.some((win: { id: number }) => win.id === id)
  const ready = async () => {
    for (const name of ['Maya B', 'Leo M']) ok(await consent(name))
    ok(await approve(app.ben, 'scout'))
    ok(await approve(app.admin, 'admin'))
  }
  return { ...app, editor, id, save, consent, approve, live, ready }
}

test('a win goes on the site with everyone’s consent, one scout’s approval and an admin’s, in that order', async () => {
  const { id, admin, head, ana, community, editor, reviewer, publisher, save, consent, approve, live } = await setup()
  const blocked = async (step: string) => {
    for (const who of [editor, admin]) assert.equal((await save(who, { published: true })).status, 422, step)
    assert.equal(await live(), false)
  }
  await blocked('nothing yet')
  ok(await consent('Maya B'))
  assert.equal((await approve(admin, 'admin')).status, 422)
  ok(await approve(ana, 'scout'))
  assert.equal((await approve(admin, 'admin')).status, 422)
  await blocked('one person hasn’t agreed')
  ok(await consent('Leo M'))
  await blocked('no admin yet')
  // The last word is a real admin's: not the Head's, the board's, or a content role's.
  for (const who of [head, ana, community, editor, reviewer, publisher]) assert.equal((await approve(who, 'admin')).status, 403)
  ok(await approve(admin, 'admin'))
  assert.equal(await live(), false)
  ok(await save(editor, { published: true }))
  assert.equal(await live(), true)
  const { item } = ok(await admin.get(`/wins/${id}`))
  assert.deepEqual([item.scout.by.email, item.admin.by.email, item.published], ['ana@proto.test', 'admin@proto.test', true])
})

test('any scout’s approval will do, and nobody gives both', async () => {
  const { as, admin, ana, ben, head, plain, reviewer, editor, consent, approve } = await setup()
  for (const name of ['Maya B', 'Leo M']) ok(await consent(name))
  for (const who of [plain, reviewer, editor]) assert.equal((await approve(who, 'scout')).status, 403)
  for (const who of [ana, ben, head, admin]) {
    ok(await approve(who, 'scout'))
    if (who !== admin) ok(await approve(who, 'scout', false))
  }
  assert.equal((await approve(admin, 'admin')).status, 403)
  ok(await approve(await as('second@proto.test', { level: 'admin' }), 'admin'))
})

test('owners and presidents count as admins; other portal access doesn’t', async () => {
  const { as, admin, board, plain } = await setup()
  const owner = await as('owner@proto.test', { level: 'team' })
  const president = await as('pres@proto.test', { role: { tier: 'president' } })
  for (const who of [owner, president, admin]) {
    const me = ok(await who.get('/me'))
    assert.equal(me.role, 'admin')
    assert.ok(Object.values(me.can).every(Boolean))
    ok(await who.get('/access-review'))
  }
  for (const who of [board, plain]) assert.notEqual(ok(await who.get('/me')).role, 'admin')
})

test('there’s no other way onto the site', async () => {
  const { id, admin, save, ready, live, exec, request, consent } = await setup()
  // Made already published, or as a sample that stops being one.
  assert.equal((await admin.post(WINS, { ...WIN, project: 'Straight in', published: true })).status, 422)
  const sample = ok(await admin.post(WINS, { ...WIN, project: 'Sample', placeholder: true, published: true }), 201).item.id
  assert.equal((await admin.put(`${WINS}/${sample}`, { ...WIN, project: 'Sample', published: true })).status, 422)
  // The Claude tools save through the same route.
  const { token } = ok(await admin.post('/api/admin/mcp-tokens', { label: 'laptop' }), 201)
  const tool = async (name: string, args: object) =>
    JSON.stringify((await request('/api/mcp', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })).body)
  assert.match(await tool('update_win', { id, published: true }), /consent/)
  assert.match(await tool('create_win', { ...WIN, project: 'By Claude', published: true }), /consent/)
  assert.equal(await live(), false)
  // Approved as it was: changing the words and publishing in one go isn't that, nor is adding someone who hasn't agreed.
  await ready()
  assert.equal((await save(admin, { published: true, blurb: 'Something else' })).status, 422)
  assert.equal((await save(admin, { published: true, team: [...WIN.team, { name: 'New Person', href: '' }] })).status, 422)
  ok(await save(admin, { published: true }))
  assert.equal((await save(admin, { published: true, description: 'Slipped in later' })).status, 422)
  ok(await save(admin, { published: true, position: 5 }))
  assert.equal(await live(), true)
  // Off, changed: the approvals were for the old words, and so was the check.
  ok(await save(admin))
  ok(await save(admin, { blurb: 'Something else' }))
  assert.equal((await save(admin, { blurb: 'Something else', published: true })).status, 422)
  assert.deepEqual([ok(await admin.get(`/wins/${id}`)).item.scout, ok(await admin.get(`/wins/${id}`)).item.consented], [null, true])
  // The database won't have someone who said no, whatever asks.
  ok(await consent('Leo M', 'refused'))
  assert.throws(() => exec(`UPDATE wins SET published = 1 WHERE id = ${id}`), /consent missing/)
})

test('taking consent back takes the win off the site at once', async () => {
  const { id, admin, save, ready, live, consent, approve, count } = await setup()
  await ready()
  ok(await save(admin, { published: true }))
  ok(await consent('Leo M', 'withdrawn'))
  assert.equal(await live(), false)
  ok(await consent('Leo M'))
  assert.equal((await save(admin, { published: true })).status, 422)
  ok(await approve(admin, 'admin'))
  ok(await save(admin, { published: true }))
  assert.equal(count("SELECT COUNT(*) FROM scout_history WHERE entity = 'win' AND entity_id = ? AND action = 'published'", id), 2)
})

test('verifying needs evidence, says nothing about publishing, and is never shown to the public', async () => {
  const { id, ana, plain, board, editor, save, request, live, ready, admin, raw } = await setup()
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM win_reviews WHERE verified_by IS NOT NULL').get()!.n, 0)
  const verify = (who: Caller, body: object) => who.put(`/wins/${id}/verification`, { version: 0, verified: true, ...body })
  assert.equal((await verify(ana, {})).status, 400)
  for (const who of [plain, board, editor]) assert.equal((await verify(who, { evidence: 'x' })).status, 403)
  ok(await verify(ana, { evidence: 'Results page SECRETNOTE' }))
  assert.equal(await live(), false)
  const mark = ok(await plain.get('/wins')).items[0]
  assert.deepEqual([mark.id, mark.by.email, mark.published], [id, 'ana@proto.test', false])
  assert.equal((await plain.get(`/wins/${id}`)).status, 403)
  await ready()
  ok(await save(admin, { published: true }))
  assert.equal(ok(await plain.get('/wins')).items[0].published, true)
  const publicly = [(await request(`/api/content/wins/${id}`)).body.item, (await request('/api/content/wins')).body.items.find((win: { id: number }) => win.id === id)]
  for (const win of publicly) assert.doesNotMatch(JSON.stringify(win), /SECRETNOTE|verif|Texted|scout|consent/i)
  // A new placement hasn't been checked. A better sentence about it doesn't change that it was.
  ok(await save(admin))
  ok(await save(admin, { blurb: 'Nicer words' }))
  assert.ok(ok(await ana.get(`/wins/${id}`)).item.verified)
  ok(await save(admin, { blurb: 'Nicer words', placement: '2nd' }))
  assert.equal(ok(await ana.get(`/wins/${id}`)).item.verified, null)
})

test('an approval is for what they read, and pressed twice counts once', async () => {
  const { id, ana, ben, save, editor } = await setup()
  const { version } = ok(await ana.get(`/wins/${id}`)).item
  ok(await save(editor, { blurb: 'Changed while she read it' }))
  assert.equal((await ana.post(`/wins/${id}/approvals`, { version, as: 'scout', give: true })).status, 409)
  const now = ok(await ana.get(`/wins/${id}`)).item.version
  const tries = await Promise.all([ana, ben, ana, ben].map((who) => who.post(`/wins/${id}/approvals`, { version: now, as: 'scout', give: true })))
  assert.equal(tries.filter((reply) => reply.status === 200).length, 1)
})

test('a nomination needs consent before it’s even a draft on the Wins page, and its answers go with it', async () => {
  const { ana, reviewer, publisher, admin, ben, raw, count } = await setup()
  const maya = await person(ana, ['builder'], { name: 'Shy Winner', email: 'shy@bu.edu' })
  const { item } = ok(await ana.post('/content', { kind: 'win_nomination', title: 'Best Hack', channel: 'wins_wall', contactId: maya.id }), 201)
  const at = () => count('SELECT version FROM content_items WHERE id = ?', item.id)
  // Even if the reviewer says nobody can be recognized: the draft would carry their name.
  ok(await reviewer.post(`/content/${item.id}/step`, { step: 'approve', version: at(), consentNeeded: false }))
  const nominate = () => reviewer.post(`/content/${item.id}/nominate`)
  assert.equal((await nominate()).status, 422)
  assert.equal(count("SELECT COUNT(*) FROM wins WHERE project = 'Best Hack'"), 0)
  const answer = (status: string) => ana.put(`/content/${item.id}/consents`, { personName: 'Shy Winner', contactId: maya.id, channel: 'wins_wall', status, evidence: 'Email' })
  ok(await answer('refused'))
  assert.equal((await nominate()).status, 422)
  ok(await answer('given'))
  const win = ok(await nominate()).item.winId as number
  assert.deepEqual([count('SELECT published FROM wins WHERE id = ?', win), count("SELECT COUNT(*) FROM win_consents WHERE win_id = ? AND status = 'given' AND contact_id = ?", win, maya.id)], [0, 1])
  assert.equal((await publisher.post(`/content/${item.id}/step`, { step: 'publish', version: at(), url: 'https://x.test' })).status, 422)
  const publish = async () => admin.put(`${WINS}/${win}`, { ...ok(await admin.get(WINS)).items.find((row: { id: number }) => row.id === win), photo: '', github: '', devpost: '', team: [{ name: 'Shy Winner', href: '' }], published: true })
  ok(await ben.post(`/wins/${win}/approvals`, { version: 0, as: 'scout', give: true }))
  ok(await admin.post(`/wins/${win}/approvals`, { version: 0, as: 'admin', give: true }))
  ok(await publish())
  ok(await publisher.post(`/content/${item.id}/step`, { step: 'publish', version: at(), url: 'https://proto.boston/wins/best-hack' }))
  // Changing their mind, on either page, takes it down.
  ok(await answer('withdrawn'))
  assert.equal(count('SELECT published FROM wins WHERE id = ?', win), 0)
  // Erased, they're off the draft as well.
  ok(await admin.post(`/people/${maya.id}/erase`, { confirmName: 'Shy Winner' }))
  assert.equal((raw.prepare('SELECT team FROM wins WHERE id = ?').get(win) as { team: string }).team, '[]')
  assert.equal(count('SELECT COUNT(*) FROM win_consents WHERE win_id = ?', win), 0)
})

test('with Scouting off, Wins work as they did before it, and wins already up stay up', async () => {
  const { request, exec, raw, admin, env, id } = await setup()
  exec(`INSERT INTO wins (project, event, placement, team, published, placeholder) VALUES ('Older', 'x', 'x', '[{"name":"Al","href":null}]', 1, 0)`)
  const older = Number((raw.prepare("SELECT id FROM wins WHERE project = 'Older'").get() as { id: number }).id)
  const shown = async () => (await request('/api/content/wins')).body.items.map((win: { project: string }) => win.project)
  assert.ok((await shown()).includes('Older'))
  // Every win the site was set up with, as its editor sends it back: saving one unchanged never counts as a change.
  const blank = (value: unknown): unknown => (value === null ? '' : Array.isArray(value) ? value.map(blank) : typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, blank(entry)])) : value)
  exec("UPDATE wins SET placeholder = 0, published = 1 WHERE project NOT IN ('Lamp Post', 'Older')")
  const seeded = ok(await admin.get(WINS)).items.filter((win: { project: string }) => !['Lamp Post', 'Older'].includes(win.project))
  assert.ok(seeded.length > 2)
  // One of them is longer than the editor has ever taken (400). None is taken for changed (422).
  const saved = await Promise.all(seeded.map((win: { id: number }) => admin.put(`${WINS}/${win.id}`, blank(win))))
  assert.ok(saved.every((reply) => [200, 400].includes(reply.status)) && saved.filter((reply) => reply.status === 200).length > 1)
  // Saved without a change, it stays; changed, it goes through the steps like any other.
  const same = { ...WIN, project: 'Older', event: 'x', placement: 'x', date: '', blurb: '', team: [{ name: 'Al', href: '' }], published: true }
  ok(await admin.put(`${WINS}/${older}`, same))
  assert.ok((await shown()).includes('Older'))
  assert.equal((await admin.put(`${WINS}/${older}`, { ...same, blurb: 'New' })).status, 422)
  ;(env as unknown as { SCOUTING_ENABLED: string }).SCOUTING_ENABLED = 'off'
  ok(await admin.put(`${WINS}/${older}`, { ...same, blurb: 'New' }))
  ok(await admin.put(`${WINS}/${id}`, { ...WIN, published: true }))
  assert.ok((await shown()).includes('Lamp Post'))
  assert.equal((await admin.get('/wins')).status, 404)
})

test('a member checking in is matched to themselves, with or without a contact', async () => {
  const { community, event, exec, count } = await scoutingTeam({ CHECKIN_HOOK_SECRET: 's' })
  exec("INSERT INTO members (id, name, email, year, track, unsubscribe_token) VALUES (7, 'Maya Brooks', 'Maya@bu.edu', 'Junior', 'Founder', 't'), (8, 'Leo Park', 'leo@bu.edu', 'Junior', 'Founder', 'u'), (9, 'Ada Lin', 'ada@bu.edu', 'Junior', 'Founder', 'v')")
  const night = event('Night', day(-1))
  ok(await community.put(`/events/${night}/checkin`, {}))
  const rows = [{ externalId: '1', name: 'maya b', email: 'maya@bu.edu', at: `${day(-1)} 23:30:00` }, { externalId: '2', name: 'maya again', email: 'maya@bu.edu', at: `${day(-1)} 23:40:00` }, { externalId: '3', name: 'Stranger', email: 'who@bu.edu', at: `${day(-1)} 23:30:00` }, { externalId: '4', name: 'leo park', email: '', at: `${day(-1)} 23:30:00` }]
  const run = (preview: boolean) => community.post(`/events/${night}/import`, { source: 'google_form', preview, rows })
  const { result } = ok(await run(true))
  assert.deepEqual([result.matched, result.walkIns, result.unclear], [2, 1, 1])
  assert.equal(count('SELECT COUNT(*) FROM contacts'), 0)
  ok(await run(false))
  ok(await run(false))
  assert.equal(count("SELECT COUNT(*) FROM contacts WHERE member_id = 7"), 1)
  assert.equal(count("SELECT COUNT(*) FROM event_participation a JOIN contacts c ON c.id = a.contact_id WHERE c.member_id = 7 AND a.attendance = 'attended'"), 1)
  // Known isn't scouted: nobody was brought into Scouting by turning up.
  assert.equal(count('SELECT COUNT(*) FROM scout_tracks'), 0)
  ok(await community.post(`/events/${night}/walk-ins`, { name: 'Ada', email: 'ada@bu.edu', evidence: 'door' }), 201)
  assert.equal(count('SELECT COUNT(*) FROM contacts WHERE member_id = 9'), 1)
  // Someone who joined after they checked in: Add to People finds them instead of failing.
  exec("INSERT INTO members (id, name, email, year, track, unsubscribe_token) VALUES (10, 'Stranger Now', 'who@bu.edu', 'Junior', 'Founder', 'w')")
  const row = count("SELECT id FROM event_participation WHERE walk_in_email = 'who@bu.edu'")
  ok(await community.post(`/events/${night}/identify`, { rowId: row, addToPeople: true }))
  assert.equal(count("SELECT COUNT(*) FROM event_participation a JOIN contacts c ON c.id = a.contact_id WHERE c.member_id = 10"), 1)
})
