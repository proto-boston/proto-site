// npm test: how a hackathon went (lib/results.ts), against the real schema.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resultInput } from '../../shared/home.ts'
import { openResult, saveResult } from './results.ts'
import { PROFILE_SQL, profileOf, type ProfileRow } from './studentProfile.ts'
import { testDb } from './testDb.ts'

const DAY_AFTER = '2027-02-22'
const ICON = 'https://d112y698adiu2z.cloudfront.net/photos/a.png'
const found = async () => [{ name: 'OneHacks 2027', url: 'https://onehacks.devpost.com/', icon: ICON, day: '2027-02-21' }]
const says = (pattern: RegExp) => (error: Error) => pattern.test(error.message)

/** Students 1 to 4 went to OneHacks: 1 and 2 as a team, 3 alone, and 4 was turned down. */
function weekend() {
  const db = testDb()
  db.exec(`INSERT INTO hackathons (id, name, starts, ends, location, apply_by, team_max) VALUES (901, 'OneHacks', '2027-02-20', '2027-02-21', 'Boston', '2027-01-10', 4)`)
  for (const id of [1, 2, 3, 4]) {
    db.exec(`INSERT INTO students (id, email, google_sub, name) VALUES (${id}, 's${id}@bu.edu', 'g${id}', 's${id}')`)
    db.exec(`INSERT INTO hackathon_entries (hackathon_id, student_id, application) VALUES (901, ${id}, '${id === 4 ? 'rejected' : ''}')`)
  }
  db.exec(`INSERT INTO team_requests (id, hackathon_id, from_id, to_id, status) VALUES (5, 901, 1, 2, 'accepted')`)
  db.exec(`INSERT INTO teams (id, hackathon_id, request_id, name, size_goal) VALUES (7, 901, 5, 'Lamp', 2)`)
  for (const id of [1, 2]) db.exec(`INSERT INTO team_members (team_id, student_id, hackathon_id) VALUES (7, ${id}, 901)`)
  const wins = async (id: number) => profileOf((await db.d1.prepare(`SELECT ${PROFILE_SQL} FROM students s WHERE s.id = ?`).bind(id).first<ProfileRow>())!).awards.map(({ hackathon, prize, icon, day }) => [hackathon, prize, icon, day])
  return { ...db, wins, asked: async (id: number, today = DAY_AFTER) => (await openResult(db.d1, id, today))?.name ?? null }
}

test('it’s asked from the day after, for ninety days, and not of someone who was turned down', async () => {
  const db = weekend()
  assert.equal(await db.asked(1, '2027-02-21'), null)
  assert.equal(await db.asked(1), 'OneHacks')
  assert.equal(await db.asked(1, '2027-05-22'), 'OneHacks')
  assert.equal(await db.asked(1, '2027-05-23'), null)
  assert.equal(await db.asked(4), null)
  assert.deepEqual(await openResult(db.d1, 1, DAY_AFTER), { id: 901, name: 'OneHacks', team: 'Lamp', teammates: ['s2'] })
})

test('one teammate’s win is the whole team’s, with the icon, and nobody on it is asked again', async () => {
  const db = weekend()
  await saveResult(db.d1, 1, 901, { prizes: ['Best Hardware', 'Best Rookie'], project: 'Lamp' }, found, DAY_AFTER)
  const won = [['OneHacks', 'Best Hardware', ICON, '2027-02-21'], ['OneHacks', 'Best Rookie', ICON, '2027-02-21']]
  assert.deepEqual([await db.wins(1), await db.wins(2), await db.wins(3)], [won, won, []])
  assert.deepEqual([await db.asked(1), await db.asked(2), await db.asked(3)], [null, null, 'OneHacks'])
  await assert.rejects(saveResult(db.d1, 2, 901, { prizes: ['Best Hat'], project: '' }, found, DAY_AFTER), says(/been answered/))
})

test('a no is only theirs, and an icon that can’t be found stops nothing', async () => {
  const db = weekend()
  await saveResult(db.d1, 1, 901, { prizes: [], project: '' }, found, DAY_AFTER)
  assert.deepEqual([await db.asked(1), await db.asked(2)], [null, 'OneHacks'])
  await saveResult(db.d1, 2, 901, { prizes: ['Best Hat'], project: '' }, () => Promise.reject(new Error('shut')), DAY_AFTER)
  assert.deepEqual(await db.wins(1), [['OneHacks', 'Best Hat', '', '2027-02-21']])
  await assert.rejects(saveResult(db.d1, 4, 901, { prizes: ['Best Hat'], project: '' }, found, DAY_AFTER), says(/been answered/))
})

test('the same win from the board takes the place of theirs', async () => {
  const db = weekend()
  await saveResult(db.d1, 3, 901, { prizes: ['Best Hat'], project: '' }, found, DAY_AFTER)
  db.exec(`INSERT INTO student_awards (student_id, source, hackathon, prize, link) VALUES (3, 'proto', 'OneHacks', 'best hat', '/wins/1')`)
  assert.deepEqual((await db.wins(3)).map(([, prize]) => prize), ['best hat'])
})

test('prizes are a line each, up to five', () => {
  const read = (prizes: string) => resultInput.safeParse({ prizes, project: '' }).data?.prizes
  assert.deepEqual(read(' Best Hat \r\n\n Best Hat\nBest Lamp '), ['Best Hat', 'Best Lamp'])
  assert.deepEqual(read(''), [])
  assert.equal(read('1\n2\n3\n4\n5\n6'), undefined)
})
