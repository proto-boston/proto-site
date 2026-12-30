// npm test: the live room's rules (hub.ts), the messages it reads (shared/live.ts), and what's kept
// of what people say (speech.ts), with sockets, a clock and storage of the test's own.

import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { ADDRESS_MAX, anchorOf, CLOSED, EDGE, type FromRoom, LIVE_MAX, readMessage, WATCH_MAX } from '../../shared/live.ts'
import { SAY_MAX } from '../../shared/protoverse.ts'
import { BLOCKED } from '../lib/blockedWords.ts'
import { moderateVerse, verseReports } from '../lib/reports.ts'
import { testDb } from '../lib/testDb.ts'
import type { Member } from '../lib/verse.ts'
import { Hub, type Socket, type Who } from './hub.ts'
import { shownBy } from './shown.ts'
import { KEPT_FOR, reportSpeech, Speech } from './speech.ts'

const student = (id: number, more: Partial<Who> = {}): Who => ({ student: id, can: true, inside: true, public: true, ...more })
const visitor: Who = { student: null, can: false, inside: false, public: false }

class Wire implements Socket {
  heard: FromRoom[] = []
  code = 0
  kept: unknown = null
  send(text: string) {
    if (this.code) throw new Error('closed')
    this.heard.push(JSON.parse(text) as FromRoom)
  }
  close(code: number) {
    this.code = code
  }
  serializeAttachment(value: unknown) {
    this.kept = structuredClone(value)
  }
  deserializeAttachment() {
    return structuredClone(this.kept)
  }
  /** What's come since last asked, by kind. */
  take(kind?: FromRoom['t']) {
    const all = this.heard.filter(({ t }) => !kind || t === kind)
    this.heard = []
    return all
  }
}

function room() {
  const said: string[] = []
  const stopped = new Set<number>()
  const shown = { places: new Set([anchorOf('project|plant.example')]), projects: new Set([11]) }
  let time = 1_000_000
  let timers: { run: () => void; at: number }[] = []
  const around = {
    now: () => time,
    later: (run: () => void, after: number) => void timers.push({ run, at: time + after }),
    may: async (id: number) => !stopped.has(id),
    keep: (_: number, text: string) => said.push(text),
    shown: () => shown,
  }
  const hub = new Hub(around)
  const pass = (ms: number) => {
    const end = time + ms
    for (;;) {
      const next = timers.toSorted((a, b) => a.at - b.at)[0]
      if (!next || next.at > end) break
      time = next.at
      timers = timers.filter((one) => one !== next)
      next.run()
    }
    time = end
  }
  const join = (who: Who) => {
    const wire = new Wire()
    hub.open(wire, who)
    return wire
  }
  const send = (wire: Wire, message: object | string) => hub.message(wire, typeof message === 'string' ? message : JSON.stringify(message))
  const move = (wire: Wire, x: number, z = 0) => send(wire, { t: 'move', x, z, heading: 0, doing: 'run' })
  return { hub, around, said, stopped, pass, join, send, move, waiting: () => timers.length }
}

test('a message is read, tidied or refused', () => {
  const read = (message: unknown) => readMessage(JSON.stringify(message), SAY_MAX)
  assert.deepEqual(read({ t: 'move', x: 900, z: -1.23456, heading: Math.PI * 3, doing: 'run', extra: 1 }), { t: 'move', x: EDGE, z: -1.23, heading: 3.14, doing: 'run', by: 0 })
  assert.deepEqual(read({ t: 'move', x: 0, z: 0, heading: 0, doing: 'moonwalk' }), { t: 'move', x: 0, z: 0, heading: 0, doing: 'idle', by: 0 })
  assert.deepEqual(read({ t: 'say', text: '  Two\n\nlines \t here ' }), { t: 'say', text: 'Two lines here' })
  assert.deepEqual(read({ t: 'look', project: null }), { t: 'look', project: null })
  // What they're beside is a whole number that fits, or nothing.
  assert.deepEqual([4_000_000_000, 2 ** 32, 1.5, -1, '7', undefined].map((by) => (read({ t: 'move', x: 0, z: 0, heading: 0, doing: 'idle', by }) as { by: number }).by), [4_000_000_000, 0, 0, 0, 0, 0])
  for (const bad of [null, 4, [], {}, { t: 'move', x: '1', z: 0, heading: 0, doing: 'run' }, { t: 'move', x: null, z: 0, heading: 0, doing: 'run' }, { t: 'react', doing: 'sit' }, { t: 'say', text: '   ' }, { t: 'say', text: 'a'.repeat(SAY_MAX + 1) }, { t: 'look', project: -1 }, { t: 'look' }, { t: 'joined' }])
    assert.equal(read(bad), null, JSON.stringify(bad))
  assert.equal(readMessage('{"t":"move","x":1e999,"z":0,"heading":0,"doing":"run"}', SAY_MAX), null)
  assert.equal(readMessage('nonsense', SAY_MAX), null)
})

test('students see each other, and a visitor sees only who is public', async () => {
  const { join, move, pass, send } = room()
  const [maya, watcher] = [join(student(1)), join(visitor)]
  assert.deepEqual(maya.take(), [{ t: 'welcome', you: 1, at: 1_000_000, here: [], watching: 0 }])
  await move(maya, 3)
  assert.equal(watcher.take('joined').length, 1)

  const hidden = join(student(2, { public: false }))
  assert.deepEqual(hidden.take(), [{ t: 'welcome', you: 2, at: 1_000_000, here: [[1, 3, 0, 0, 'run', null, 0]], watching: 1 }])
  await move(hidden, 5)
  pass(200)
  await move(hidden, 6)
  await send(hidden, { t: 'react', doing: 'wave' })
  await send(hidden, { t: 'look', project: 7 })
  await send(hidden, { t: 'say', text: 'Hello' })
  assert.deepEqual(maya.take().map(({ t }) => t), ['joined', 'joined', 'moves', 'react', 'look', 'say'])
  assert.deepEqual(watcher.take(), [])
  assert.deepEqual(join(visitor).take(), [{ t: 'welcome', you: null, at: 1_000_200, here: [[1, 3, 0, 0, 'run', null, 0]], watching: 2 }])
  assert.deepEqual((join(student(3)).take()[0] as FromRoom & { t: 'welcome' }).here.map(([id, , , , , look]) => [id, look]), [[1, null], [2, 7]])
})

test('moves go out together, at most ten times a second, and with none there is no timer', async () => {
  const { join, move, pass, waiting } = room()
  const [a, b, watcher] = [join(student(1)), join(student(2)), join(visitor)]
  await move(a, 0)
  await move(b, 0)
  watcher.take()
  for (let turn = 1; turn <= 40; turn++) {
    pass(25)
    if (turn % 4 === 0) await move(a, turn)
    if (turn % 4 === 1) await move(b, turn)
  }
  pass(100)
  const batches = watcher.take('moves') as (FromRoom & { t: 'moves' })[]
  assert.ok(batches.length >= 9 && batches.length <= 11, `${batches.length} batches`)
  for (const [index, batch] of batches.entries()) if (index) assert.ok(batch.at - batches[index - 1].at >= 100)
  assert.equal(batches.flatMap(({ moves }) => moves).filter(([id]) => id === 1).at(-1)![1], 40)
  pass(5000)
  watcher.take()
  assert.equal(waiting(), 0)
  pass(60_000)
  assert.deepEqual(watcher.take(), [])
})

test('one person in two tabs is one person', async () => {
  const { join, move, pass, hub } = room()
  const watcher = join(visitor)
  const one = join(student(1))
  await move(one, 1)
  const two = join(student(1))
  await move(two, 4)
  hub.closed(one)
  pass(100)
  assert.deepEqual(watcher.take().map(({ t }) => t), ['welcome', 'joined', 'moves'])
  // The second hadn't to move to keep them here.
  const three = join(student(1))
  hub.closed(two)
  assert.deepEqual(watcher.take(), [])
  hub.closed(three)
  assert.deepEqual(watcher.take(), [{ t: 'left', person: 1 }])

  const tabs = Array.from({ length: 5 }, () => join(student(1)))
  assert.deepEqual(tabs.map(({ code }) => code), [CLOSED.elsewhere, 0, 0, 0, 0])
})

test('too much, too long or nonsense is dropped, then closed', async () => {
  const { join, move, pass, send } = room()
  const [fast, watcher] = [join(student(1)), join(visitor)]
  for (let x = 0; x < 30; x++) await move(fast, x)
  assert.equal(fast.code, 0)
  pass(100)
  // Ten got through: the first joined, and the last of the rest is where they are.
  assert.deepEqual((watcher.take('moves') as (FromRoom & { t: 'moves' })[]).at(-1)!.moves.map(([, x]) => x), [9])
  for (let x = 0; x < 60; x++) await move(fast, x)
  assert.equal(fast.code, CLOSED.limits)
  assert.deepEqual(watcher.take('left'), [{ t: 'left', person: 1 }])

  const long = join(student(2))
  await send(long, { t: 'say', text: 'é'.repeat(300) })
  assert.equal(long.code, CLOSED.limits)
  const loud = join(visitor)
  for (let i = 0; i < 4; i++) await move(loud, i)
  assert.equal(loud.code, CLOSED.limits)

  // At the pace a page sends, nobody is ever over, even when the network bunches them.
  const fair = join(student(3))
  for (let i = 0; i < 300; i++) {
    if (i % 3 === 0) pass(300)
    await move(fair, i % 50)
  }
  assert.equal(fair.code, 0)
})

test('speech: one every two seconds however many tabs, no blocked words, and not once stopped', async () => {
  const { join, move, pass, said, send, stopped } = room()
  const [one, two, friend] = [join(student(1)), join(student(1)), join(student(2))]
  await move(one, 0)
  await move(two, 0)
  await move(friend, 1)
  for (const wire of [one, two, friend]) wire.take()
  await Promise.all([send(one, { t: 'say', text: 'First' }), send(two, { t: 'say', text: 'Second' })])
  assert.deepEqual(friend.take(), [{ t: 'say', id: 1, person: 1, text: 'First' }])
  assert.deepEqual(two.take('unsaid'), [{ t: 'unsaid', why: 'soon' }])
  assert.equal(one.take('say').length, 1)
  pass(2000)
  await send(one, { t: 'say', text: `You ${BLOCKED[3]}` })
  assert.deepEqual(one.take(), [{ t: 'unsaid', why: 'unkind' }])
  await send(one, { t: 'say', text: 'Third' })
  assert.equal(friend.take('say').length, 1)
  assert.deepEqual(said, ['First', 'Third'])

  pass(2000)
  stopped.add(1)
  await send(one, { t: 'say', text: 'Fourth' })
  assert.deepEqual(one.take('unsaid'), [{ t: 'unsaid', why: 'stopped' }])
  assert.deepEqual([one.code, two.code], [CLOSED.again, CLOSED.again])
  assert.deepEqual(friend.take(), [{ t: 'left', person: 1 }])
  assert.equal(said.length, 2)
})

test('the page hears how many are watching: a number, and not often', () => {
  const { hub, join, pass, waiting } = room()
  const maya = join(student(1))
  join(student(2, { can: false }))
  const watchers = Array.from({ length: 5 }, () => join(visitor))
  assert.deepEqual(watchers.map((wire) => (wire.heard[0] as FromRoom & { t: 'welcome' }).watching), [1, 2, 3, 4, 5])
  maya.take()
  for (let i = 0; i < 3; i++) {
    pass(1000)
    hub.closed(watchers[i])
  }
  assert.deepEqual(maya.take(), [])
  pass(1000)
  assert.deepEqual(maya.take(), [{ t: 'watching', watching: 2 }])
  hub.closed(watchers[3])
  pass(3999)
  assert.deepEqual(maya.take(), [])
  pass(1)
  assert.deepEqual(maya.take(), [{ t: 'watching', watching: 1 }])
  assert.deepEqual(watchers[4].take('watching').at(-1), { t: 'watching', watching: 1 })
  // With nobody coming or going there's no timer, so the room can sleep.
  assert.equal(waiting(), 0)
})

test('it wakes knowing who was here', async () => {
  const { around, hub, join, move, pass, send } = room()
  const [a, b, watcher] = [join(student(1)), join(student(2, { public: false })), join(visitor)]
  await move(a, 1)
  await move(b, 2)
  await send(b, { t: 'look', project: 9 })
  pass(200)
  await move(a, 3)
  pass(200)
  for (const wire of [a, b, watcher]) wire.take()

  const woken = new Hub(around)
  woken.wake([a, b, watcher])
  assert.deepEqual([a, b, watcher].flatMap((wire) => wire.take()), [])
  const late = new Wire()
  woken.open(late, student(3))
  assert.deepEqual((late.take()[0] as FromRoom & { t: 'welcome' }).here, [[1, 3, 0, 0, 'run', null, 0], [2, 2, 0, 0, 'run', 9, 0]])
  woken.closed(a)
  assert.deepEqual(watcher.take(), [{ t: 'left', person: 1 }])
  assert.equal(hub.size, 3)
})

test('a visitor isn’t told of a place or a project the public page doesn’t have', async () => {
  const { join, pass, send } = room()
  const [maya, theo, eve] = [join(student(1)), join(student(2)), join(visitor)]
  const stand = (by: string) => send(maya, { t: 'move', x: 2, z: 3, heading: 0, doing: 'idle', by: anchorOf(by) })
  await stand('project|plant.example')
  assert.deepEqual((eve.take('joined')[0] as FromRoom & { t: 'joined' }).person, [1, 2, 3, 0, 'idle', null, anchorOf('project|plant.example')])
  for (const secret of ['hackathons|901', 'hackathons:901|team-7', 'search:health|found', 'project|github.com/felix/game']) {
    pass(500)
    theo.take()
    eve.take()
    await stand(secret)
    assert.deepEqual((theo.take('moves')[0] as FromRoom & { t: 'moves' }).moves, [[1, 2, 3, 0, 'idle', 0, anchorOf(secret)]])
    const [heard] = eve.take('moves') as (FromRoom & { t: 'moves' })[]
    assert.deepEqual(heard.moves, [[1, 0, 0, 0, 'idle', 0, 0xffffffff]])
    // Nor by someone who comes in later.
    assert.ok(!JSON.stringify(join(visitor).take()).includes(String(anchorOf(secret))))
  }
  await send(maya, { t: 'look', project: 13 })
  await send(maya, { t: 'look', project: 11 })
  assert.deepEqual(eve.take('look').map((one) => (one as FromRoom & { t: 'look' }).project), [null, 11])
  await send(maya, { t: 'say', text: 'Hello' })
  assert.equal((theo.take('say')[0] as FromRoom & { t: 'say' }).id, 1)
  // The time, and not a number that counts.
  assert.ok((eve.take('say')[0] as FromRoom & { t: 'say' }).id >= 1_000_000)
})

test('what a visitor can be told of is interests, and public students’ projects', async () => {
  const db = testDb()
  for (const [id, open, up] of [[1, 1, `datetime('now')`], [2, 0, `datetime('now')`], [3, 1, 'NULL']]) db.exec(`INSERT INTO students (id, email, google_sub, name, public, published_at) VALUES (${id}, 's${id}@bu.edu', 'g${id}', 'N', ${open}, ${up})`)
  db.exec(`INSERT INTO student_projects (id, student_id, title, link, hidden) VALUES (11, 1, 'A', 'https://www.plant.example/', 0), (12, 1, 'B', 'https://b.example', 1), (13, 2, 'C', 'https://c.example', 0), (14, 3, 'D', 'https://d.example', 0)`)
  const { places, projects } = await shownBy(db.d1)
  assert.deepEqual([...projects], [11])
  const has = (name: string) => places.has(anchorOf(name))
  assert.deepEqual(['project|plant.example', 'interests|Health', 'interests|open', 'project|b.example', 'project|c.example', 'project|d.example', 'hackathons|901'].map(has), [true, true, true, false, false, false, false])
})

test('one network can’t take every place to watch from', () => {
  const { hub, join } = room()
  for (let i = 0; i < ADDRESS_MAX; i++) join({ ...visitor, from: 5 })
  assert.equal(hub.hasRoom({ ...visitor, from: 5 }), false)
  assert.equal(hub.hasRoom({ ...visitor, from: 6 }), true)
})

test('it has a limit, and visitors can’t take every place', () => {
  const { hub, join } = room()
  for (let i = 0; i < WATCH_MAX; i++) join(visitor)
  assert.equal(hub.hasRoom(visitor), false)
  assert.equal(hub.hasRoom(student(1)), true)
  for (let i = 0; i < LIVE_MAX; i++) join(student(i + 1))
  assert.equal(hub.size, LIVE_MAX + WATCH_MAX)
  assert.equal(hub.hasRoom(student(999)), false)
})

test('a report copies the words, and the board sees it with the others', async () => {
  const raw = new DatabaseSync(':memory:')
  let alarm: number | null = null
  const speech = new Speech({
    sql: {
      exec: (query, ...values) => {
        const statement = raw.prepare(query)
        const rows = statement.columns().length ? statement.all(...values) : (statement.run(...values), [])
        return { toArray: () => rows as Record<string, unknown>[] }
      },
    },
    getAlarm: async () => alarm,
    setAlarm: async (at) => void (alarm = at),
  })
  const at = Date.UTC(2027, 0, 10, 20)
  const first = speech.add({ student: 1, text: 'Something rude', at })
  await speech.watch(at)
  const second = speech.add({ student: 2, text: 'Hi', at: at + 60_000 })
  await speech.watch(at + 60_000)
  assert.equal(alarm, at + KEPT_FOR)
  const said = speech.find(first, at + 5000)

  const db = testDb()
  for (const id of [1, 2, 3]) db.exec(`INSERT INTO students (id, email, google_sub, name, published_at) VALUES (${id}, 's${id}@bu.edu', 'g${id}', 'Student ${id}', datetime('now'))`)
  const member = (id: number): Member => ({ id, stage: 'published' })
  await reportSpeech(db.d1, member(2), said, { reason: 'spam', note: 'One' })
  await reportSpeech(db.d1, member(2), said, { reason: 'spam', note: 'Again' })
  await reportSpeech(db.d1, member(3), said, { reason: 'spam', note: '' })
  await assert.rejects(reportSpeech(db.d1, member(1), said, { reason: 'spam', note: '' }), /yours/)
  await assert.rejects(reportSpeech(db.d1, member(3), null, { reason: 'spam', note: '' }), /too long ago/)
  const [item, ...rest] = await verseReports(db.d1)
  assert.equal(rest.length, 0)
  assert.deepEqual([item.what, item.text, item.author.name, item.closedBy, item.reports.map(({ note }) => note)], ['speech', 'Something rude', 'Student 1', null, ['', 'Again']])
  await moderateVerse(db.d1, 'speech', item.id, false, 'board@bu.edu')
  assert.equal((await verseReports(db.d1))[0].closedBy, 'board@bu.edu')

  // Ten minutes on, it can't be read, and the alarm deletes it and comes back for the next.
  assert.equal(speech.find(first, at + KEPT_FOR), null)
  await speech.forget(at + KEPT_FOR)
  assert.equal(alarm, at + 60_000 + KEPT_FOR)
  assert.equal(speech.find(second, at + KEPT_FOR)?.text, 'Hi')
  alarm = null
  await speech.forget(at + 60_000 + KEPT_FOR)
  assert.equal(alarm, null)
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM speech').get()!.n, 0)
})

test('the migration keeps the reports there were', () => {
  const db = testDb(42)
  db.exec(`INSERT INTO students (id, email, google_sub, name) VALUES (1, 'a@bu.edu', 'g', 'A')`)
  db.exec(`INSERT INTO protoverse_posts (id, student_id, kind, text) VALUES (5, 1, 'talk', 'Hi')`)
  db.exec(`INSERT INTO protoverse_reports (id, post_id, reporter_id, reason, note, closed_at, closed_by) VALUES (9, 5, 1, 'spam', 'Note', '2027-01-01', 'b')`)
  const before = db.raw.prepare('SELECT * FROM protoverse_reports').get()
  db.migrate('0042_protoverse_speech.sql')
  assert.deepEqual({ ...db.raw.prepare('SELECT * FROM protoverse_reports').get() }, { ...before, speech_id: null })
  assert.throws(() => db.exec(`INSERT INTO protoverse_reports (reporter_id, reason) VALUES (1, 'spam')`), /CHECK/)
})
