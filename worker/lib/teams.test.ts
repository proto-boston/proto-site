// npm test: how two students become a team (lib/teams.ts), against the real schema on Node's SQLite.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { accept, answer, ask, askAgain, directory, pastTeams, leave, leaveAll, removeTeammate, savePlan, teamFor } from './teams.ts'
import { testDb } from './testDb.ts'

const H = 900

/** A hackathon with teams of up to `max`, and a card in it for each name. Ids are 1, 2, 3… */
function hall(names: string[], { max = 4, looking = 3 } = {}) {
  const db = testDb()
  db.exec(`INSERT INTO hackathons (id, name, starts, ends, location, apply_by, team_max) VALUES (${H}, 'TestHacks', '2027-02-20', '2027-02-21', 'Boston', '2027-01-10', ${max})`)
  names.forEach((name, index) => {
    db.exec(`INSERT INTO students (id, email, google_sub, name, year, major, brings, looking, published_at) VALUES (${index + 1}, '${name}@bu.edu', 'g${index}', '${name}', 'First year', 'Physics', '["Design"]', ${looking}, datetime('now'))`)
    db.exec(`INSERT INTO hackathon_entries (hackathon_id, student_id) VALUES (${H}, ${index + 1})`)
  })
  return { ...db, ask: (from: number, to: number, note = '') => ask(db.d1, { hackathonId: H, from, to, note }) }
}
type Hall = ReturnType<typeof hall>

/** `from` asks, `to` says yes. */
async function pair(db: Hall, from: number, to: number) {
  const sent = await db.ask(from, to)
  assert.equal(sent.kind, 'sent')
  return accept(db.d1, (sent as { requestId: number }).requestId, to)
}
const ids = async (db: Hall, student: number) => (await teamFor(db.d1, H, student))?.members.map((member) => member.id) ?? null
const count = (db: Hall, sql: string) => (db.raw.prepare(sql).get() as { n: number }).n
const says = (pattern: RegExp) => (error: Error) => pattern.test(error.message)

test('asking alone makes no team; it takes a yes from the other side', async () => {
  const db = hall(['ana', 'ben'])
  const sent = await db.ask(1, 2)
  assert.equal(await teamFor(db.d1, H, 1), null)
  const requestId = (sent as { requestId: number }).requestId
  // Not the asker's to accept, nor anyone else's.
  await assert.rejects(accept(db.d1, requestId, 1), says(/Not found/))
  await accept(db.d1, requestId, 2)
  assert.deepEqual(await ids(db, 1), [1, 2])
  assert.deepEqual(await ids(db, 2), [1, 2])
  await assert.rejects(accept(db.d1, requestId, 2), says(/isn’t open/))
})

test('two people who ask each other are a team without anyone pressing accept', async () => {
  const db = hall(['ana', 'ben'])
  await db.ask(1, 2)
  assert.equal((await db.ask(2, 1)).kind, 'teamed')
  assert.deepEqual(await ids(db, 1), [1, 2])
  assert.equal(count(db, `SELECT COUNT(*) AS n FROM team_requests WHERE status = 'pending'`), 0)
})

test('someone without a team joins the one that has it, whoever asked', async () => {
  const db = hall(['ana', 'ben', 'cy', 'dee'])
  await pair(db, 1, 2)
  await pair(db, 2, 3) // The team asks a third.
  await pair(db, 4, 1) // A fourth asks the team.
  assert.deepEqual(await ids(db, 4), [1, 2, 3, 4])
  assert.equal(count(db, 'SELECT COUNT(*) AS n FROM teams'), 1)
})

test('a full team takes nobody else, and its open asks close', async () => {
  const db = hall(['ana', 'ben', 'cy', 'dee'], { max: 3 })
  await pair(db, 1, 2)
  const third = await db.ask(1, 3)
  const fourth = await db.ask(4, 2)
  await accept(db.d1, (third as { requestId: number }).requestId, 3)
  await assert.rejects(accept(db.d1, (fourth as { requestId: number }).requestId, 2), says(/isn’t open/))
  await assert.rejects(db.ask(4, 1), says(/not looking/))
  await assert.rejects(db.ask(1, 4), says(/full/))
  assert.deepEqual(await ids(db, 1), [1, 2, 3])
})

test('the last place goes to one person even when the ask was never closed', async () => {
  const db = hall(['ana', 'ben', 'cy', 'dee'], { max: 3 })
  await pair(db, 1, 2)
  await pair(db, 1, 3)
  // As if it had been read as open just before the third joined.
  db.exec(`INSERT INTO team_requests (id, hackathon_id, from_id, to_id) VALUES (77, ${H}, 4, 1)`)
  await assert.rejects(accept(db.d1, 77, 1), says(/full/))
  assert.equal(await ids(db, 4), null)
  assert.equal(count(db, `SELECT COUNT(*) AS n FROM team_requests WHERE id = 77 AND status = 'accepted'`), 0)
})

test('two teams can’t be merged by one ask', async () => {
  const db = hall(['ana', 'ben', 'cy', 'dee'])
  await pair(db, 1, 2)
  await pair(db, 3, 4)
  await assert.rejects(db.ask(1, 3), says(/both on teams/))
  await assert.rejects(db.ask(1, 2), says(/already on a team together/))
})

test('a no stands: they can’t be asked again, but they can still ask', async () => {
  const db = hall(['ana', 'ben'])
  const sent = await db.ask(1, 2)
  await answer(db.d1, (sent as { requestId: number }).requestId, 2, 'declined')
  await assert.rejects(db.ask(1, 2), says(/not this time/))
  assert.deepEqual((await directory(db.d1, H, 1))[0].standing, { state: 'declined' })
  // The one who said no isn't shown it again.
  assert.deepEqual((await directory(db.d1, H, 2))[0].standing, { state: 'none' })
  await pair(db, 2, 1)
  assert.deepEqual(await ids(db, 1), [1, 2])
})

test('one ask at a time, only yours to take back', async () => {
  const db = hall(['ana', 'ben'])
  const { requestId } = (await db.ask(1, 2)) as { requestId: number }
  await assert.rejects(db.ask(1, 2), says(/already asked/))
  await assert.rejects(answer(db.d1, requestId, 2, 'withdrawn'), says(/Not found/))
  await answer(db.d1, requestId, 1, 'withdrawn')
  assert.equal((await db.ask(1, 2)).kind, 'sent')
})

test('a new teammate or a changed plan clears what people confirmed', async () => {
  const db = hall(['ana', 'ben', 'cy'])
  const { teamId } = await pair(db, 1, 2)
  const confirmAll = () => db.exec('UPDATE team_members SET confirmed = 1')
  const confirmed = async () => (await teamFor(db.d1, H, 1))?.members.map((member) => member.confirmed)
  const plan = { name: 'Lanterns', idea: 'A lamp that dims when you should sleep', prizes: ['Acme'], sizeGoal: 4 }

  confirmAll()
  await savePlan(db.d1, teamId, 1, plan)
  assert.deepEqual(await confirmed(), [true, false])
  confirmAll()
  // Only the name: nothing anyone agreed to has moved.
  await savePlan(db.d1, teamId, 1, { ...plan, name: 'Lamps' })
  assert.deepEqual(await confirmed(), [true, true])
  await pair(db, 1, 3)
  assert.deepEqual(await confirmed(), [false, false, false])
})

test('a team can’t be set smaller than it is or bigger than the hackathon allows', async () => {
  const db = hall(['ana', 'ben', 'cy'])
  const { teamId } = await pair(db, 1, 2)
  await pair(db, 1, 3)
  const plan = { name: '', idea: '', prizes: [] }
  await assert.rejects(savePlan(db.d1, teamId, 1, { ...plan, sizeGoal: 2 }), says(/3 of you/))
  await assert.rejects(savePlan(db.d1, teamId, 1, { ...plan, sizeGoal: 5 }), says(/up to 4/))
})

test('leaving frees them, and a team of one ends', async () => {
  const db = hall(['ana', 'ben', 'cy'])
  const { teamId } = await pair(db, 1, 2)
  await pair(db, 1, 3)
  db.exec(`INSERT INTO team_tasks (team_id, text, owner_id) VALUES (${teamId}, 'Slides', 3)`)
  await leave(db.d1, teamId, 3)
  assert.deepEqual(await ids(db, 1), [1, 2])
  assert.equal((await teamFor(db.d1, H, 1))?.tasks[0].owner, null)
  await leaveAll(db.d1, 2)
  assert.equal(await teamFor(db.d1, H, 1), null)
  assert.equal(count(db, 'SELECT COUNT(*) AS n FROM team_tasks'), 0)
  await pair(db, 1, 3)
})

test('only someone who hasn’t confirmed can be taken off, and only by a teammate', async () => {
  const db = hall(['ana', 'ben', 'cy', 'dee'])
  const { teamId } = await pair(db, 1, 2)
  await pair(db, 1, 3)
  await assert.rejects(removeTeammate(db.d1, teamId, 4, 3), says(/Not found/))
  db.exec('UPDATE team_members SET confirmed = 1 WHERE student_id = 2')
  await assert.rejects(removeTeammate(db.d1, teamId, 1, 2), says(/confirmed/))
  await removeTeammate(db.d1, teamId, 1, 3)
  assert.deepEqual(await ids(db, 1), [1, 2])
})

test('the directory never carries an email, and a hidden card stays hidden', async () => {
  const db = hall(['ana', 'ben', 'cy'])
  db.exec(`UPDATE hackathon_entries SET visible = 0 WHERE student_id = 2`)
  const seen = await directory(db.d1, H, 1)
  assert.deepEqual(seen.map((person) => person.name), ['cy'])
  assert.ok(!JSON.stringify(seen).includes('@bu.edu'))
  await assert.rejects(db.ask(1, 2), says(/not in this directory/))
  // Hidden, they can still ask, and then the person asked can see who it is.
  await db.ask(2, 1, 'hi')
  const ben = (await directory(db.d1, H, 1)).find((person) => person.name === 'ben')
  assert.equal(ben?.standing.state, 'received')
})

test('someone the hackathon turned down leaves the directory, and nobody is told why', async () => {
  const db = hall(['ana', 'ben', 'cy'])
  db.exec(`UPDATE hackathon_entries SET application = 'rejected' WHERE student_id = 2; UPDATE hackathon_entries SET application = 'accepted' WHERE student_id = 3`)
  const seen = await directory(db.d1, H, 1)
  assert.deepEqual(seen.map((person) => person.name), ['cy'])
  assert.ok(!/accepted|application/.test(JSON.stringify(seen)))
  await assert.rejects(db.ask(1, 2), says(/not in this directory/))
})

test('a draft is nowhere to be found and can’t be asked, whoever knows its number', async () => {
  const db = hall(['ana', 'ben'])
  db.exec('UPDATE students SET published_at = NULL WHERE id = 2')
  assert.deepEqual(await directory(db.d1, H, 1), [])
  await assert.rejects(db.ask(1, 2), says(/not in this directory/))
})

test('how many they want is their profile’s number, unless this hackathon has its own, and never past its limit', async () => {
  const db = hall(['ana', 'ben', 'cy', 'dee'], { max: 4, looking: 2 })
  db.exec('UPDATE hackathon_entries SET looking = 0 WHERE student_id = 2; UPDATE hackathon_entries SET looking = 1 WHERE student_id = 3; UPDATE students SET looking = 9 WHERE id = 4')
  assert.deepEqual((await directory(db.d1, H, 1)).map(({ name, room }) => [name, room]), [['ben', 0], ['cy', 1], ['dee', 3]])
  await assert.rejects(db.ask(1, 2), says(/not looking/))
})

/** A hall where the first `size` were a team at a hackathon that's over. Only `going` have a card at this one. */
function reunion(names: string[], { size = names.length, going = [1] as number[], over = '2020-02-02', looking = 3 } = {}) {
  const db = hall(names, { looking })
  db.exec(`INSERT INTO hackathons (id, name, starts, ends, location, apply_by, team_max) VALUES (800, 'OldHacks', '2020-02-01', '${over}', 'Boston', '2020-01-10', 4)`)
  db.exec(`INSERT INTO teams (id, hackathon_id, request_id, size_goal) VALUES (70, 800, 7000, 4)`)
  for (let id = 1; id <= size; id++) db.exec(`INSERT INTO team_members (team_id, student_id, hackathon_id) VALUES (70, ${id}, 800)`)
  db.exec(`DELETE FROM hackathon_entries WHERE student_id NOT IN (${going.join()})`)
  const before = async (me = 1) => pastTeams(db.d1, H, me, await directory(db.d1, H, me))
  return { ...db, before }
}

test('an old teammate who isn’t going can be asked, and saying yes puts them down for it', async () => {
  const db = reunion(['ana', 'ben', 'cy'], { size: 2 })
  assert.deepEqual((await db.before()).map(({ hackathon, people }) => [hackathon.name, people.map(({ id, going }) => [id, going])]), [['OldHacks', [[2, false]]]])
  // Someone they've never been on a team with has to be in the directory.
  await assert.rejects(db.ask(1, 3), says(/not in this directory/))
  const sent = (await db.ask(1, 2)) as { requestId: number }
  assert.equal((await db.before())[0].people[0].standing.state, 'sent')
  assert.equal(count(db, 'SELECT COUNT(*) AS n FROM hackathon_entries'), 1)
  await accept(db.d1, sent.requestId, 2)
  assert.deepEqual(await ids(db, 2), [1, 2])
  assert.equal(count(db, 'SELECT COUNT(*) AS n FROM hackathon_entries WHERE student_id = 2'), 1)
  assert.equal((await db.before())[0].people[0].standing.state, 'teammate')
})

test('a yes that comes after the team filled leaves their plans alone', async () => {
  const db = reunion(['ana', 'ben', 'cy'], { size: 2, going: [1, 3] })
  const sent = (await db.ask(1, 2)) as { requestId: number }
  await pair(db, 1, 3)
  db.exec(`UPDATE teams SET size_goal = 2 WHERE hackathon_id = ${H}`)
  await assert.rejects(accept(db.d1, sent.requestId, 2), says(/full/))
  assert.equal(count(db, 'SELECT COUNT(*) AS n FROM hackathon_entries WHERE student_id = 2'), 0)
})

test('it takes a hackathon that’s over, and a profile others may see', async () => {
  const later = reunion(['ana', 'ben'], { over: '2999-01-01' })
  assert.deepEqual(await later.before(), [])
  await assert.rejects(later.ask(1, 2), says(/not in this directory/))
  const db = reunion(['ana', 'ben', 'cy', 'dee'], { going: [1, 4] })
  db.exec(`UPDATE students SET taken_down_at = datetime('now') WHERE id = 2; UPDATE students SET published_at = NULL WHERE id = 3`)
  // Going, with their card hidden: nothing here gives that away.
  db.exec('UPDATE hackathon_entries SET visible = 0 WHERE student_id = 4')
  assert.deepEqual(await db.before(), [])
  await assert.rejects(db.ask(1, 2), says(/not in this directory/))
  await assert.rejects(db.ask(1, 4), says(/not in this directory/))
})

test('the whole old team can be asked at once, and there’s room for every yes', async () => {
  const db = reunion(['ana', 'ben', 'cy', 'dee'], { looking: 1, going: [1, 2] })
  const asked = await askAgain(db.d1, { hackathonId: H, from: 1, past: 800 })
  assert.deepEqual(asked.map(({ to }) => to), [2, 3, 4])
  for (const { to, result } of asked) await accept(db.d1, (result as { requestId: number }).requestId, to)
  assert.deepEqual(await ids(db, 1), [1, 2, 3, 4])
  await assert.rejects(askAgain(db.d1, { hackathonId: H, from: 1, past: 800 }), says(/nobody left/))
})

test('someone on two old teams is listed once, under the later', async () => {
  const db = reunion(['ana', 'ben', 'cy'])
  db.exec(`INSERT INTO hackathons (id, name, starts, ends, location, apply_by, team_max) VALUES (810, 'LaterHacks', '2021-02-01', '2021-02-02', 'Boston', '2021-01-10', 4)`)
  db.exec(`INSERT INTO teams (id, hackathon_id, request_id, size_goal) VALUES (71, 810, 7001, 4)`)
  for (const id of [1, 2]) db.exec(`INSERT INTO team_members (team_id, student_id, hackathon_id) VALUES (71, ${id}, 810)`)
  assert.deepEqual((await db.before()).map(({ hackathon, people }) => [hackathon.name, people.map(({ id }) => id)]), [['LaterHacks', [2]], ['OldHacks', [3]]])
})
