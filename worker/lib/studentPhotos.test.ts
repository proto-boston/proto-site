// npm test: the pictures a student uploads (lib/studentPhotos.ts), against the real schema.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Project } from '../../shared/home.ts'
import { addProject, PHOTO_SQL, PROJECTS_SQL, readPhoto, removePhoto, removeProject, savePhoto, saveProject } from './studentPhotos.ts'
import { testDb } from './testDb.ts'

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])
const PAGE = new TextEncoder().encode('<svg onload="x()">')

function student() {
  const db = testDb()
  for (const id of [1, 2]) db.exec(`INSERT INTO students (id, email, google_sub, name) VALUES (${id}, 's${id}@bu.edu', 'g${id}', 's${id}')`)
  const photo = async () => (await db.d1.prepare(`SELECT ${PHOTO_SQL} FROM students s WHERE s.id = 1`).first<{ photo: string | null }>())!.photo
  const projects = async () => JSON.parse((await db.d1.prepare(`SELECT ${PROJECTS_SQL} FROM students s WHERE s.id = 1`).first<{ projects: string }>())!.projects) as Project[]
  const count = () => (db.raw.prepare('SELECT (SELECT COUNT(*) FROM student_photos) + (SELECT COUNT(*) FROM student_projects) AS n').get() as { n: number }).n
  return { ...db, photo, projects, count }
}
const keyOf = (url: string) => url.split('/').at(-1)!
const says = (pattern: RegExp) => (error: Error) => pattern.test(error.message)

test('there’s no headshot until they upload one, and it comes back as it went in', async () => {
  const db = student()
  assert.equal(await db.photo(), null)
  await savePhoto(db.d1, 1, JPEG)
  const url = (await db.photo())!
  assert.match(url, /^\/api\/home\/photos\/[0-9a-f]{32}$/)
  const kept = await readPhoto(db.d1, keyOf(url))
  assert.equal(kept?.type, 'image/jpeg')
  assert.deepEqual([...kept!.bytes], [...JPEG])
  await removePhoto(db.d1, 1)
  assert.equal(await db.photo(), null)
  assert.equal(await readPhoto(db.d1, keyOf(url)), null)
})

test('a new headshot replaces the last, at a new address, and everything goes with the account', async () => {
  const db = student()
  await savePhoto(db.d1, 1, JPEG)
  const first = (await db.photo())!
  await savePhoto(db.d1, 1, JPEG)
  assert.notEqual(await db.photo(), first)
  assert.equal(await readPhoto(db.d1, keyOf(first)), null)
  await addProject(db.d1, 1, { title: 'Lamp', link: '' }, JPEG)
  assert.equal(db.count(), 2)
  db.exec('DELETE FROM students WHERE id = 1')
  assert.equal(db.count(), 0)
})

test('only a real picture is kept', async () => {
  const db = student()
  await assert.rejects(savePhoto(db.d1, 1, PAGE), says(/isn’t a JPEG/))
  await assert.rejects(addProject(db.d1, 1, { title: 'x', link: '' }, PAGE), says(/isn’t a JPEG/))
  assert.equal(db.count(), 0)
  assert.equal(await readPhoto(db.d1, "' OR 1=1"), null)
})

test('five projects, and only their own to change', async () => {
  const db = student()
  for (const title of ['One', 'Two', 'Three', 'Four', 'Five']) await addProject(db.d1, 1, { title, link: '' }, JPEG)
  await assert.rejects(addProject(db.d1, 1, { title: 'Six', link: '' }, JPEG), says(/You can show 5/))
  const [one] = await db.projects()
  await assert.rejects(saveProject(db.d1, 2, one.id, { title: 'Mine now', link: '' }, null), says(/Not found/))
  await assert.rejects(removeProject(db.d1, 2, one.id), says(/Not found/))
  // New words keep the picture; a new picture gets a new address.
  await saveProject(db.d1, 1, one.id, { title: 'Uno', link: 'https://a.example/' }, null)
  assert.deepEqual((await db.projects())[0], { ...one, title: 'Uno', link: 'https://a.example/' })
  await saveProject(db.d1, 1, one.id, { title: 'Uno', link: '' }, JPEG)
  assert.notEqual((await db.projects())[0].picture, one.picture)
  await removeProject(db.d1, 1, one.id)
  assert.deepEqual((await db.projects()).map(({ title }) => title), ['Two', 'Three', 'Four', 'Five'])
})

test('a project needs no picture', async () => {
  const db = student()
  await addProject(db.d1, 1, { title: 'Lamp', link: 'https://a.example/' }, null)
  await addProject(db.d1, 1, { title: 'Cane', link: 'https://b.example/' }, null)
  assert.deepEqual((await db.projects()).map(({ picture }) => picture), ['', ''])
})
