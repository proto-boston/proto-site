// npm test: which hackathons a student is going to (lib/plans.ts), against the real schema.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { goTo, notGoing, savePlans } from './plans.ts'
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
  const save = (hackathons: number[], over = {}) => savePlans(db.d1, 1, { hackathons, pace: 'medium', looking: 2, wants: '', ...over }, OPEN)
  const going = () => (db.raw.prepare('SELECT hackathon_id AS id FROM hackathon_entries WHERE student_id = 1 ORDER BY id').all() as { id: number }[]).map(({ id }) => id)
  return { ...db, save, going }
}
const says = (pattern: RegExp) => (error: Error) => pattern.test(error.message)

test('saving makes it exactly those, keeps what was set for one already there, and none is fine', async () => {
  const db = student()
  await goTo(db.d1, 900, 1, { looking: null, visible: true })
  await db.save([901, 902])
  await goTo(db.d1, 901, 1, { looking: 1, visible: false })
  await db.save([901], { pace: 'all-in' })
  // The one that's over isn't theirs to change here, so its card stays.
  assert.deepEqual(db.going(), [900, 901])
  assert.deepEqual({ ...db.raw.prepare('SELECT looking, visible FROM hackathon_entries WHERE hackathon_id = 901').get() }, { looking: 1, visible: 0 })
  await db.save([])
  assert.deepEqual(db.going(), [900])
  const me = db.raw.prepare('SELECT pace, planned_at FROM students WHERE id = 1').get() as { pace: string; planned_at: string | null }
  assert.ok(me.pace === 'medium' && me.planned_at)
})

test('one that isn’t on the list changes nothing', async () => {
  const db = student()
  await assert.rejects(db.save([901, 77]), says(/isn’t on the list/))
  assert.deepEqual(db.going(), [])
})

test('not going takes the open asks with it, but a team has to be left first', async () => {
  const db = student()
  await db.save([901, 902])
  for (const { id } of OPEN) await goTo(db.d1, id, 2, { looking: null, visible: true })
  await ask(db.d1, { hackathonId: 901, from: 2, to: 1, note: '' })
  await notGoing(db.d1, 901, 1)
  assert.equal((db.raw.prepare('SELECT status FROM team_requests').get() as { status: string }).status, 'withdrawn')
  const sent = (await ask(db.d1, { hackathonId: 902, from: 2, to: 1, note: '' })) as { requestId: number }
  await accept(db.d1, sent.requestId, 1)
  await assert.rejects(notGoing(db.d1, 902, 1), says(/Leave your team/))
  await assert.rejects(db.save([]), says(/team for TwoHacks/))
  assert.deepEqual(db.going(), [902])
})

test('a hackathon’s own number never goes past its largest team', async () => {
  const db = student()
  await goTo(db.d1, 901, 1, { looking: 9, visible: true })
  assert.equal((db.raw.prepare('SELECT looking FROM hackathon_entries').get() as { looking: number }).looking, 2)
})
