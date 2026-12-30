// npm test: other people's movement made smooth, and the page's side of the live room, against a
// pretend network, clock and socket.

import assert from 'node:assert/strict'
import { afterEach, beforeEach, mock, test } from 'node:test'
import { anchorOf, CLOSED, EDGE, type FromRoom, type Here, type Spot, type ToRoom } from '../../shared/live.ts'
import { seeded } from '../student/skyline.ts'
import { DELAY, Live, type LiveEvents, Track, waitFor } from './live.ts'
import { SIDE } from './space.ts'

const FRAME = 1000 / 60
const SPEED = 5.2

/** Someone's walk sent as the page sends it, through a network that's late by up to `jitter` each way and a room that sends every 100 ms. `path` is where they are, by milliseconds. */
function watch(path: (at: number) => Spot, { jitter = 0, seed = 5, length = 4000, lost = null as ((at: number) => boolean) | null } = {}) {
  const random = seeded(seed)
  const inbox: { at: number; sample: Spot & { at: number } }[] = []
  let [lastSent, lastHere, lastFlush] = [-Infinity, 0, 0]
  let before = ''
  for (let now = 0; now < length; now += FRAME) {
    const place = path(now)
    if (now - lastSent < 96 || JSON.stringify(place) === before) continue
    ;[lastSent, before] = [now, JSON.stringify(place)]
    if (lost?.(now)) continue
    // In order, as a socket keeps them, and the room's clock is hours from this page's.
    const stamp = (lastHere = Math.max(lastHere, now + 20 + random() * jitter))
    const flush = Math.ceil(stamp / 100) * 100
    lastFlush = Math.max(lastFlush, flush + 20 + random() * jitter)
    inbox.push({ at: lastFlush, sample: { ...place, at: stamp + 7_200_000 } })
  }
  const track = new Track()
  const frames: (Spot & { at: number })[] = []
  for (let now = 0; now < length; now += FRAME) {
    while (inbox.length && inbox[0].at <= now) {
      const { at, sample } = inbox.shift()!
      track.hear(sample, at)
      if (!frames.length) frames.push({ ...track.read(at), at })
    }
    if (frames.length) frames.push({ ...track.read(now), at: now })
  }
  const speeds = frames.slice(2).map((frame, i) => (Math.hypot(frame.x - frames[i + 1].x, frame.z - frames[i + 1].z) / FRAME) * 1000)
  return { frames, speeds }
}

const run = (at: number): Spot => ({ x: -10 + (at / 1000) * SPEED, z: 0, heading: 1, doing: 'run' })

test('someone running is drawn running evenly at 60 frames a second', () => {
  for (const [jitter, most] of [[0, 0.05], [30, 0.2]] as const) {
    for (const seed of [1, 2, 3, 4]) {
      const { frames, speeds } = watch(run, { jitter, seed })
      const steady = speeds.slice(60)
      const worst = Math.max(...steady.map((speed) => Math.abs(speed / SPEED - 1)))
      assert.ok(worst < most, `${jitter} ms of jitter: a frame ${Math.round(worst * 100)}% off`)
      const last = frames.at(-1)!
      const behind = ((run(last.at).x - last.x) / SPEED) * 1000
      assert.ok(behind > DELAY && behind < DELAY + 200, `${Math.round(behind)} ms behind`)
      assert.ok(frames.slice(60).every(({ doing }) => doing === 'run'))
    }
  }
})

test('they set off without sliding, stop where they stopped, and turn the short way', () => {
  const path = (at: number): Spot => (at < 1500 ? { x: 0, z: 0, heading: 3, doing: 'idle' } : at < 2500 ? { x: ((at - 1500) / 1000) * SPEED, z: 0, heading: -3, doing: 'run' } : { x: SPEED, z: 0, heading: -3, doing: 'idle' })
  const { frames, speeds } = watch(path, { jitter: 20 })
  assert.ok(frames.filter(({ at }) => at < 1500).every(({ x, doing }) => x === 0 && doing === 'idle'))
  assert.ok(Math.max(...speeds) < SPEED * 1.6)
  assert.ok(Math.max(...frames.map(({ x }) => x)) < SPEED + 0.25)
  const end = frames.at(-1)!
  assert.deepEqual([Math.round(end.x * 1000) / 1000, end.doing], [SPEED, 'idle'])
  assert.ok(frames.every(({ heading }) => Math.abs(heading) >= 3))
})

test('a place that never comes is guessed, and nobody jumps when it was wrong', () => {
  const corner = (at: number): Spot => (at < 2000 ? run(at) : { x: run(2000).x, z: ((at - 2000) / 1000) * SPEED, heading: 0, doing: 'run' })
  const { speeds } = watch(corner, { jitter: 20, lost: (at) => at > 1900 && at < 2150 })
  assert.ok(Math.max(...speeds.slice(30)) < SPEED * 2.6, `${Math.max(...speeds.slice(30))}`)

  // Someone whose connection died stops after a step, and doesn't run on the spot.
  const { frames } = watch(run, { lost: (at) => at > 1000, length: 3000 })
  assert.equal(frames.at(-1)!.doing, 'idle')
  assert.ok(frames.at(-1)!.x < run(1000).x + 0.9)
})

test('two places in a bunch don’t throw anyone, and a long way is a jump', () => {
  const track = new Track()
  const at = (x: number, when: number) => ({ x, z: 0, heading: 0, doing: 'run' as const, at: when })
  track.hear(at(0, 1000), 0)
  track.hear(at(0.5, 1003), 3)
  let now = 3
  let most = 0
  for (; now < 600; now += FRAME) most = Math.max(most, track.read(now).x)
  assert.ok(most < 1.4, `${most}`)
  track.hear(at(40, 1600), 600)
  assert.equal(track.read(601).x, 40)
})

test('it waits longer each time, never the same for everyone, and longest when it’s full', () => {
  assert.deepEqual([0, 1, 2, 3, 10].map((tries) => waitFor(tries, 1006, 1)), [1000, 2000, 4000, 8000, 60_000])
  assert.equal(waitFor(2, 1006, 0), 2000)
  assert.ok(waitFor(0, CLOSED.full, 0) >= 60_000)
  assert.ok(waitFor(0, CLOSED.again, 1) <= 500)
})

// ---- The connection --------------------------------------------------------------------------------

class Pretend extends EventTarget {
  static OPEN = 1
  static all: Pretend[] = []
  readyState = 1
  sent: ToRoom[] = []
  constructor() {
    super()
    Pretend.all.push(this)
  }
  send(text: string) {
    if (text !== 'ping') this.sent.push(JSON.parse(text) as ToRoom)
  }
  close() {
    this.readyState = 3
  }
  hear(message: FromRoom) {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) }))
  }
  drop(code: number) {
    this.readyState = 3
    this.dispatchEvent(Object.assign(new Event('close'), { code }))
  }
}

const page = Object.assign(new EventTarget(), { hidden: false })
const globals = globalThis as unknown as Record<string, unknown>
const real = globals.WebSocket
beforeEach(() => {
  Pretend.all = []
  page.hidden = false
  Object.assign(globals, { WebSocket: Pretend, document: page, window: new EventTarget() })
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
})
afterEach(() => {
  mock.timers.reset()
  globals.WebSocket = real
  delete globals.document
  delete globals.window
})

function open() {
  const log: unknown[][] = []
  const note = (name: string) => (...args: unknown[]) => void log.push([name, ...args])
  const middles = new Map<number, { x: number; z: number }>()
  const events: LiveEvents = { whereIs: (by) => middles.get(by) ?? null, onHere: note('here'), onReact: note('react'), onSay: note('say'), onLook: note('look'), onUnsaid: note('unsaid'), onReady: note('ready'), onWatching: note('watching') }
  const live = new Live(events, 'ws://test')
  const take = () => log.splice(0)
  return { live, take, middles, socket: () => Pretend.all.at(-1)! }
}
const theo: Here = [2, 1, 1, 0, 'idle', null, 0]
const spot = (x: number) => ({ x, z: 0, heading: 0, doing: 'run' as const, by: 0 })

test('it says where you are when that changes, ten times a second, and what you have open after it', () => {
  const { live, take, socket } = open()
  live.move(spot(0), 0)
  live.look(7)
  assert.equal(live.say('Hi'), false)
  assert.deepEqual(socket().sent, [])
  socket().hear({ t: 'welcome', you: 1, at: 0, here: [theo], watching: 0 })
  assert.deepEqual(take(), [['here', [2]], ['ready', true]])
  for (let now = 0; now <= 1000; now += 10) live.move(spot(now < 500 ? now / 100 : 5), now)
  const moves = socket().sent.filter(({ t }) => t === 'move')
  assert.ok(moves.length >= 5 && moves.length <= 6, `${moves.length}`)
  assert.deepEqual(socket().sent[1], { t: 'look', project: 7 })
  assert.equal(live.say('Hi'), true)
  assert.deepEqual(live.at(2, 5000), { x: 1, z: 1, heading: 0, doing: 'idle' })
  assert.equal(live.at(3, 5000), null)
  socket().hear({ t: 'look', person: 2, project: 7 })
  assert.deepEqual(live.lookingAt([6, 7]), [2])
  socket().hear({ t: 'react', person: 1, doing: 'wave' })
  socket().hear({ t: 'react', person: 2, doing: 'wave' })
  assert.deepEqual(take(), [['look', 2, 7], ['react', 2, 'wave']])
  live.close()
  assert.deepEqual(take(), [])
})

test('a dropped connection comes back, and people stay for a moment', () => {
  const { live, take, socket } = open()
  live.move(spot(3), 0)
  socket().hear({ t: 'welcome', you: 1, at: 0, here: [theo], watching: 0 })
  live.move(spot(3), 0)
  take()
  socket().drop(1006)
  assert.deepEqual(take(), [['ready', false]])
  mock.timers.tick(1000)
  assert.equal(Pretend.all.length, 2)
  // Still in the old connection's name there: where you are is sent all the same.
  socket().hear({ t: 'welcome', you: 1, at: 0, here: [[1, 0, 0, 0, 'idle', null, 0], theo], watching: 0 })
  live.move(spot(3), 10)
  assert.equal(socket().sent.length, 1)
  take()
  // This time it doesn't, and they go.
  socket().drop(1006)
  mock.timers.tick(5000)
  assert.ok(take().some(([name, people]) => name === 'here' && (people as number[]).length === 0))
  live.close()
})

test('someone beside a project is beside it on every field, wherever that field has put it', () => {
  const { live, take, middles, socket } = open()
  const boat = anchorOf('projects|boat')
  assert.ok(boat > 0 && boat !== anchorOf('projects|plant'))
  middles.set(boat, { x: 40, z: -10 })
  socket().hear({ t: 'welcome', you: 1, at: 0, here: [[2, 1, 2, 0, 'idle', null, boat]], watching: 0 })
  assert.deepEqual(live.at(2, 5000), { x: 41, z: -8, heading: 0, doing: 'idle' })
  // Laid out another way.
  middles.set(boat, { x: 0, z: 5 })
  live.relaid(5000)
  assert.deepEqual(live.at(2, 5010), { x: 1, z: 7, heading: 0, doing: 'idle' })
  // Not on this one at all: they're still here, only nowhere in particular.
  middles.clear()
  live.relaid(5020)
  assert.equal(live.at(2, 5030), null)
  assert.deepEqual(take().filter(([name]) => name === 'here'), [['here', [2]]])
  middles.set(boat, { x: 3, z: 3 })
  socket().hear({ t: 'moves', at: 6000, moves: [[2, 0, 0, 0, 'idle', 0, boat]] })
  assert.deepEqual(live.at(2, 9000), { x: 3, z: 3, heading: 0, doing: 'idle' })
  live.close()
})

test('the room’s edge is the ground’s', () => assert.equal(EDGE, SIDE / 2))

test('it knows how many are watching, and nobody once the connection has gone', () => {
  const { live, take, socket } = open()
  socket().hear({ t: 'welcome', you: null, at: 0, here: [], watching: 3 })
  socket().hear({ t: 'watching', watching: 3 })
  socket().hear({ t: 'watching', watching: 5 })
  assert.deepEqual(take().filter(([name]) => name === 'watching'), [['watching', 3], ['watching', 5]])
  socket().drop(1006)
  mock.timers.tick(4000)
  assert.deepEqual(take().filter(([name]) => name === 'watching'), [['watching', 0]])
  live.close()
})

test('it leaves when nobody is looking, and comes back when they do', () => {
  const { live, socket } = open()
  socket().hear({ t: 'welcome', you: 1, at: 0, here: [theo], watching: 0 })
  const look = (hidden: boolean) => {
    page.hidden = hidden
    page.dispatchEvent(new Event('visibilitychange'))
  }
  look(true)
  mock.timers.tick(5000)
  look(false)
  mock.timers.tick(20_000)
  assert.equal(Pretend.all.length, 1)
  look(true)
  mock.timers.tick(15_000)
  assert.equal(socket().readyState, 3)
  mock.timers.tick(300_000)
  assert.equal(Pretend.all.length, 1)
  look(false)
  assert.equal(Pretend.all.length, 2)
  live.close()
  mock.timers.tick(300_000)
  assert.equal(Pretend.all.length, 2)
})
