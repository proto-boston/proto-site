// The other people who are here right now: a connection to the live room (worker/live) and each one's
// movement, made smooth. The room sends places about ten times a second. A Track keeps the last few
// and gives back where someone was a moment ago, between two it knows, so they walk evenly at any
// frame rate. If the room can't be reached nothing says so: the world goes on with its residents.

import { CLOSED, type FromRoom, type Here, LIVE_PATH, type LiveDoing, type LiveReact, MOVES_A_SECOND, type Place, type Spot, tidyPlace, type ToRoom, type Unsaid } from '../../shared/live.ts'
import { type Doing, turnTo } from './crowd.ts'

/** Doesn't compile when the crowd has a movement the room doesn't know: add it to DOINGS in shared/live.ts. */
type Same<T extends LiveDoing> = T
export type { LiveReact, Place, Unsaid }
export type LivePlace = Place & { doing: Same<Doing> }

/** How far behind people are shown, in milliseconds: a little more than the time between two places. */
export const DELAY = 120
/** With nothing sent for this long, they'd been standing where they were. */
const STOOD = 250
/** How much of a place's own time is believed. Pages send on an even beat and networks deliver on an uneven one, so the rest comes from the beat. */
const TRUST = 0.2
/** How long someone goes on the way they were going when the next place is late, and when they've stopped. */
const COAST = 150
const LOST = 400
/** Further than this at once, in blocks, and they're put there. */
const JUMPED = 6
/** How fast a wrong guess is made up for, in milliseconds. */
const SETTLE = 90
/** The most the playback speeds up or slows down to stay on time. */
const HURRY = 0.1

interface Sample extends Spot {
  /** By the room's clock, in milliseconds. */
  at: number
}

const onFoot = (doing: LiveDoing) => doing === 'walk' || doing === 'run'

/** One person's movement, a moment late and smooth. */
export class Track {
  private samples: Sample[] = []
  /** How far this page's clock is from the room's, with the time a place takes to get here. */
  private offset = 0
  /** The time between two of their places, evened out. */
  private every = 1000 / MOVES_A_SECOND
  /** The room's time that's being shown, and when it was last read. */
  private clock = 0
  private readAt = 0
  /** Where they're drawn less where they should be, going to nothing. */
  private off = { x: 0, z: 0 }

  /** A place, and when it got here. */
  hear(sample: Sample, now: number): void {
    const last = this.samples.at(-1)
    const late = now - sample.at
    if (!last || Math.hypot(sample.x - last.x, sample.z - last.z) > JUMPED) return this.start(sample, now)
    const before = this.where()
    const gap = sample.at - last.at
    if (gap > STOOD && !onFoot(last.doing)) {
      // They stood still until just now, and didn't slide here all that time. Nobody sees a clock
      // change on someone standing still, so it's put right.
      this.samples.push({ ...last, at: sample.at - 1000 / MOVES_A_SECOND })
      this.offset = late
      this.clock = sample.at - DELAY
      this.readAt = now
    } else {
      this.offset += (late - this.offset) * 0.15
      // One that went missing leaves room for itself.
      const beats = Math.max(1, Math.round(gap / this.every))
      this.every = Math.max(50, Math.min(150, this.every + (gap / beats - this.every) * 0.05))
      const due = last.at + beats * this.every
      sample = { ...sample, at: Math.max(last.at + 20, due + (sample.at - due) * TRUST) }
    }
    this.samples.push(sample)
    // Without anyone looking, only the last few matter.
    if (this.samples.length > 30) this.samples.splice(0, 20)
    // What was guessed may have been wrong. They're not moved now, they drift there.
    const after = this.where()
    this.off.x += before.x - after.x
    this.off.z += before.z - after.z
  }

  private start(sample: Sample, now: number): void {
    this.samples = [sample]
    this.offset = now - sample.at
    this.every = 1000 / MOVES_A_SECOND
    this.clock = sample.at - DELAY
    this.readAt = now
    this.off = { x: 0, z: 0 }
  }

  /** Where they are on a frame drawn now. Call it with times that don't go back. */
  read(now: number): Spot {
    const since = Math.max(0, now - this.readAt)
    this.readAt = Math.max(now, this.readAt)
    this.clock += since
    const behind = this.readAt - this.offset - DELAY - this.clock
    this.clock += Math.abs(behind) > 500 ? behind : Math.max(-HURRY * since, Math.min(HURRY * since, behind))
    while (this.samples.length > 2 && this.samples[1].at <= this.clock) this.samples.shift()
    const settle = Math.exp(-since / SETTLE)
    this.off.x *= settle
    this.off.z *= settle
    const place = this.where()
    return { ...place, x: place.x + this.off.x, z: place.z + this.off.z }
  }

  private where(): Spot {
    const { samples, clock } = this
    const next = samples.findIndex(({ at }) => at > clock)
    if (next === 0) return placeOf(samples[0])
    const to = next < 0 ? samples.at(-1)! : samples[next]
    const from = samples[(next < 0 ? samples.length : next) - (next < 0 ? 2 : 1)]
    if (!from) return placeOf(to)
    const step = to.at - from.at
    const [dx, dz] = [to.x - from.x, to.z - from.z]
    if (next < 0) {
      if (!onFoot(to.doing)) return placeOf(to)
      const past = clock - to.at
      const on = Math.min(past, COAST) / Math.max(step, 1000 / MOVES_A_SECOND)
      return { x: to.x + dx * on, z: to.z + dz * on, heading: to.heading, doing: past > LOST ? 'idle' : to.doing }
    }
    const part = (clock - from.at) / step
    return {
      x: from.x + dx * part,
      z: from.z + dz * part,
      heading: from.heading + turnTo(from.heading, to.heading) * part,
      // On the way between two places they're walking, whichever end says so.
      doing: Math.hypot(dx, dz) < 0.02 ? from.doing : onFoot(to.doing) ? to.doing : onFoot(from.doing) ? from.doing : 'walk',
    }
  }
}

const placeOf = ({ x, z, heading, doing }: Spot): Spot => ({ x, z, heading, doing })

/** How long to wait before trying again, in milliseconds. `random` is from 0 to 1, so a room that comes back isn't met by everyone at once. */
export function waitFor(tries: number, code: number, random: number): number {
  if (code === CLOSED.full || code === CLOSED.limits) return 60_000 + random * 60_000
  if (code === CLOSED.again && tries === 0) return 100 + random * 400
  return Math.min(60_000, 1000 * 2 ** tries) * (0.5 + random / 2)
}

/** Everything the page is told. People are the ids in Verse, and never your own except in `onSay`. */
export interface LiveEvents {
  /** The middle of what `by` names on this page's field (Place), or null when it isn't there. */
  whereIs: (by: number) => { x: number; z: number } | null
  /** Who's here has changed. */
  onHere: (people: readonly number[]) => void
  onReact: (person: number, doing: LiveReact) => void
  /** Yours come back too: that's when to show them. `id` is what a report names. */
  onSay: (said: { id: number; person: number; text: string }) => void
  /** Someone opened a project, by its id, or shut it. */
  onLook: (person: number, project: number | null) => void
  /** How many people without an account are watching, yourself among them if you are one. 0 once the connection has gone. */
  onWatching: (count: number) => void
  /** What you said wasn't passed on. */
  onUnsaid: (why: Unsaid) => void
  /** Whether you're in the world, for showing what only works there. */
  onReady: (ready: boolean) => void
}

/** A tab that's looked away from for a moment stays. */
const AWAY = 15_000
/** How often it asks whether the room is still there. No answer by the next time and it connects again. */
const ASK = 25_000
/** After the connection drops, people stay this long, in case it's back at once. */
const LINGER = 4000
/** A connection that lasted this long was a good one, so the next wait is short again. */
const GOOD = 10_000

/** Between two moves, in milliseconds: just under a tenth of a second, so at 60 frames a second it's every sixth one and not now and then the seventh. */
const BEAT = 1000 / MOVES_A_SECOND - 4

export class Live {
  private readonly events: LiveEvents
  private readonly url: string
  /** Everyone who's here, as the room last put it, and the ones who have a place on this field. */
  private readonly here = new Map<number, Place & { at: number }>()
  private readonly tracks = new Map<number, Track>()
  private readonly looks = new Map<number, number>()
  private socket: WebSocket | null = null
  private you: number | null = null
  private watching = 0
  private everOpen = false
  private done = false
  private tries = 0
  private mine: Place | null = null
  /** What the room last heard of you, and when. */
  private sent: Place | null = null
  private sentAt = -Infinity
  private looking: number | null = null
  private answered = true
  private retry: Timer
  private away: Timer
  private linger: Timer
  private good: Timer
  private asking: ReturnType<typeof setInterval> | undefined
  private readonly stop = new AbortController()

  constructor(events: LiveEvents, url = `${location.origin.replace(/^http/, 'ws')}${LIVE_PATH}`) {
    ;[this.events, this.url] = [events, url]
    const { signal } = this.stop
    document.addEventListener('visibilitychange', () => {
      clearTimeout(this.away)
      if (document.hidden) this.away = setTimeout(() => this.pause(), AWAY)
      else this.connect()
    }, { signal })
    window.addEventListener('online', () => this.connect(), { signal })
    this.connect()
  }

  // ---- What the engine reads on each frame ----------------------------------------------------------

  /** Where someone who's here is now, or null for anyone else, and for someone beside what this field doesn't have. `now` is performance.now() or a frame's own time. */
  at(person: number, now: number): Spot | null {
    return this.tracks.get(person)?.read(now) ?? null
  }

  /** The field has been laid out another way: put everyone beside the same things on it. */
  relaid(now = performance.now()): void {
    this.tracks.clear()
    for (const [id, place] of this.here) this.hearOf(id, place, now)
  }

  private hearOf(id: number, place: Place & { at: number }, now: number): void {
    this.here.set(id, place)
    const middle = place.by ? this.events.whereIs(place.by) : { x: 0, z: 0 }
    if (!middle) {
      this.tracks.delete(id)
      return
    }
    // Someone we hadn't lost keeps walking from where they're drawn.
    const track = this.tracks.get(id) ?? new Track()
    this.tracks.set(id, track)
    track.hear({ x: middle.x + place.x, z: middle.z + place.z, heading: place.heading, doing: place.doing, at: place.at }, now)
  }

  /** The people with this project open, by any of the ids it has (Made.ids). */
  lookingAt(projects: readonly number[]): number[] {
    return [...this.looks].filter(([, project]) => projects.includes(project)).map(([person]) => person)
  }

  // ---- What you do ---------------------------------------------------------------------------------

  /** Where you are. Call it on every frame: it's sent only when it has changed, at most ten times a second. */
  move(place: LivePlace, now: number): void {
    this.mine = tidyPlace(place)
    const { mine, sent } = this
    if (this.you === null || now - this.sentAt < BEAT) return
    if (sent && mine.x === sent.x && mine.z === sent.z && mine.heading === sent.heading && mine.doing === sent.doing && mine.by === sent.by) return
    if (!this.send({ t: 'move', ...mine })) return
    const first = !sent
    ;[this.sent, this.sentAt] = [mine, now]
    // The room knows you once it knows where you are, and then it can know what you're looking at.
    if (first && this.looking !== null) this.send({ t: 'look', project: this.looking })
  }

  react(doing: LiveReact): void {
    if (this.sent) this.send({ t: 'react', doing })
  }

  /** False when there's nobody to say it to. Otherwise it comes back through onSay or onUnsaid. */
  say(text: string): boolean {
    return this.sent !== null && this.send({ t: 'say', text })
  }

  /** The project you have open, by its id, or null. It's said again after connecting again. */
  look(project: number | null): void {
    if (project === this.looking) return
    this.looking = project
    if (this.sent) this.send({ t: 'look', project })
  }

  close(): void {
    this.done = true
    this.stop.abort()
    clearTimeout(this.away)
    clearTimeout(this.linger)
    this.here.clear()
    this.tracks.clear()
    this.looks.clear()
    this.pause()
  }

  // ---- The connection ------------------------------------------------------------------------------

  private send(message: ToRoom): boolean {
    if (this.socket?.readyState !== WebSocket.OPEN) return false
    this.socket.send(JSON.stringify(message))
    return true
  }

  private connect(): void {
    if (this.done || this.socket || document.hidden) return
    clearTimeout(this.retry)
    let socket: WebSocket
    try {
      socket = new WebSocket(this.url)
    } catch {
      return
    }
    this.socket = socket
    this.answered = true
    // A socket that's been given up on can still have something to say.
    const mine = (run: (event: never) => void) => (event: Event) => {
      if (this.socket === socket) run(event as never)
    }
    socket.addEventListener('message', mine((event: MessageEvent) => this.hear(String(event.data), performance.now())))
    socket.addEventListener('close', mine((event: CloseEvent) => this.dropped(event.code)))
    clearInterval(this.asking)
    this.asking = setInterval(() => {
      if (!this.answered) {
        socket.close()
        return this.dropped(0)
      }
      this.answered = false
      if (socket.readyState === WebSocket.OPEN) socket.send('ping')
    }, ASK)
  }

  private hear(data: string, now: number): void {
    this.answered = true
    if (data === 'pong') return
    const message = JSON.parse(data) as FromRoom
    switch (message.t) {
      case 'welcome':
        return this.welcome(message, now)
      case 'joined':
        if (message.person[0] === this.you) return
        this.meet(message.person, message.at, now)
        return this.tellHere()
      case 'left':
        this.forget(message.person)
        return this.tellHere()
      case 'moves':
        for (const [id, x, z, heading, doing, ago, by] of message.moves) if (this.here.has(id)) this.hearOf(id, { x, z, heading, doing, by, at: message.at - ago }, now)
        return
      case 'react':
        if (message.person !== this.you) this.events.onReact(message.person, message.doing)
        return
      case 'say':
        return this.events.onSay({ id: message.id, person: message.person, text: message.text })
      case 'look':
        return this.see(message.person, message.project)
      case 'watching':
        return this.count(message.watching)
      case 'unsaid':
        return this.events.onUnsaid(message.why)
    }
  }

  private welcome({ you, at, here, watching }: FromRoom & { t: 'welcome' }, now: number): void {
    clearTimeout(this.linger)
    this.good = setTimeout(() => (this.tries = 0), GOOD)
    this.you = you
    // Here in another tab already: that's where you are until you move in this one.
    this.sent = !this.everOpen && here.some(([id]) => id === you) ? this.mine : null
    this.sentAt = -Infinity
    if (this.sent && this.looking !== null) this.send({ t: 'look', project: this.looking })
    this.everOpen = true
    const known = new Set(here.map(([id]) => id))
    for (const id of [...this.here.keys()]) if (!known.has(id)) this.forget(id)
    for (const person of here) this.meet(person, at, now)
    this.tellHere()
    this.count(watching)
    this.events.onReady(you !== null)
  }

  private count(watching: number): void {
    if (watching === this.watching) return
    this.watching = watching
    this.events.onWatching(watching)
  }

  private meet([id, x, z, heading, doing, look, by]: Here, at: number, now: number): void {
    if (id === this.you) return
    this.hearOf(id, { x, z, heading, doing, by, at }, now)
    this.see(id, look)
  }

  private see(person: number, project: number | null): void {
    if (person === this.you || (this.looks.get(person) ?? null) === project) return
    if (project === null) this.looks.delete(person)
    else this.looks.set(person, project)
    this.events.onLook(person, project)
  }

  private forget(person: number): void {
    this.see(person, null)
    this.here.delete(person)
    this.tracks.delete(person)
  }

  private tellHere(): void {
    this.events.onHere([...this.here.keys()])
  }

  /** Let go of the connection, by choice or not. */
  private drop(): void {
    this.socket = null
    clearInterval(this.asking)
    clearTimeout(this.good)
    clearTimeout(this.retry)
    this.sent = null
    if (this.you !== null && !this.done) this.events.onReady(false)
    this.you = null
  }

  private dropped(code: number): void {
    this.drop()
    clearTimeout(this.linger)
    this.linger = setTimeout(() => this.empty(), LINGER)
    // Open in too many tabs: this one has another go when it's next looked at.
    if (code === CLOSED.elsewhere) return
    this.retry = setTimeout(() => this.connect(), waitFor(this.tries++, code, Math.random()))
  }

  private pause(): void {
    const { socket } = this
    this.drop()
    socket?.close(1000)
    this.empty()
  }

  private empty(): void {
    clearTimeout(this.linger)
    if (this.done) return
    this.count(0)
    if (!this.here.size) return
    for (const id of [...this.here.keys()]) this.forget(id)
    this.tellHere()
  }
}

type Timer = ReturnType<typeof setTimeout> | undefined
