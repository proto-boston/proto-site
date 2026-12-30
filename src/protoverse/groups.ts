// Who stands with whom. A way to group turns the crowd into places on the floor, big enough to move
// about on and well clear of each other, with a tower behind each one whose people made something.

import { type Island, placeAt, type Tower } from './space.ts'

/** The room one person takes, in blocks: enough to see all of each of them, less in a very large crowd, and least for people set back. */
const ROOM = 2.7
const PACKED = 1.7
const SET_BACK = 1.15
const MANY = 450
/** Open floor between the places you came to see and the ones set back behind them. */
const FAR = 9
/** Open floor between two places, and the floor past the last person on one. Teams are many and small, so theirs are closer. */
const WIDE = { gap: 5, edge: 2, deep: 1.5 }
const CLOSE = { gap: 3.4, edge: 1.6, deep: 1.9 }
/** How tall a tower starts, how much each thing that happened adds, and how much of that counts, in texels. */
const FOOT = 14
const STOREY = 6
const STOREYS = 7
/** How far apart two places are as they look: people and tiles stand up, so one behind another needs `deep` times as much between them. */
const apart = (dx: number, dz: number, deep: number) => Math.hypot(dx - dz, (dx + dz) / deep) / Math.SQRT2
const TURN = Math.PI * (3 - Math.sqrt(5))

export interface Group {
  key: string
  /** What's written over its place. Empty for none. */
  label: string
  /** Indexes of the people in it. */
  people: number[]
  /** Set back and dimmed: the people a search didn't find. */
  dim?: boolean
  /** Out at the edge, however many they are: the people who fit nowhere else. */
  last?: boolean
  /** How much its people have made and done: the storeys of the tower behind it. None, and there's no tower. */
  grown?: number
  /** Empty places to keep for people who could still join, each a lit square. */
  spots?: number
}

export interface Plan<G extends Group = Group> {
  groups: (G & { island: Island })[]
  /** Where each person stands, by index. */
  x: Float32Array
  z: Float32Array
  /** Which of `groups` each is in. */
  of: Int16Array
  /** The empty places, and which of `groups` each is on. */
  spots: { x: number; z: number; group: number }[]
  towers: (Tower & { group: number })[]
  /** How far from the middle the outermost place reaches. */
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

/** Spots on a round place, from the middle out, like seeds in a sunflower: evenly spread at any number. */
export const spot = (index: number, spacing = PACKED) => {
  const out = spacing * 0.63 * Math.sqrt(index + 0.5)
  return { x: Math.cos(index * TURN) * out, z: Math.sin(index * TURN) * out }
}

/**
 * Lay the groups out, the largest in the middle and each next one as close in as it fits, then give
 * everyone the free spot on their place that's nearest to them, so that paths cross as little as
 * they can. `at` is where people stand now.
 */
export function plan<G extends Group>(groups: readonly G[], at: { x: ArrayLike<number>; z: ArrayLike<number> }, { close = false, inks = 4, height = 4 } = {}): Plan<G> {
  const { gap, edge, deep } = close ? CLOSE : WIDE
  const placed: (G & { island: Island })[] = []
  const packed = groups.reduce((sum, { people }) => sum + people.length, 0) > MANY
  const roomFor = (group: Group) => (group.dim ? SET_BACK : packed ? PACKED : ROOM)
  let front = 0
  const bySize = groups.toSorted((a, b) => Number(a.dim ?? false) - Number(b.dim ?? false) || Number(a.last ?? false) - Number(b.last ?? false) || b.people.length - a.people.length || a.key.localeCompare(b.key))
  for (const [order, group] of bySize.entries()) {
    const radius = roomFor(group) * 0.63 * Math.sqrt(group.people.length + (group.spots ?? 0) * 1.3) + edge
    let [x, z] = [0, 0]
    // Out along a spiral until it's clear of every place there is. Those set back go behind, further up the screen.
    const clear = () => (!group.dim || (Math.hypot(x, z) > front + radius + FAR && x + z < Math.abs(x - z) * 0.6)) && !placed.some(({ island }) => apart(island.x - x, island.z - z, deep) < island.radius + radius + gap)
    for (let step = 0; !clear(); step++) {
      const turn = step * 0.21
      const out = 0.12 * step ** 0.86
      x = Math.cos(turn) * out
      z = Math.sin(turn) * out
    }
    placed.push({ ...group, island: { x, z, radius, height, ink: group.dim ? 5 : 1 + (order % inks) } })
    if (!group.dim) front = Math.max(front, Math.hypot(x, z) + radius)
  }
  // The middle of the ones that matter is the middle of the ground.
  const seen = placed.some(({ dim }) => !dim) ? placed.filter(({ dim }) => !dim) : placed
  const area = seen.reduce((sum, { island }) => sum + island.radius ** 2, 0) || 1
  const [cx, cz] = (['x', 'z'] as const).map((axis) => seen.reduce((sum, { island }) => sum + island[axis] * island.radius ** 2, 0) / area)
  const x = new Float32Array(at.x.length)
  const z = new Float32Array(at.x.length)
  const of = new Int16Array(at.x.length).fill(-1)
  let reach = 0
  const spots: Plan['spots'] = []
  const towers: Plan['towers'] = []
  for (const [index, group] of placed.entries()) {
    const { island, people, spots: free = 0 } = group
    const room = roomFor(group)
    island.x -= cx
    island.z -= cz
    reach = Math.max(reach, Math.hypot(island.x, island.z) + island.radius)
    if (group.grown && !group.dim) {
      // Just past its far rim, so it stands over its people and in front of none of them.
      const back = (island.radius + 1.2) * Math.SQRT1_2
      towers.push({ x: Math.round(island.x - back), z: Math.round(island.z - back), height: FOOT + STOREY * Math.min(STOREYS, group.grown), ink: island.ink, group: index })
    }
    for (let seat = 0; seat < free; seat++) {
      const place = spot(people.length + seat, room)
      spots.push({ x: island.x + place.x, z: island.z + place.z, group: index })
    }
    const waiting = [...people]
    // The furthest spots first: they're the ones with someone to spare for them.
    for (let seat = people.length - 1; seat >= 0; seat--) {
      const { x: sx, z: sz } = spot(seat, room)
      let best = 0
      let nearest = Infinity
      for (let i = 0; i < waiting.length; i++) {
        const far = (at.x[waiting[i]] - island.x - sx) ** 2 + (at.z[waiting[i]] - island.z - sz) ** 2
        if (far < nearest) [nearest, best] = [far, i]
      }
      const person = waiting[best]
      waiting[best] = waiting[waiting.length - 1]
      waiting.pop()
      x[person] = island.x + sx
      z[person] = island.z + sz
      of[person] = index
    }
  }
  return { groups: placed, x, z, of, spots, towers, reach }
}

/** Capitals five squares wide and seven tall. */
const LETTERS: Record<string, string> = {
  P: '11110100011000111110100001000010000',
  R: '11110100011000111110101001001010001',
  O: '01110100011000110001100011000101110',
  T: '11111001000010000100001000010000100',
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
  const island: Island = { x: 0, z: 0, radius, height: 4, ink: 2 }
  return { groups: [{ key: word, label: '', people: [...people], island }], x, z, of: new Int16Array(at.x.length), spots: [], towers: [], reach: ring + 1, spelling }
}
