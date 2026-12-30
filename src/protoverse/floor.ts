// What the field is like to walk on. There's no edge to it: paving, terraces a step or three high and
// sunken courts run from the middle out between the buildings of a dark city, and people can follow
// them there. PROTO is set before the billboard. It's written along the ground, as the billboard
// stands, so its letters are whole blocks.

import { LETTERS } from './letters.ts'
import { BOARD_OUT, SIDE, SKYLINE } from './space.ts'

const HALF = SIDE / 2

/** How high the paving stands, in texels, and one step up from it. */
export const BASE = 4
export const STEP_UP = 3
/** What a block of open floor is, as its ink in `Ground.cells`. All under a half, so none of it counts as lit. */
export const PAVING = 0
export const COURT = 0.1
export const WORD = 0.4

/** The word, a block to a square of a letter: it reads along -z, which is up to the right, and its lines run down along x. */
const NAME = 'PROTO'
const LONG = NAME.length * 6 - 1
const FROM = (LONG - 1) / 2
/** How far in from `reach` its first line is, and the first block past its last. */
const WORD_IN = 14
export const WORD_END = WORD_IN + 7
/** Whether somewhere is on it, or within `more` of it, on a field that goes out to `reach`. */
export const inWord = (x: number, z: number, reach: number, more = 0) => x > WORD_IN - 1 - reach - more && x < WORD_END + 1 - reach + more && Math.abs(z) < LONG / 2 + 1 + more

/** Terraces and courts are laid in squares this many blocks wide, so their edges are straight. */
const SLAB = 4
/** How far apart they come and go, in blocks. */
const ROLL = 17
/** The city: how wide one of its squares is with the street beside it, and how much of that is buildings, each two blocks across. */
const CITY = 10
const BUILT = 6
/** How much nearer or further than `reach` it begins from one square to the next, so nothing about it is round. */
const LOOSE = 34
/** A building's foot and each of its storeys, in texels. */
export const FOOT = 18
export const STOREY = 6
/** How near the middle of a building anyone comes. */
const WALLED = 1.55
/** How far out people may go, past `reach`. */
export const OUT = 26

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
  /** What nobody walks through: the middle of each building near enough to walk to, and how near it anyone comes. */
  solid: { x: number; z: number; wall: number }[]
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

/** The floor out to `reach` with room at each of `stops`, and the word in it unless the crowd is spelling it. */
export function layFloor(reach: number, stops: readonly Stop[], word = true): Floor {
  const height = new Float32Array(SIDE * SIDE).fill(BASE)
  const ink = new Float32Array(SIDE * SIDE)
  const index = (i: number, j: number) => (j + HALF) * SIDE + i + HALF
  const inside = (i: number, j: number) => i >= -HALF && j >= -HALF && i < HALF && j < HALF
  for (let j = -HALF; j < HALF; j++) {
    for (let i = -HALF; i < HALF; i++) {
      const at = index(i, j)
      if (inWord(i + 0.5, j + 0.5, reach, 2)) {
        if (word && lettered(i, j, reach)) ink[at] = WORD
        continue
      }
      const land = roll((Math.floor(i / SLAB) + 0.5) * SLAB, (Math.floor(j / SLAB) + 0.5) * SLAB)
      // No court under the billboard, whose light would make a pond of it.
      if (land < 0.27 && !inWord(i, j, reach, 16)) {
        height[at] = 0
        ink[at] = COURT
      } else if (land > 0.62) height[at] = BASE + STEP_UP * (land > 0.8 ? 3 : land > 0.71 ? 2 : 1)
    }
  }

  // The buildings, in squares with streets between them. None before the billboard, or on what's gathered.
  const solid: Floor['solid'] = []
  for (let j = -HALF; j < HALF; j += CITY) {
    for (let i = -HALF; i < HALF; i += CITY) {
      const [cx, cz] = [i + BUILT / 2, j + BUILT / 2]
      const out = Math.hypot(cx, cz) - reach + (chance(i + 7, j - 5) - 0.35) * LOOSE
      if (out < 0) continue
      const deep = Math.min(1, out / 44)
      for (let dj = 0; dj < BUILT; dj += 2) {
        for (let di = 0; di < BUILT; di += 2) {
          const [x, z] = [i + di + 1, j + dj + 1]
          if (chance(x * 3 + 1, z * 5 + 2) > 0.34 + 0.4 * deep) continue
          if (x < 0 && x > -reach - BOARD_OUT - 4 && z > -40 && z < 56) continue
          if (stops.some((stop) => Math.hypot(stop.x - x, stop.z - z) < stop.radius + 5)) continue
          // Those between us and everybody stay low.
          const storeys = 2 + Math.floor(chance(x + 9, z - 4) * (4 + 14 * deep) * (x + z > 0 ? 0.55 : 1))
          for (const [bi, bj] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
            const at = index(x + bi, z + bj)
            height[at] = FOOT + storeys * STOREY
            ink[at] = SKYLINE
          }
          if (Math.hypot(x, z) < reach + OUT + 4) solid.push({ x, z, wall: WALLED })
        }
      }
    }
  }

  // It's level wherever people have gathered.
  for (const { x, z, radius } of stops) {
    const wide = Math.ceil(radius) + 2
    for (let j = Math.floor(z) - wide; j <= z + wide; j++) {
      for (let i = Math.floor(x) - wide; i <= x + wide; i++) {
        if (!inside(i, j)) continue
        const at = index(i, j)
        const off = Math.max(Math.abs(i + 0.5 - x), Math.abs(j + 0.5 - z))
        if (off > radius + 1.5) continue
        height[at] = BASE
        if (ink[at] === COURT) ink[at] = PAVING
      }
    }
  }
  return { height, ink, solid }
}
