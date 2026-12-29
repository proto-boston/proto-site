// npm test: who an announcement is for, and who it's emailed to (lib/announcements.ts), against the real schema.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { announcementInput } from '../../shared/announcements.ts'
import { audience, mailingList, mailOf, markRead, posted, unsubscribe } from './announcements.ts'
import { testDb } from './testDb.ts'

const TODAY = '2027-01-10'

/** Ana and Bo joined on January 1st; Ana is going to OneHacks, and Bo was turned down. Cy joined on the 9th. */
function setUp() {
  const db = testDb()
  db.exec(`INSERT INTO hackathons (id, name, starts, ends, location, apply_by, team_max) VALUES (901, 'OneHacks', '2027-02-20', '2027-02-21', 'Boston', '2027-01-10', 4)`)
  for (const [id, name, day] of [[1, 'ana', '01'], [2, 'bo', '01'], [3, 'cy', '09']]) {
    db.exec(`INSERT INTO students (id, email, google_sub, name, created_at) VALUES (${id}, '${name}@bu.edu', 'g${id}', '${name}', '2027-01-${day} 12:00:00')`)
  }
  db.exec(`INSERT INTO hackathon_entries (hackathon_id, student_id, application) VALUES (901, 1, 'sent'), (901, 2, 'rejected')`)
  const post = (title: string, { hackathon = 'NULL', ends = '', day = '05' } = {}) =>
    db.exec(`INSERT INTO announcements (title, body, hackathon_id, ends, created_by, created_at) VALUES ('${title}', 'text', ${hackathon}, '${ends}', 'x', '2027-01-${day} 12:00:00')`)
  const mail = async (id: number) => (await mailOf(db.d1, id, TODAY)).map(({ title }) => title)
  return { ...db, post, mail }
}

test('one for a hackathon reaches only the people going to it', async () => {
  const db = setUp()
  db.post('everyone')
  db.post('onehacks', { hackathon: '901' })
  assert.deepEqual(await db.mail(1), ['onehacks', 'everyone'])
  assert.deepEqual(await db.mail(2), ['everyone'])
  assert.deepEqual(await audience(db.d1, 901), { students: 1, emails: 1 })
  assert.deepEqual((await posted(db.d1)).map(({ hackathon, students }) => [hackathon, students]), [['OneHacks', 1], [null, 3]])
})

test('a new account gets what’s still up, not old news', async () => {
  const db = setUp()
  db.post('old')
  db.post('ended', { ends: '2027-01-08' })
  db.post('still up', { ends: TODAY })
  db.post('new', { day: '10' })
  assert.deepEqual(await db.mail(3), ['new', 'still up'])
  assert.deepEqual(await db.mail(1), ['new', 'still up', 'ended', 'old'])
})

test('reading one is kept, once, and only for one that’s theirs', async () => {
  const db = setUp()
  db.post('everyone')
  db.post('onehacks', { hackathon: '901' })
  await markRead(db.d1, 2, [1, 2, 77])
  await markRead(db.d1, 2, [1])
  assert.deepEqual((await mailOf(db.d1, 2, TODAY)).map(({ read }) => read), [true])
  assert.deepEqual((await posted(db.d1)).map(({ reads }) => reads), [0, 1])
})

test('the email skips anyone off either list, and its link takes them off both', async () => {
  const db = setUp()
  db.exec(`INSERT INTO members (name, email, school, field, year, track, unsubscribe_token, unsubscribed) VALUES ('bo', 'bo@bu.edu', 'BU', 'CS', 'First year', 'build', 'bo-token', 1), ('cy', 'cy@bu.edu', 'BU', 'CS', 'First year', 'build', 'cy-token', 0)`)
  const list = await mailingList(db.d1, null)
  assert.deepEqual(list.map(({ name }) => name), ['ana', 'cy'])
  // The same link the next time.
  assert.deepEqual(await mailingList(db.d1, null), list)
  await unsubscribe(db.d1, list[1].unsubscribeToken)
  await unsubscribe(db.d1, 'nobody')
  assert.deepEqual((await mailingList(db.d1, null)).map(({ name }) => name), ['ana'])
  assert.equal((db.raw.prepare(`SELECT unsubscribed FROM members WHERE email = 'cy@bu.edu'`).get() as { unsubscribed: number }).unsubscribed, 1)
  assert.deepEqual(await audience(db.d1, null), { students: 3, emails: 1 })
})

test('a link is a web address or a page of ours', () => {
  const ok = (link: string) => announcementInput.safeParse({ title: 'a', body: 'b', picture: '', link, hackathonId: null, ends: '' }).success
  for (const link of ['', '/hackathons', 'https://lu.ma/x', 'http://example.com/a?b=1']) assert.ok(ok(link), link)
  for (const link of ['javascript:alert(1)', '//evil.com', '/\\evil.com', 'example', 'https://x y.com', 'data:text/html,a']) assert.ok(!ok(link), link)
})
