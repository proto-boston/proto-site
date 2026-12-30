// npm test: which hackathons a student is going to (lib/plans.ts), against the real schema.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { goTo, notGoing, savePace } from './plans.ts'
import { accept, ask } from './teams.ts'
import { testDb } from './testDb.ts'

const OPEN = [
  { id: 901, name: 'OneHacks' },
  { id: 902, name: 'TwoHacks' },
]

function student() {
  const db = testDb()
  for (const { id, name } of [...OPEN, { id: 900, name: 'OldHacks' }]) {
    db.exec(`INSERT INTO hackathons (id, name, starts, ends, location, apply_by, team_max) VALUES (${id}, '${name}', '2027-02-20', '2027-02-21', 'Boston', '2027-01-10', 3)`)
  }
  for (const id of [1, 2]) db.exec(`INSERT INTO students (id, email, google_sub, name, published_at) VALUES (${id}, 's${id}@bu.edu', 'g${id}', 's${id}', datetime('now'))`)
  const go = async (...ids: number[]) => {
    for (const id of ids) await goTo(db.d1, id, 1, { looking: null, visible: true })
  }
  const going = () => (db.raw.prepare('SELECT hackathon_id AS id FROM hackathon_entries WHERE student_id = 1 ORDER BY id').all() as { id: number }[]).map(({ id }) => id)
  return { ...db, go, going }
}
const says = (pattern: RegExp) => (error: Error) => pattern.test(error.message)

test('saving a pace keeps every hackathon, and what was set for one', async () => {
  const db = student()
  await db.go(901, 902)
  await goTo(db.d1, 901, 1, { looking: 1, visible: false })
  await savePace(db.d1, 1, { pace: 'all-in', looking: 2, wants: 'A designer.' })
  assert.deepEqual(db.going(), [901, 902])
  assert.deepEqual({ ...db.raw.prepare('SELECT looking, visible FROM hackathon_entries WHERE hackathon_id = 901').get() }, { looking: 1, visible: 0 })
  const me = db.raw.prepare('SELECT pace, looking, wants, planned_at FROM students WHERE id = 1').get() as { pace: string; looking: number; wants: string; planned_at: string | null }
  assert.ok(me.pace === 'all-in' && me.looking === 2 && me.wants === 'A designer.' && me.planned_at)
})

test('not going takes the card down from that one only', async () => {
  const db = student()
  await db.go(900, 901, 902)
  await notGoing(db.d1, 901, 1)
  assert.deepEqual(db.going(), [900, 902])
})

test('not going takes the open asks with it, but a team has to be left first', async () => {
  const db = student()
  await db.go(901, 902)
  for (const { id } of OPEN) await goTo(db.d1, id, 2, { looking: null, visible: true })
  await ask(db.d1, { hackathonId: 901, from: 2, to: 1, note: '' })
  await notGoing(db.d1, 901, 1)
  assert.equal((db.raw.prepare('SELECT status FROM team_requests').get() as { status: string }).status, 'withdrawn')
  const sent = (await ask(db.d1, { hackathonId: 902, from: 2, to: 1, note: '' })) as { requestId: number }
  await accept(db.d1, sent.requestId, 1)
  await assert.rejects(notGoing(db.d1, 902, 1), says(/Leave your team/))
  assert.deepEqual(db.going(), [902])
})

test('a hackathon’s own number never goes past its largest team', async () => {
  const db = student()
  await goTo(db.d1, 901, 1, { looking: 9, visible: true })
  assert.equal((db.raw.prepare('SELECT looking FROM hackathon_entries').get() as { looking: number }).looking, 2)
})
