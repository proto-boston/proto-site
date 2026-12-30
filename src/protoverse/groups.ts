// Who stands where. Most people are out on the field, walking about. Some have gathered, because they
// make something together, or because plenty of people like what one of them made: they stand in a
// circle and talk. The newest projects are on a billboard past them all, up and to the left.

import { BASE, FRONT_END, inFront } from './floor.ts'
import { LETTERS } from './letters.ts'
import { type Board, BOARD_OUT, headingOf, type Patch, placeAt } from './space.ts'

/** The field: how much floor there is for each person, in blocks, and the least and the most it reaches from its middle. */
const FLOOR_EACH = 72
const SMALLEST = 34
const FURTHEST = 104
/** The circle a team talks in: how far its middle two people are across, how near anyone stands to the next, and how far a second circle is behind the first. */
const PAIR = 1
const APART = 2
const ROW = 1.6
/** Open floor between two gatherings when they're all there is to see. */
const CLOSE = 7
/** The billboard, for a field this large. */
const boardOf = (reach: number): Board => ({ x: -(reach + BOARD_OUT), z: 0, long: 58, tall: 196, height: BASE + 20 })
/** Where your own person begins: before the billboard, with the billboard over it. */
export const hereOf = (reach: number) => ({ x: FRONT_END - reach + 6, z: 0 })
/** How far apart two gatherings are as they look: people stand up, so one behind another needs more between them. */
const apart = (dx: number, dz: number) => Math.hypot(dx - dz, (dx + dz) / 1.5) / Math.SQRT2
const TURN = Math.PI * (3 - Math.sqrt(5))
/** Numbers in `Plan.roam` for each person. */
export const ROAM = 4

export interface Group {
  key: string
  /** What's written over its place. Empty for none. */
  label: string
  /** Indexes of the people in it. */
  people: number[]
  /** People who belong to it and walk about near it, and don't stand in its circle. */
  round?: number[]
  /** Not gathered at all: they've the whole field to walk about on. */
  loose?: boolean
  /** Dimmed: the people a search didn't find. */
  dim?: boolean
  /** How much is going on there, from 0 to 3: the more, the nearer to the billboard. */
  heat?: number
  /** Empty places to keep for people who could still join, each a lit square. */
  spots?: number
}

export interface Plan<G extends Group = Group> {
  groups: (G & { patch: Patch })[]
  /** Where each person stands, by index. */
  x: Float32Array
  z: Float32Array
  /** Which of `groups` each is in. */
  of: Int16Array
  /** Four numbers a person: the middle of the floor they wander on, and how near to it and how far from it they go. All 0 for someone who has gathered. */
  roam: Float32Array
  /** The empty places, and which of `groups` each is on. */
  spots: { x: number; z: number; group: number }[]
  /** Null while they spell a word. */
  billboard: Board | null
  /** Which way each person looks when they're at their place: into the circle they're in. NaN for someone in none. */
  facing: Float32Array
  /** How far the field reaches from its middle. */
  reach: number
}

/**
 * Put everyone in one group. Someone who belongs to several goes to the one with the fewest people so
 * far, those with the least choice first, so that no place is empty beside a crowded one.
 */
export function share(count: number, keysOf: (person: number) => readonly string[], other: string): Group[] {
  const groups = new Map<string, Group>()
  const everyone = Array.from({ length: count }, (_, person) => ({ person, keys: keysOf(person) })).toSorted((a, b) => a.keys.length - b.keys.length || a.person - b.person)
  for (const { keys } of everyone) for (const key of keys) if (!groups.has(key)) groups.set(key, { key, label: key, people: [] })
  for (const { person, keys } of everyone) {
    let best: Group | undefined
    for (const key of keys) {
      const group = groups.get(key)!
      if (!best || group.people.length < best.people.length) best = group
    }
    if (!best) {
      best = groups.get(other) ?? { key: other, label: other, people: [] }
      groups.set(other, best)
    }
    best.people.push(person)
  }
  return [...groups.values()].filter((group) => group.people.length > 0)
}

/** Where the nth of a team stands: in a circle, with an opening on our side to see into it by. */
export function seats(count: number): { x: number; z: number }[] {
  const all: { x: number; z: number }[] = []
  for (let row = 0; all.length < count; row++) {
    const out = row ? Math.hypot(all[all.length - 1].x, all[all.length - 1].z) + ROW : Math.max(PAIR, (Math.min(count, 12) * APART) / (Math.PI * 2))
    const here = Math.min(count - all.length, Math.max(2, Math.floor((out * Math.PI * 2) / APART + 0.01)))
    for (let seat = 0; seat < here; seat++) {
      const turn = Math.PI * (0.25 + ((seat + 0.5) / here) * 2)
      all.push({ x: Math.cos(turn) * out, z: Math.sin(turn) * out })
    }
  }
  return all
}
const reachOf = (count: number) => Math.max(...seats(Math.max(1, count)).map(({ x, z }) => Math.hypot(x, z))) + 1.3

/** Spots spread evenly over a ring, from `from` to `to` out from its middle, each a little off the pattern. */
function scatter(count: number, middle: { x: number; z: number }, from: number, to: number, clear: (x: number, z: number) => boolean): { x: number; z: number }[] {
  for (let tries = 1.25; ; tries *= 1.3) {
    const total = Math.ceil(count * tries) + 4
    const all: { x: number; z: number }[] = []
    for (let index = 0; index < total; index++) {
      const out = Math.sqrt(from * from + ((index + 0.5) / total) * (to * to - from * from))
      const turn = index * TURN + from
      const [x, z] = [middle.x + Math.cos(turn) * out, middle.z + Math.sin(turn) * out]
      if (clear(x, z)) all.push({ x, z })
    }
    if (all.length >= count || tries > 12) {
      while (all.length < count) all.push({ x: middle.x + Math.cos(all.length) * to, z: middle.z + Math.sin(all.length) * to })
      // Every so many of them, or the outside would be the part left empty.
      return Array.from({ length: count }, (_, index) => all[Math.floor((index * all.length) / count)])
    }
  }
}

/**
 * Lay the field out. Each gathering gets room for its circle, the largest nearest the
 * middle and the busiest nearest to where you come in. With `spread` they're set out over the whole field, and without it close
 * together. Everybody else is scattered over the floor between, to wander from there. `at` is where
 * people stand now: each takes the free spot nearest to them, so that paths cross as little as they can.
 */
export function plan<G extends Group>(groups: readonly G[], at: { x: ArrayLike<number>; z: ArrayLike<number> }, { spread = false, inks = 4 } = {}): Plan<G> {
  const count = at.x.length
  const reach = Math.min(FURTHEST, Math.max(SMALLEST, Math.sqrt((count * FLOOR_EACH) / Math.PI)))
  const gathered = groups.filter((group) => !group.loose).toSorted((a, b) => (b.heat ?? 0) - (a.heat ?? 0) || b.people.length - a.people.length || a.key.localeCompare(b.key))
  const loose = groups.filter((group) => group.loose)
  const radii = gathered.map((group) => reachOf(group.people.length + (group.spots ?? 0)))
  const here = hereOf(reach)
  let places: { x: number; z: number }[] = []
  // As far apart as the field allows.
  for (let gap = spread ? Math.min(26, ((reach - 10) * 1.9) / Math.sqrt(gathered.length || 1)) : CLOSE; ; gap *= 0.88) {
    places = []
    // Somewhere that was too near another stays too near, so the next one this size looks on from there.
    const looked = new Map<string, number>()
    let fits = true
    for (const [index, radius] of radii.entries()) {
      // Where you come in is where the most is going on.
      const from = spread && gathered[index].heat ? { x: Math.round(here.x + 24), z: 0 } : { x: 0, z: 0 }
      let { x, z } = from
      const clear = () => !(spread && (inFront(x, z, reach, radius + 2) || Math.hypot(x - here.x, z - here.z) < radius + 7)) && !places.some((place, other) => apart(place.x - x, place.z - z) < radii[other] + radius + gap)
      const size = `${from.x} ${radius}`
      let step = looked.get(size) ?? 0
      for (; ; step++) {
        const [turn, out] = [step * 0.21, 0.12 * step ** 0.86]
        x = from.x + Math.round(Math.cos(turn) * out)
        z = from.z + Math.round(Math.sin(turn) * out)
        if (clear()) break
      }
      looked.set(size, step + 1)
      places.push({ x, z })
      fits &&= Math.hypot(x, z) + radius <= reach - 6
      // Closer together, then, and there's no need to see where the rest would have gone.
      if (!fits && gap >= 1.5) break
    }
    if (gap < 1.5 || fits) break
  }
  const inner = Math.max(0, ...places.map(({ x, z }, index) => Math.hypot(x, z) + radii[index]))
  const x = new Float32Array(count)
  const z = new Float32Array(count)
  const of = new Int16Array(count).fill(-1)
  const roam = new Float32Array(count * ROAM)
  const spots: Plan['spots'] = []
  const facing = new Float32Array(count).fill(NaN)
  const clear = (px: number, pz: number) => !places.some((place, index) => Math.hypot(place.x - px, place.z - pz) < radii[index] + 1.5)
  const placed = gathered.map((group, index): G & { patch: Patch } => ({ ...group, patch: { ...places[index], radius: radii[index], height: BASE, ink: 1 + (index % inks) } }))
  /** Give everyone the free one of these that's nearest to them, the furthest first: they have someone to spare for them. */
  const stand = (people: readonly number[], free: readonly { x: number; z: number }[], group: number) => {
    const waiting = [...people]
    for (let seat = people.length - 1; seat >= 0; seat--) {
      let [best, nearest] = [0, Infinity]
      for (let i = 0; i < waiting.length; i++) {
        const far = (at.x[waiting[i]] - free[seat].x) ** 2 + (at.z[waiting[i]] - free[seat].z) ** 2
        if (far < nearest) [nearest, best] = [far, i]
      }
      const person = waiting[best]
      waiting[best] = waiting[waiting.length - 1]
      waiting.pop()
      ;[x[person], z[person], of[person]] = [free[seat].x, free[seat].z, group]
    }
  }
  const free = (people: readonly number[], middle: { x: number; z: number }, from: number, to: number) => {
    for (const person of people) roam.set([middle.x, middle.z, from, to], person * ROAM)
  }
  for (const [index, { patch, people, spots: empty = 0, round = [] }] of placed.entries()) {
    const all = seats(people.length + empty).map((seat) => ({ x: patch.x + seat.x, z: patch.z + seat.z }))
    // The places kept free are at the ends, nearest to whoever walks up.
    spots.push(...all.slice(people.length).map((seat) => ({ ...seat, group: index })))
    stand(people, all, index)
    // A little toward us as well, so faces stay in view.
    if (all.length > 1) for (const person of people) facing[person] = headingOf(patch.x - x[person], patch.z - z[person]) * 0.85
    const out = patch.radius + 3 + Math.sqrt(round.length) * 2.1
    stand(round, scatter(round.length, patch, patch.radius + 1.5, out, (px, pz) => clear(px, pz) && Math.hypot(px, pz) < reach - 3), index)
    free(round, patch, patch.radius + 1.5, out)
  }
  // Some of them go some way into the city.
  const everywhere = reach + 6
  for (const [order, group] of loose.entries()) {
    // Those who belong here walk among the gatherings, and the rest further out.
    const near = Math.min(everywhere, Math.max(inner + 6, 8 + Math.sqrt(group.people.length) * 2.4))
    const [from, to] = spread ? [0, everywhere] : group.dim ? [Math.min(everywhere - 12, inner + 12), everywhere] : [0, near]
    stand(group.people, scatter(group.people.length, { x: 0, z: 0 }, from, to, clear), gathered.length + order)
    free(group.people, { x: 0, z: 0 }, from, to)
  }
  const whole = loose.map((group): G & { patch: Patch } => ({ ...group, patch: { x: 0, z: 0, radius: reach, height: BASE, ink: 1 } }))
  return { groups: [...placed, ...whole], x, z, of, roam, spots, billboard: boardOf(reach), facing, reach }
}

/**
 * Spell a word the way a stadium does, one person to a square with a card up, straight across the
 * screen whichever way the ground runs. Everyone left over stands round it to watch.
 */
export function spell(word: string, people: readonly number[], at: { x: ArrayLike<number>; z: ArrayLike<number> }): Plan & { spelling: Set<number> } {
  const squares: { x: number; z: number }[] = []
  const wide = word.length * 6 - 1
  for (const [index, letter] of [...word].entries()) {
    for (const [cell, on] of [...(LETTERS[letter] ?? '')].entries()) if (on === '1') squares.push(placeAt((index * 6 + (cell % 5) - (wide - 1) / 2) * 17, (Math.floor(cell / 5) - 3) * 16))
  }
  const x = new Float32Array(at.x.length)
  const z = new Float32Array(at.x.length)
  const waiting = [...people]
  const spelling = new Set(waiting.splice(0, squares.length))
  const radius = Math.max(...squares.map((square) => Math.hypot(square.x, square.z))) + 2.5
  const put = (person: number, place: { x: number; z: number }) => ([x[person], z[person]] = [place.x, place.z])
  for (const [index, person] of [...spelling].entries()) put(person, squares[index])
  // Rings outside it, as many to a ring as fit.
  let [ring, seat, seats] = [radius + 1.4, 0, 0]
  for (const person of waiting) {
    if (seat === seats) [ring, seat, seats] = [ring + 1.3, 0, Math.floor((ring + 1.3) * 5)]
    const turn = (seat++ / seats) * Math.PI * 2 + ring
    put(person, { x: Math.cos(turn) * ring, z: Math.sin(turn) * ring })
  }
  const patch: Patch = { x: 0, z: 0, radius, height: BASE, ink: 2 }
  return { groups: [{ key: word, label: '', people: [...people], patch }], x, z, of: new Int16Array(at.x.length), spots: [], billboard: null, reach: ring + 1, roam: new Float32Array(at.x.length * ROAM), facing: new Float32Array(at.x.length).fill(NaN), spelling }
}
