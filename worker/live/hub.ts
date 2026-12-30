// The live room's rules: who's here, what each connection may hear and send, and how often. It knows
// nothing about Cloudflare (room.ts is that part), so the tests run it with sockets of their own.
//
// A student sees everyone. A visitor hears only about students who are public, as in lib/verse.ts.
// Messages carry ids and never names: the page has those already, as far as it's allowed them.

import { ADDRESS_MAX, CLOSED, type FromRoom, type Here, LIVE_MAX, MESSAGE_MAX, type Moved, MOVES_A_SECOND, type Place, readMessage, SAY_EVERY, TABS_MAX, type Unsaid, WATCH_MAX, WATCHING_EVERY } from '../../shared/live.ts'
import { SAY_MAX } from '../../shared/protoverse.ts'
import { hasBlockedWord } from '../lib/blockedWords.ts'
import type { Shown } from './shown.ts'

/** Milliseconds between two batches of moves. */
const BEAT = 1000 / MOVES_A_SECOND
/** This many messages over the limits, or a few that aren't messages at all, and the connection is closed. */
const OVER_MAX = 50
const NONSENSE = 15
/** What a visitor's told someone is beside when it's nothing they can know of. No page has it, so there they stay at their own place. */
const SOMEWHERE = 0xffffffff

/** Whoever is connecting, worked out by the Worker (routes.ts) before the room hears of them. */
export interface Who {
  /** Null for a visitor. */
  student: number | null
  /** Published, and the board hasn't stopped them: they're in the world. Anyone else watches. */
  can: boolean
  /** Sees what students see. */
  inside: boolean
  /** Visitors see them. */
  public: boolean
  /** For someone watching: their network address, as a number that isn't one, so one place can't take every seat. */
  from?: number
}

/** As much of a WebSocket as the room uses. What's attached is still there after the room has slept. */
export interface Socket {
  send(text: string): void
  close(code: number, reason: string): void
  serializeAttachment(value: unknown): void
  deserializeAttachment(): unknown
}

/** What's attached to a connection: enough to know everyone again on waking. */
interface Kept {
  who: Who
  place: (Place & { at: number }) | null
  look: number | null
  /** When they connected. */
  since: number
}

interface Person {
  id: number
  public: boolean
  place: Place & { at: number }
  look: number | null
}

interface Seat extends Kept {
  over: number
  moves: Gate
  acts: Gate
}

/** Lets through `rate` a second, and up to `most` at once after a quiet spell, since a network delivers in bunches. */
export class Gate {
  private left: number
  private at = -Infinity
  private readonly rate: number
  private readonly most: number

  constructor(rate: number, most: number) {
    ;[this.rate, this.most, this.left] = [rate, most, most]
  }

  take(now: number): boolean {
    this.left = Math.min(this.most, this.left + ((now - this.at) / 1000) * this.rate)
    this.at = now
    if (this.left < 1) return false
    this.left--
    return true
  }
}

export interface Around {
  now: () => number
  later: (run: () => void, after: number) => void
  /** Whether they may still speak: asked each time, so someone the board stops is stopped at once. */
  may: (student: number) => Promise<boolean>
  /** Keep what was said for a while, and give it an id a report can name. */
  keep: (student: number, text: string, at: number) => number
  /** Which places and projects a visitor can be told of. */
  shown: () => Shown
}

export class Hub {
  private readonly seats = new Map<Socket, Seat>()
  private readonly people = new Map<number, Person>()
  /** When each of them last spoke. Theirs and not the connection's, so a new tab doesn't start again. */
  private readonly spoke = new Map<number, number>()
  private readonly moved = new Set<Person>()
  /** Connections whose attachment is out of date. */
  private readonly unkept = new Set<Socket>()
  private waiting = false
  private counting = false
  private beat = -Infinity
  private readonly around: Around

  constructor(around: Around) {
    this.around = around
  }

  get size() {
    return this.seats.size
  }

  /** After a sleep: everyone who was here still is, and nobody is told anything. */
  wake(sockets: Iterable<Socket>): void {
    for (const socket of sockets) {
      const kept = socket.deserializeAttachment() as Kept | null
      if (!kept) continue
      this.seats.set(socket, this.seat(kept))
      const { who, place, look } = kept
      if (!place || who.student === null) continue
      const known = this.people.get(who.student)
      // Two tabs: they're wherever they moved last.
      if (!known || known.place.at < place.at) this.people.set(who.student, { id: who.student, public: who.public, place, look: look ?? known?.look ?? null })
      else known.look ??= look
    }
  }

  /** A little over the limit, since a page sends on its own frames and they don't divide a second evenly. */
  private seat = (kept: Kept): Seat => ({ ...kept, over: 0, moves: new Gate(MOVES_A_SECOND * 1.05, MOVES_A_SECOND), acts: new Gate(2, 4) })

  /** Whether there's a place for one more. */
  hasRoom(who: Who): boolean {
    const alike = [...this.seats.values()].filter((seat) => seat.who.can === who.can)
    if (who.can) return alike.length < LIVE_MAX
    return alike.length < WATCH_MAX && (who.from === undefined || alike.filter((seat) => seat.who.from === who.from).length < ADDRESS_MAX)
  }

  /** Someone has connected. They're in the world once they've said where they are. */
  open(socket: Socket, who: Who): void {
    if (who.can) {
      const tabs = [...this.seats].filter(([, seat]) => seat.who.can && seat.who.student === who.student)
      for (const [old] of tabs.slice(0, Math.max(0, tabs.length + 1 - TABS_MAX))) this.shut(old, CLOSED.elsewhere, 'Open in another tab')
    }
    // Another tab of someone who's here is where they are until it says otherwise.
    const seat = this.seat({ who, place: (who.can && this.people.get(who.student!)?.place) || null, look: null, since: this.around.now() })
    this.seats.set(socket, seat)
    this.keep(socket, seat)
    const here = [...this.people.values()].filter((person) => who.inside || person.public).map((person) => (who.inside ? hereOf(person) : this.outside(person)))
    this.tell(socket, { t: 'welcome', you: who.can ? who.student : null, at: this.around.now(), here, watching: this.watching() })
    if (who.student === null) this.count()
  }

  async message(socket: Socket, raw: string | ArrayBuffer): Promise<void> {
    const seat = this.seats.get(socket)
    if (!seat) return
    // Never more bytes than three for each unit, so most needn't be counted.
    if (typeof raw !== 'string' || raw.length > MESSAGE_MAX || (raw.length * 3 > MESSAGE_MAX && new TextEncoder().encode(raw).length > MESSAGE_MAX)) return this.shut(socket, CLOSED.limits, 'Too long')
    const { who } = seat
    const message = who.can ? readMessage(raw, SAY_MAX) : null
    if (!message || who.student === null) return this.over(socket, seat, NONSENSE)
    const now = this.around.now()

    if (message.t === 'move') {
      if (!seat.moves.take(now)) return this.over(socket, seat)
      seat.over = Math.max(0, seat.over - 0.2)
      const { t: _, ...place } = message
      seat.place = { ...place, at: now }
      this.unkept.add(socket)
      const person = this.people.get(who.student)
      if (person) {
        person.place = seat.place
        this.moved.add(person)
        return this.soon()
      }
      const joined: Person = { id: who.student, public: who.public, place: seat.place, look: null }
      this.people.set(joined.id, joined)
      this.keep(socket, seat)
      return this.tellAll({ t: 'joined', at: now, person: hereOf(joined) }, joined, () => ({ t: 'joined', at: now, person: this.outside(joined) }))
    }

    // Anything else is done by someone who's somewhere.
    const person = this.people.get(who.student)
    if (!person) return
    if (!seat.acts.take(now)) {
      if (message.t === 'say') this.unsaid(socket, 'soon')
      return this.over(socket, seat)
    }
    if (message.t === 'react') return this.tellAll({ t: 'react', person: person.id, doing: message.doing }, person)
    if (message.t === 'look') {
      seat.look = message.project
      this.keep(socket, seat)
      return this.lookAt(person, message.project)
    }

    if (now - (this.spoke.get(person.id) ?? -Infinity) < SAY_EVERY) return this.unsaid(socket, 'soon')
    if (hasBlockedWord(message.text)) return this.unsaid(socket, 'unkind')
    // Before asking, so a second one sent meanwhile is too soon.
    this.spoke.set(person.id, now)
    if (!(await this.around.may(person.id))) {
      this.unsaid(socket, 'stopped')
      return this.changed(person.id)
    }
    if (this.people.get(person.id) !== person) return
    const said = { t: 'say', person: person.id, text: message.text } as const
    this.tellAll({ ...said, id: this.around.keep(person.id, message.text, now) }, person, () => ({ ...said, id: now }))
  }

  /** A connection has ended, from either side. They've left when it was their last. */
  closed(socket: Socket): void {
    const seat = this.seats.get(socket)
    if (!seat) return
    this.seats.delete(socket)
    this.unkept.delete(socket)
    if (seat.who.student === null) this.count()
    const person = seat.who.can && seat.who.student !== null ? this.people.get(seat.who.student) : undefined
    if (!person) return
    const others = [...this.seats.values()].filter(({ who, place }) => who.can && who.student === person.id && place)
    if (others.length) {
      if (seat.look !== null && person.look === seat.look) this.lookAt(person, others.find(({ look }) => look !== null)?.look ?? null)
      return
    }
    this.people.delete(person.id)
    this.moved.delete(person)
    this.tellAll({ t: 'left', person: person.id }, person)
  }

  /** What they may do has changed: the board stopped them, or they've gone out of public view. Their pages connect again as whatever they are now. */
  changed(student: number): void {
    for (const [socket, seat] of [...this.seats]) if (seat.who.student === student) this.shut(socket, CLOSED.again, 'Connect again')
  }

  /** Close the ones this says are gone, whose computer went to sleep without a word. */
  sweep(gone: (socket: Socket) => boolean): void {
    for (const socket of [...this.seats.keys()]) if (gone(socket)) this.shut(socket, CLOSED.again, 'Gone quiet')
  }

  /** People without an account, the one asking included. */
  private watching(): number {
    let sum = 0
    for (const { who } of this.seats.values()) if (who.student === null) sum++
    return sum
  }

  /** Tell everyone the number in a few seconds, once, however many come and go meanwhile. */
  private count(): void {
    if (this.counting) return
    this.counting = true
    this.around.later(() => {
      this.counting = false
      const text = JSON.stringify({ t: 'watching', watching: this.watching() } satisfies FromRoom)
      this.pass(text, text)
    }, WATCHING_EVERY)
  }

  private lookAt(person: Person, project: number | null): void {
    if (person.look === project) return
    person.look = project
    this.tellAll({ t: 'look', person: person.id, project }, person, () => ({ t: 'look', person: person.id, project: this.outside(person)[5] }))
  }

  private shut(socket: Socket, code: number, reason: string): void {
    this.closed(socket)
    try {
      socket.close(code, reason)
    } catch {
      // It had closed already.
    }
  }

  private over(socket: Socket, seat: Seat, by = 1): void {
    seat.over += by
    if (seat.over > OVER_MAX) this.shut(socket, CLOSED.limits, 'Too much at once')
  }

  private unsaid(socket: Socket, why: Unsaid): void {
    this.tell(socket, { t: 'unsaid', why })
  }

  /** Send the moves now, or a beat after the last ones. With nothing to send there's no timer, which is what lets the room sleep. */
  private soon(): void {
    if (this.waiting) return
    const left = this.beat + BEAT - this.around.now()
    if (left <= 0) return this.sendMoves()
    this.waiting = true
    this.around.later(() => {
      this.waiting = false
      this.sendMoves()
    }, left)
  }

  private sendMoves(): void {
    const at = (this.beat = this.around.now())
    for (const socket of this.unkept) this.keep(socket, this.seats.get(socket)!)
    const moved = [...this.moved]
    this.moved.clear()
    const said = (people: Person[], as: (person: Person) => Here) =>
      people.length > 0 &&
      JSON.stringify({
        t: 'moves', at,
        moves: people.map((person): Moved => {
          const [id, x, z, heading, doing, , by] = as(person)
          return [id, x, z, heading, doing, at - person.place.at, by]
        }),
      } satisfies FromRoom)
    this.pass(said(moved, hereOf), () => said(moved.filter((person) => person.public), (person) => this.outside(person)))
  }

  /** Someone as a visitor hears of them. Anywhere the public page doesn't have, they're only somewhere. */
  private outside({ id, place, look }: Person): Here {
    const { places, projects } = this.around.shown()
    const known = place.by === 0 || places.has(place.by)
    return [id, known ? place.x : 0, known ? place.z : 0, place.heading, place.doing, look !== null && projects.has(look) ? look : null, known ? place.by : SOMEWHERE]
  }

  private keep(socket: Socket, { who, place, look, since }: Seat): void {
    this.unkept.delete(socket)
    socket.serializeAttachment({ who, place, look, since } satisfies Kept)
  }

  private tell(socket: Socket, message: FromRoom): void {
    this.send(socket, JSON.stringify(message))
  }

  /** Everyone who may know about this person. `outside` is what a visitor hears, where that's less. */
  private tellAll(message: FromRoom, about: Person, outside?: () => FromRoom): void {
    const text = JSON.stringify(message)
    this.pass(text, about.public && (outside ? () => JSON.stringify(outside()) : text))
  }

  /** `outside` is only worked out when there's a visitor to hear it. */
  private pass(inside: string | false, outside: string | false | (() => string | false)): void {
    for (const [socket, { who }] of this.seats) {
      if (!who.inside && typeof outside === 'function') outside = outside()
      const text = who.inside ? inside : (outside as string | false)
      if (text) this.send(socket, text)
    }
  }

  private send(socket: Socket, text: string): void {
    try {
      socket.send(text)
    } catch {
      // It's closing, and the room hears about that by itself.
    }
  }
}

const hereOf = ({ id, place, look }: Person): Here => [id, place.x, place.z, place.heading, place.doing, look, place.by]
