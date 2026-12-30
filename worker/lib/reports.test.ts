// npm test: reporting a card and what the board can do about one (lib/reports.ts), against the real schema.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { goTo } from './plans.ts'
import { closeReport, hidePhoto, hideProject, report, reports, setDown } from './reports.ts'
import { addProject, readPhoto, savePhoto, saveProject } from './studentPhotos.ts'
import { ask, directory } from './teams.ts'
import { testDb } from './testDb.ts'

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])
const says = (pattern: RegExp) => (error: Error) => pattern.test(error.message)

/** Students 1 to 3 are published and going to hackathon 901; student 4 is a draft. */
async function room() {
  const db = testDb()
  db.exec(`INSERT INTO hackathons (id, name, starts, ends, location, apply_by, team_max) VALUES (901, 'OneHacks', '2027-02-20', '2027-02-21', 'Boston', '2027-01-10', 4)`)
  for (const id of [1, 2, 3, 4]) db.exec(`INSERT INTO students (id, email, google_sub, name, published_at) VALUES (${id}, 's${id}@bu.edu', 'g${id}', 's${id}', ${id === 4 ? 'NULL' : `datetime('now')`})`)
  for (const id of [1, 2, 3]) await goTo(db.d1, 901, id, { looking: null, visible: true })
  const seen = async (by: number) => (await directory(db.d1, 901, by)).map(({ name }) => name).toSorted()
  return { ...db, seen }
}

test('one open report each, the open ones first, and never about yourself or someone nobody can see', async () => {
  const db = await room()
  await report(db.d1, { from: 1, about: 2, reason: 'spam', note: 'first' })
  await report(db.d1, { from: 1, about: 2, reason: 'fake', note: 'second' })
  await report(db.d1, { from: 3, about: 2, reason: 'other', note: '' })
  await assert.rejects(report(db.d1, { from: 1, about: 1, reason: 'other', note: '' }), says(/That’s you/))
  await assert.rejects(report(db.d1, { from: 1, about: 4, reason: 'other', note: '' }), says(/isn’t there/))
  assert.deepEqual((await reports(db.d1)).map(({ note, reason, reporter }) => [reporter?.name, reason, note]), [['s3', 'other', ''], ['s1', 'fake', 'second']])
  const [latest] = await reports(db.d1)
  await closeReport(db.d1, latest.id, 'board@example.com')
  assert.deepEqual((await reports(db.d1)).map(({ closedBy }) => closedBy), [null, 'board@example.com'])
  // Dealt with, so the same person can send another; the old one can't be opened over it.
  await report(db.d1, { from: 3, about: 2, reason: 'spam', note: '' })
  await assert.rejects(closeReport(db.d1, latest.id, null), says(/newer one/))
})

test('a profile that’s down leaves the directory with its open invites, and comes back', async () => {
  const db = await room()
  await ask(db.d1, { hackathonId: 901, from: 2, to: 1, note: '' })
  await setDown(db.d1, 2, true)
  assert.deepEqual(await db.seen(1), ['s3'])
  assert.equal((db.raw.prepare('SELECT status FROM team_requests').get() as { status: string }).status, 'withdrawn')
  await assert.rejects(ask(db.d1, { hackathonId: 901, from: 1, to: 2, note: '' }))
  await setDown(db.d1, 2, false)
  assert.deepEqual(await db.seen(1), ['s2', 's3'])
  await assert.rejects(setDown(db.d1, 77, true), says(/deleted/))
})

test('a hidden picture is gone for everyone but the portal, until there’s a new one', async () => {
  const db = await room()
  await savePhoto(db.d1, 2, JPEG)
  await addProject(db.d1, 2, { title: 'Lamp', link: '' }, JPEG)
  const card = async () => (await directory(db.d1, 901, 1)).find(({ id }) => id === 2)!
  const before = await card()
  const keys = [before.photo!, before.projects[0].picture].map((url) => url.split('/').at(-1)!)
  await hidePhoto(db.d1, 2, true)
  await hideProject(db.d1, before.projects[0].id, true)
  assert.deepEqual([(await card()).photo, (await card()).projects], [null, []])
  for (const key of keys) {
    assert.equal(await readPhoto(db.d1, key), null)
    assert.ok(await readPhoto(db.d1, key, true))
  }
  // New words don't bring a hidden picture back; a new picture does.
  await saveProject(db.d1, 2, before.projects[0].id, { title: 'Lamp 2', link: '' }, null)
  assert.equal((await card()).projects.length, 0)
  await saveProject(db.d1, 2, before.projects[0].id, { title: 'Lamp 2', link: '' }, JPEG)
  await savePhoto(db.d1, 2, JPEG)
  assert.ok((await card()).photo && (await card()).projects.length === 1)
})

test('deleting an account takes the reports about it, and leaves the ones it sent', async () => {
  const db = await room()
  await report(db.d1, { from: 1, about: 2, reason: 'spam', note: '' })
  await report(db.d1, { from: 2, about: 3, reason: 'spam', note: '' })
  db.exec('DELETE FROM students WHERE id = 2')
  assert.deepEqual((await reports(db.d1)).map(({ student, reporter }) => [student.name, reporter]), [['s3', null]])
})
