// npm test: a student's uploaded photo (lib/studentPhotos.ts), against the real schema.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PHOTO_SQL, readPhoto, removePhoto, savePhoto } from './studentPhotos.ts'
import { testDb } from './testDb.ts'

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])

function student() {
  const db = testDb()
  db.exec(`INSERT INTO students (id, email, google_sub, name, avatar_url, show_photo) VALUES (1, 'ana@bu.edu', 'g1', 'Ana', 'https://x/ana', 0)`)
  const shown = async () => (await db.d1.prepare(`SELECT ${PHOTO_SQL}, s.show_photo FROM students s WHERE s.id = 1`).first<{ avatar_url: string; show_photo: number }>())!
  const count = () => (db.raw.prepare('SELECT COUNT(*) AS n FROM student_photos').get() as { n: number }).n
  return { ...db, shown, count }
}
const keyOf = (url: string) => url.split('/').at(-1)!

test('an uploaded photo stands in for the Google one, and shows; taken down, the Google one is back', async () => {
  const db = student()
  assert.equal((await db.shown()).avatar_url, 'https://x/ana')
  assert.equal(await savePhoto(db.d1, 1, JPEG), true)
  const { avatar_url, show_photo } = await db.shown()
  assert.match(avatar_url, /^\/api\/home\/photos\/[0-9a-f]{32}$/)
  assert.equal(show_photo, 1)
  const photo = await readPhoto(db.d1, keyOf(avatar_url))
  assert.equal(photo?.type, 'image/jpeg')
  assert.deepEqual([...photo!.bytes], [...JPEG])
  await removePhoto(db.d1, 1)
  assert.equal((await db.shown()).avatar_url, 'https://x/ana')
  assert.equal(await readPhoto(db.d1, keyOf(avatar_url)), null)
})

test('a new photo replaces the last, at a new address, and goes with the account', async () => {
  const db = student()
  await savePhoto(db.d1, 1, JPEG)
  const first = (await db.shown()).avatar_url
  await savePhoto(db.d1, 1, JPEG)
  assert.notEqual((await db.shown()).avatar_url, first)
  assert.equal(await readPhoto(db.d1, keyOf(first)), null)
  assert.equal(db.count(), 1)
  db.exec('DELETE FROM students WHERE id = 1')
  assert.equal(db.count(), 0)
})

test('only a real picture is kept', async () => {
  const db = student()
  assert.equal(await savePhoto(db.d1, 1, new TextEncoder().encode('<svg onload="x()">')), false)
  assert.equal(db.count(), 0)
  assert.equal(await readPhoto(db.d1, "' OR 1=1"), null)
})
