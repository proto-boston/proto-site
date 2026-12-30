// npm test: the Protoverse (lib/verse.ts, and the board's side in lib/reports.ts), against the real schema.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DRAWING, postInput, type PostInput } from '../../shared/protoverse.ts'
import { BLOCKED, hasBlockedWord } from './blockedWords.ts'
import { moderateVerse, setMuted, verseReports } from './reports.ts'
import { testDb } from './testDb.ts'
import { addPost, addReply, deletePost, deleteReply, like, newsOf, publicPicture, readNews, reportVerse, setLook, setPublic, setSolved, verseOf, type Member } from './verse.ts'

const TODAY = '2027-01-10'
const KEY = 'a'.repeat(32)
const says = (pattern: RegExp) => (error: Error) => pattern.test(error.message)
const member = (id: number, stage: Member['stage'] = 'published'): Member => ({ id, stage })
const post = (words: Partial<PostInput> = {}): PostInput => ({ kind: 'talk', text: 'Hello', project: null, topics: [], drawing: null, ...words })
const why = { reason: 'spam' as const, note: '' }

/** Students 1 to 5 are published, 3 isn't public, and 6 is a draft. 1 and 2 are a team. */
function world() {
  const db = testDb()
  db.exec(`INSERT INTO hackathons (id, name, starts, ends, location, apply_by, team_max) VALUES (901, 'OneHacks', '2027-02-20', '2027-02-21', 'Boston', '2027-01-10', 4)`)
  for (const [id, name] of [[1, 'Maya Okafor'], [2, 'Theo Lindqvist'], [3, 'Felix Adeyemi'], [4, 'Sam Whitfield'], [5, 'Hana Mori'], [6, 'Dev Patel']] as const) {
    db.exec(`INSERT INTO students (id, email, google_sub, name, brings, skills, public, published_at) VALUES
      (${id}, 's${id}@bu.edu', 'g${id}', '${name}', '["Health"]', '["Soldering"]', ${id === 3 ? 0 : 1}, ${id === 6 ? 'NULL' : `datetime('now')`})`)
  }
  db.exec(`INSERT INTO student_projects (id, student_id, title, key, content_type, bytes) VALUES (11, 1, 'Plant', '${KEY}', 'image/png', x'89'), (13, 3, 'Game', '${'b'.repeat(32)}', 'image/png', x'89')`)
  for (const id of [1, 2, 3]) db.exec(`INSERT INTO hackathon_entries (hackathon_id, student_id) VALUES (901, ${id})`)
  db.exec(`INSERT INTO team_requests (id, hackathon_id, from_id, to_id, status) VALUES (5, 901, 1, 2, 'accepted')`)
  db.exec(`INSERT INTO teams (id, hackathon_id, request_id, name, size_goal) VALUES (7, 901, 5, 'Lamp', 3)`)
  for (const id of [1, 2]) db.exec(`INSERT INTO team_members (team_id, student_id, hackathon_id) VALUES (7, ${id}, 901)`)
  const see = (id: number | null, post = 0) => verseOf(db.d1, id === null ? null : member(id, id === 6 ? 'draft' : 'published'), { today: TODAY, post })
  return { ...db, see }
}

test('a visitor gets first names of public students, and no skills or teams', async () => {
  const db = world()
  await addPost(db.d1, member(3), post({ project: 13 }))
  const hers = await addPost(db.d1, member(1), post({ kind: 'help', topics: ['Health'] }))
  await addReply(db.d1, member(3), hers.id, 'Try this')
  await setSolved(db.d1, member(1), hers.id, { solved: true, helper: 3 })

  const out = await db.see(null)
  assert.equal(out.me, null)
  assert.deepEqual(out.people.map((person) => person.name), ['Maya', 'Theo', 'Sam', 'Hana'])
  assert.ok(out.people.every((person) => person.skills.length === 0))
  // Not where anyone is going, nor the list to guess from.
  assert.ok(out.people.every(({ going }) => going.length === 0))
  assert.deepEqual(out.hackathons, [])
  assert.deepEqual(out.teams, [])
  // The next one is no secret. So few going would say who, so it's not said how many.
  assert.deepEqual(out.departure, { id: 901, name: 'OneHacks', starts: '2027-02-20', going: null, applied: null })
  assert.deepEqual(out.projects.map((project) => [project.id, project.picture]), [[11, `/api/protoverse/pictures/${KEY}`]])
  assert.deepEqual(out.posts.map((item) => [item.id, item.replies.length, item.solved, item.helper]), [[hers.id, 0, true, null]])
  assert.doesNotMatch(JSON.stringify(out), /bu\.edu|Okafor|Felix|Soldering|Lamp/)
  assert.ok(await publicPicture(db.d1, KEY))
  assert.equal(await publicPicture(db.d1, 'b'.repeat(32)), null)

  db.exec(`UPDATE hackathon_entries SET application = 'sent' WHERE student_id = 2`)
  const inside = await db.see(2)
  assert.deepEqual(inside.departure, { id: 901, name: 'OneHacks', starts: '2027-02-20', going: 3, applied: 1 })
  assert.deepEqual(inside.me, { id: 2, can: true, stopped: false, public: true, asked: [] })
  assert.equal(inside.people.length, 5)
  assert.deepEqual(inside.people[0], { id: 1, name: 'Maya Okafor', look: null, interests: ['Health'], going: [{ hackathon: 901, team: 7, open: true }], skills: ['Soldering'] })
  assert.deepEqual(inside.teams, [{ id: 7, hackathon: 901, name: 'Lamp', people: [1, 2], room: 1 }])
  assert.deepEqual(inside.posts.map((item) => [item.person, item.project, item.helper]), [[1, null, 3], [3, 13, null]])
})

test('a draft sees what a visitor does, can turn public off and change their person, and can’t post', async () => {
  const db = world()
  await setPublic(db.d1, 6, false)
  await setLook(db.d1, 1, { hair: 1, outfit: 1, skin: 1, locks: 1, top: 1, trim: 1, legs: 1, shoes: 1 })
  const out = await db.see(6)
  assert.deepEqual(out.me, { id: 6, can: false, stopped: false, public: false, asked: [] })
  assert.equal(out.people.length, 4)
  assert.equal(out.people[0].look?.hair, 1)
  await assert.rejects(addPost(db.d1, member(6, 'draft'), post()), says(/Publish your profile/))
  await assert.rejects(like(db.d1, member(6, 'draft'), 11, true), says(/Publish your profile/))
})

test('hidden projects and taken-down students are gone from the world', async () => {
  const db = world()
  await addPost(db.d1, member(1), post({ kind: 'update', project: 11 }))
  db.exec('UPDATE student_projects SET hidden = 1 WHERE id = 11')
  let out = await db.see(2)
  assert.deepEqual([out.projects.map((project) => project.id), out.posts[0].project], [[13], null])
  assert.equal(await publicPicture(db.d1, KEY), null)
  db.exec(`UPDATE students SET taken_down_at = datetime('now') WHERE id = 1`)
  out = await db.see(2)
  assert.deepEqual([out.posts, out.people.some((person) => person.id === 1)], [[], false])
})

test('a post is about their own project, and takes what its kind needs', async () => {
  const db = world()
  await assert.rejects(addPost(db.d1, member(2), post({ kind: 'update', project: 11 })), says(/your own projects/))
  const drawn = await addPost(db.d1, member(2), post({ kind: 'drawing', text: '', drawing: '1'.repeat(DRAWING.w * DRAWING.h) }))
  assert.match(drawn.at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/)
  assert.equal(postInput.safeParse(post({ kind: 'help' })).success, false)
})

test('anyone can say something about a project, and only the people who made it hear', async () => {
  const db = world()
  // 4 has the same project on their card, by its link; 5 has another with no link, like the game's.
  db.exec(`UPDATE student_projects SET link = 'https://plant.example' WHERE id = 11`)
  db.exec(`INSERT INTO student_projects (id, student_id, title, link) VALUES (14, 4, 'Plant', 'https://plant.example'), (15, 5, 'Lamp', '')`)
  const heard = async () => Promise.all([1, 2, 3, 4, 5].map(async (id) => (await newsOf(db.d1, id)).map(({ kind, text }) => [kind, text])))

  const said = await addPost(db.d1, member(2), post({ project: 11, text: 'It droops well' }))
  assert.equal((await db.see(1)).posts[0].project, 11)
  assert.deepEqual(await heard(), [[['feedback', 'It droops well']], [], [], [['feedback', 'It droops well']], []])
  await addPost(db.d1, member(2), post({ project: 13, text: 'Fun' }))
  assert.deepEqual((await heard())[2], [['feedback', 'Fun']])
  assert.deepEqual((await heard())[4], [])
  // Nor someone whose profile isn't up, though anybody can put any link on theirs.
  db.exec(`INSERT INTO student_projects (id, student_id, title, link) VALUES (16, 6, 'Plant', 'https://plant.example')`)
  await addPost(db.d1, member(2), post({ project: 11, text: 'Again' }))
  assert.deepEqual(await newsOf(db.d1, 6), [])
  // Talking about your own tells nobody.
  await addPost(db.d1, member(5), post({ project: 15 }))
  assert.deepEqual((await heard())[4], [])
  await deletePost(db.d1, member(2), said.id)
  assert.deepEqual((await heard())[0], [['feedback', 'Again']])
  db.exec(`UPDATE student_projects SET hidden = 1 WHERE id = 13`)
  await assert.rejects(addPost(db.d1, member(2), post({ project: 13 })), says(/isn’t there any more/))
})

test('it says who you’ve asked and are waiting on, and whether you’ve been stopped', async () => {
  const db = world()
  db.exec(`INSERT INTO team_requests (hackathon_id, from_id, to_id, status) VALUES (901, 3, 1, 'pending'), (901, 3, 2, 'declined'), (901, 2, 3, 'pending')`)
  assert.deepEqual((await db.see(3)).me?.asked.map(({ hackathon, person }) => [hackathon, person]), [[901, 1]])
  db.exec(`UPDATE students SET muted_at = datetime('now') WHERE id = 3`)
  const { me } = await db.see(3)
  assert.deepEqual([me?.can, me?.stopped], [false, true])
  assert.deepEqual([(await db.see(6)).me?.can, (await db.see(6)).me?.stopped], [false, false])
})

test('a link to a post finds it, however many have come since', async () => {
  const db = world()
  const first = await addPost(db.d1, member(1), post({ text: 'The first' }))
  for (let i = 0; i < 100; i++) db.exec(`INSERT INTO protoverse_posts (student_id, kind, text, topics) VALUES (2, 'talk', 'Later', '[]')`)
  assert.ok(!(await db.see(2)).posts.some(({ id }) => id === first.id))
  const { posts } = await db.see(2, first.id)
  assert.equal(posts.length, 101)
  assert.equal(posts.at(-1)?.id, first.id)
  // Only if it's one they could see.
  db.exec(`UPDATE students SET public = 0 WHERE id = 1`)
  assert.ok(!(await db.see(null, first.id)).posts.some(({ id }) => id === first.id))
})

test('ten posts and thirty replies an hour, counting ones they’ve deleted', async () => {
  const db = world()
  for (let i = 0; i < 10; i++) await addPost(db.d1, member(1), post())
  await deletePost(db.d1, member(1), 1)
  await assert.rejects(addPost(db.d1, member(1), post()), says(/That’s 10 posts this hour\. Try again later\./))
  for (let i = 0; i < 30; i++) await addReply(db.d1, member(2), 2, 'yes')
  await assert.rejects(addReply(db.d1, member(2), 2, 'yes'), says(/30 replies this hour/))
  db.exec(`UPDATE protoverse_posts SET created_at = datetime('now', '-61 minutes')`)
  await addPost(db.d1, member(1), post())
})

test('slurs are refused, whole words only, disguises included', async () => {
  const db = world()
  const word = BLOCKED[2]
  const disguised = word.replace('a', '4').replace('o', '0').toUpperCase()
  for (const text of [word, `you ${disguised}!`, `${word}s`]) assert.ok(hasBlockedWord(text))
  for (const text of ['Hello there!', `x${word}x`, 'Retardant spray, 3 of 4 coats']) assert.equal(hasBlockedWord(text), false)
  await assert.rejects(addPost(db.d1, member(1), post({ text: disguised })), says(/keep it kind/))
  await addPost(db.d1, member(1), post())
  await assert.rejects(addReply(db.d1, member(2), 1, word), says(/keep it kind/))
})

test('a reply and a thank you are news, and only a question of theirs is solved by someone who replied', async () => {
  const db = world()
  const asked = await addPost(db.d1, member(1), post({ kind: 'help', topics: ['Health'], text: 'How?' }))
  await addReply(db.d1, member(1), asked.id, 'bump')
  await addReply(db.d1, member(2), asked.id, 'Like this')
  assert.deepEqual((await newsOf(db.d1, 1)).map((item) => [item.kind, item.person.name, item.text, item.read]), [['reply', 'Theo Lindqvist', 'Like this', false]])

  await assert.rejects(setSolved(db.d1, member(2), asked.id, { solved: true, helper: null }), says(/Only whoever asked/))
  await assert.rejects(setSolved(db.d1, member(1), asked.id, { solved: true, helper: 4 }), says(/someone who replied/))
  await assert.rejects(setSolved(db.d1, member(1), asked.id, { solved: true, helper: 1 }), says(/someone who replied/))
  await setSolved(db.d1, member(1), asked.id, { solved: true, helper: 2 })
  const [thanks] = await newsOf(db.d1, 2)
  assert.deepEqual([thanks.kind, thanks.post, thanks.text], ['thanks', asked.id, 'How?'])
  await readNews(db.d1, 1, [thanks.id])
  assert.equal((await newsOf(db.d1, 2))[0].read, false)
  await readNews(db.d1, 2, [thanks.id])
  await setSolved(db.d1, member(1), asked.id, { solved: true, helper: 2 })
  assert.deepEqual((await newsOf(db.d1, 2)).map((item) => item.read), [true])
  await setSolved(db.d1, member(1), asked.id, { solved: false, helper: 2 })
  assert.deepEqual([await newsOf(db.d1, 2), (await db.see(1)).posts[0].solved], [[], false])

  const talk = await addPost(db.d1, member(1), post())
  await assert.rejects(setSolved(db.d1, member(1), talk.id, { solved: true, helper: null }), says(/Only a question/))
})

test('three different people’s reports hide a post, its author still sees it, and Keep brings it back', async () => {
  const db = world()
  const bad = await addPost(db.d1, member(1), post({ text: 'Buy this' }))
  const shown = async (id: number | null) => (await db.see(id)).posts.length
  await assert.rejects(reportVerse(db.d1, member(1), 'post', bad.id, why), says(/yours/))
  for (const id of [2, 2, 3]) await reportVerse(db.d1, member(id), 'post', bad.id, why)
  assert.equal(await shown(2), 1)
  await reportVerse(db.d1, member(4), 'post', bad.id, why)
  assert.deepEqual([await shown(null), await shown(2), await shown(1)], [0, 0, 1])

  const [item] = await verseReports(db.d1)
  assert.deepEqual([item.what, item.text, item.hidden, item.closedBy, item.reports.length, item.author.name], ['post', 'Buy this', true, null, 3, 'Maya Okafor'])
  await moderateVerse(db.d1, 'post', bad.id, false, 'board@bu.edu')
  assert.equal(await shown(null), 1)
  assert.equal((await verseReports(db.d1))[0].closedBy, 'board@bu.edu')

  await moderateVerse(db.d1, 'post', bad.id, true, 'board@bu.edu')
  assert.deepEqual([await shown(null), await shown(1)], [0, 0])
})

test('a reported reply is hidden the same way', async () => {
  const db = world()
  const first = await addPost(db.d1, member(1), post())
  const reply = await addReply(db.d1, member(5), first.id, 'rude')
  for (const id of [1, 2, 3]) await reportVerse(db.d1, member(id), 'reply', reply.id, why)
  assert.equal((await db.see(2)).posts[0].replies.length, 0)
  assert.equal((await db.see(5)).posts[0].replies.length, 1)
  assert.deepEqual((await newsOf(db.d1, 1)), [])
  await moderateVerse(db.d1, 'reply', reply.id, false, 'board@bu.edu')
  assert.equal((await db.see(2)).posts[0].replies.length, 1)
})

test('they delete their own, and replies on their own post; a reported one keeps its words for the board', async () => {
  const db = world()
  const first = await addPost(db.d1, member(1), post())
  const second = await addPost(db.d1, member(1), post({ text: 'reported' }))
  const reply = await addReply(db.d1, member(2), first.id, 'hi')
  await assert.rejects(deletePost(db.d1, member(2), first.id), says(/isn’t there/))
  await assert.rejects(deleteReply(db.d1, member(4), reply.id), says(/isn’t there/))
  await deleteReply(db.d1, member(1), reply.id)
  await reportVerse(db.d1, member(2), 'post', second.id, why)
  await deletePost(db.d1, member(1), first.id)
  await deletePost(db.d1, member(1), second.id)
  assert.deepEqual([(await db.see(1)).posts, await newsOf(db.d1, 1)], [[], []])
  const kept = await db.d1.prepare('SELECT text FROM protoverse_posts ORDER BY id').all<{ text: string }>()
  assert.deepEqual(kept.results.map((row) => row.text), ['', 'reported'])
  assert.equal((await verseReports(db.d1))[0].deleted, true)
})

test('upvotes go on and off, are counted, and three make a project bright', async () => {
  const db = world()
  await assert.rejects(like(db.d1, member(1), 11, true), says(/yours/))
  for (const id of [2, 2, 4]) await like(db.d1, member(id), 11, true)
  const plant = async (id: number) => (await db.see(id)).projects[0]
  assert.deepEqual([(await plant(2)).likes, (await plant(2)).bright, (await plant(2)).liked, (await plant(5)).liked], [2, false, true, false])
  // One from long ago still counts, but it isn't rising.
  await db.d1.prepare("UPDATE protoverse_likes SET created_at = datetime('now', '-9 days') WHERE student_id = 2").run()
  assert.deepEqual([(await plant(2)).likes, (await plant(2)).rising], [2, 1])
  await like(db.d1, member(5), 11, true)
  assert.equal((await plant(5)).bright, true)
  await like(db.d1, member(5), 11, false)
  assert.deepEqual([(await plant(5)).bright, (await plant(5)).liked], [false, false])
})

test('someone the board has stopped can look but not post, until it lets them', async () => {
  const db = world()
  await addPost(db.d1, member(1), post())
  await setMuted(db.d1, 2, true)
  assert.equal((await db.see(2)).me?.can, false)
  await assert.rejects(addPost(db.d1, member(2), post()), says(/stopped you posting/))
  await assert.rejects(addReply(db.d1, member(2), 1, 'hi'), says(/stopped you posting/))
  await setMuted(db.d1, 2, false)
  await addReply(db.d1, member(2), 1, 'hi')
})
