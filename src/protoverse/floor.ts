// What the field is like to walk on. It's one plaza from rim to rim, and all of it is for walking:
// paving, terraces a step or three high, sunken courts, and PROTO set before the billboard.
// It's written along the ground, as the billboard stands, so its letters are whole blocks.
// Lit paths run from there to every project people have gathered at, square like the lines on a circuit board, so
// from anywhere there's a way to somewhere. Round the outside it rises in steps to the skyline.

import { LETTERS } from './letters.ts'
import { SIDE } from './space.ts'

const HALF = SIDE / 2

/** How high the paving stands, in texels, and one step up from it. */
export const BASE = 4
export const STEP_UP = 3
/** What a block of open floor is, as its ink in `Ground.cells`. All under a half, so none of it counts as lit. */
export const PAVING = 0
export const COURT = 0.1
/** A path along x, one along z, and the small square one ends in. */
export const WAY_X = 0.2
export const SQUARE = 0.25
export const WAY_Z = 0.3
export const WORD = 0.4

/** The word, a block to a square of a letter: it reads along -z, which is up to the right, and its lines run down along x. */
const NAME = 'PROTO'
const LONG = NAME.length * 6 - 1
const FROM = (LONG - 1) / 2
/** How far in from the rim its first line is, and the first block past its last. */
const WORD_IN = 14
export const WORD_END = WORD_IN + 7
/** Whether somewhere is on it, or within `more` of it, on a field that goes out to `reach`. */
export const inWord = (x: number, z: number, reach: number, more = 0) => x > WORD_IN - 1 - reach - more && x < WORD_END + 1 - reach + more && Math.abs(z) < LONG / 2 + 1 + more

/** Terraces and courts are laid in squares this many blocks wide, so their edges are straight. */
const SLAB = 4
/** How far apart they come and go, in blocks. */
const ROLL = 17
/** How far in from the rim the steps begin, and how deep each is. */
const RIM = 7
const TREAD = 2.4

export interface Stop {
  x: number
  z: number
  /** The open square round it. */
  radius: number
}

export interface Floor {
  /** For every block, as in `Ground.cells`: how high it stands and what it is. */
  height: Float32Array
  ink: Float32Array
  /** The middle of the paths, a block at a time, for people to walk to. */
  ways: { x: number; z: number }[]
}

/** A number from 0 to 1 for a corner of the noise, always the same one. */
const chance = (i: number, j: number) => {
  let bits = Math.imul(i + 71, 0x27d4eb2d) ^ Math.imul(j + 13, 0x165667b1)
  bits = Math.imul(bits ^ (bits >>> 15), 0x2c1b3c6d)
  return ((bits ^ (bits >>> 13)) >>> 0) / 0x100000000
}
const ease = (t: number) => t * t * (3 - 2 * t)
function roll(x: number, z: number): number {
  const [i, j] = [Math.floor(x / ROLL), Math.floor(z / ROLL)]
  const [u, v] = [ease(x / ROLL - i), ease(z / ROLL - j)]
  const low = chance(i, j) + (chance(i + 1, j) - chance(i, j)) * u
  const high = chance(i, j + 1) + (chance(i + 1, j + 1) - chance(i, j + 1)) * u
  return low + (high - low) * v
}

/** Whether a block is part of a letter. */
function lettered(i: number, j: number, reach: number): boolean {
  const [column, row] = [FROM - j, i + Math.round(reach) - WORD_IN]
  if (column < 0 || column >= LONG || row < 0 || row > 6 || column % 6 === 5) return false
  return LETTERS[NAME[Math.floor(column / 6)]][row * 5 + (column % 6)] === '1'
}

/** The floor out to `reach`, with a path to each of `stops`, and the word in it unless the crowd is spelling it. */
export function layFloor(reach: number, stops: readonly Stop[], word = true): Floor {
  const height = new Float32Array(SIDE * SIDE).fill(BASE)
  const ink = new Float32Array(SIDE * SIDE)
  const index = (i: number, j: number) => (j + HALF) * SIDE + i + HALF
  const inside = (i: number, j: number) => i >= -HALF && j >= -HALF && i < HALF && j < HALF
  const edge = Math.min(HALF - 1, Math.ceil(reach + 8))
  for (let j = -edge; j < edge; j++) {
    for (let i = -edge; i < edge; i++) {
      const at = index(i, j)
      const far = Math.hypot(i + 0.5, j + 0.5)
      if (far > reach + 8) continue
      if (inWord(i + 0.5, j + 0.5, reach, 2)) {
        if (word && lettered(i, j, reach)) ink[at] = WORD
        continue
      }
      const land = roll((Math.floor(i / SLAB) + 0.5) * SLAB, (Math.floor(j / SLAB) + 0.5) * SLAB)
      if (land < 0.27) {
        height[at] = 0
        ink[at] = COURT
      } else if (land > 0.62) height[at] = BASE + STEP_UP * (land > 0.8 ? 3 : land > 0.71 ? 2 : 1)
      const rim = far - (reach - RIM)
      if (rim > 0) {
        height[at] = Math.max(height[at], BASE + STEP_UP * Math.ceil(rim / TREAD))
        ink[at] = PAVING
      }
    }
  }

  // Each stop joins whichever of those joined already is nearest, beginning before the word.
  const joined: { x: number; z: number }[] = [{ x: Math.round(WORD_END - reach) + 6, z: 0 }]
  const left = stops.map(({ x, z }) => ({ x: Math.round(x), z: Math.round(z) }))
  const ways = new Map<number, { x: number; z: number }>()
  const busy = (x: number, z: number) => stops.some((stop) => Math.hypot(stop.x - x, stop.z - z) < stop.radius) || inWord(x, z, reach, 1)
  while (left.length) {
    let best = { from: joined[0], to: 0, far: Infinity }
    for (const from of joined) for (const [to, stop] of left.entries()) {
      const far = Math.abs(from.x - stop.x) + Math.abs(from.z - stop.z)
      if (far < best.far) best = { from, to, far }
    }
    const [to] = left.splice(best.to, 1)
    const { from } = best
    joined.push(to)
    /** One way there: straight along one side and then the other. */
    const walk = (first: 'x' | 'z') => {
      const blocks: { x: number; z: number; ink: number }[] = []
      const corner = first === 'x' ? { x: to.x, z: from.z } : { x: from.x, z: to.z }
      for (const [a, b] of [[from, corner], [corner, to]]) {
        const [dx, dz] = [Math.sign(b.x - a.x), Math.sign(b.z - a.z)]
        for (let { x, z } = a; x !== b.x || z !== b.z; x += dx, z += dz) blocks.push({ x, z, ink: dx ? WAY_X : WAY_Z })
      }
      return blocks
    }
    // Round the other corner if that crosses fewer places where people stand.
    const [one, other] = [walk('x'), walk('z')]
    const crossed = (blocks: typeof one) => blocks.filter(({ x, z }) => busy(x, z)).length
    for (const block of crossed(other) < crossed(one) ? other : one) {
      ways.set(index(block.x, block.z), { x: block.x, z: block.z })
      // The ground is made level for it, a little wider than it is.
      for (let dj = -2; dj <= 1; dj++) {
        for (let di = -2; di <= 1; di++) {
          const [i, j] = [block.x + di, block.z + dj]
          if (!inside(i, j) || Math.hypot(i, j) > reach) continue
          const at = index(i, j)
          if (ink[at] === WORD) continue
          height[at] = BASE
          const on = (di === -1 || di === 0) && (dj === -1 || dj === 0)
          if (on) ink[at] = ink[at] === PAVING || ink[at] === COURT || ink[at] === block.ink ? block.ink : SQUARE
          else if (ink[at] === COURT) ink[at] = PAVING
        }
      }
    }
  }
  // A path opens into a square where it arrives.
  for (const { x, z, radius } of stops) {
    const wide = Math.ceil(radius) + 2
    for (let j = Math.floor(z) - wide; j <= z + wide; j++) {
      for (let i = Math.floor(x) - wide; i <= x + wide; i++) {
        if (!inside(i, j) || Math.hypot(i, j) > reach) continue
        const at = index(i, j)
        const off = Math.max(Math.abs(i + 0.5 - x), Math.abs(j + 0.5 - z))
        if (off > radius + 1.5) continue
        height[at] = BASE
        if (off < 3) ink[at] = SQUARE
        else if (ink[at] === COURT) ink[at] = PAVING
      }
    }
  }
  return { height, ink, ways: [...ways.values()].filter(({ x, z }) => !busy(x, z)) }
}
