// What the field is like to walk on. There's no edge to it: paving, terraces a step or three high and
// sunken courts run from the middle out between the buildings of a dark city, and people can follow
// them there.

import { BOARD_OUT, SIDE, SKYLINE } from './space.ts'
import { LEDGE, type Ledge } from './vault.ts'

const HALF = SIDE / 2

/** How high the paving stands, in texels, and one step up from it. */
export const BASE = 4
export const STEP_UP = 3
/** What a block of open floor is, as its ink in `Ground.cells`. All under a half, so none of it counts as lit. */
export const PAVING = 0
export const COURT = 0.1
export const RAIL = 0.2

/** The open square before the billboard: how far in from `reach` it begins and ends, and half of how long it is. */
const FRONT = 13
export const FRONT_END = 21
const FRONT_LONG = 15.5
/** Whether somewhere is on it, or within `more` of it, on a field that goes out to `reach`. */
export const inFront = (x: number, z: number, reach: number, more = 0) => x > FRONT - reach - more && x < FRONT_END + 1 - reach + more && Math.abs(z) < FRONT_LONG + more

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
/** Low walls to vault over: at most one in each square this many blocks wide, in this share of them, and how much level floor each has before and behind it. */
const PLOT = 13
const WALLS = 0.6
const LEVEL = 3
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
  /** The low walls people vault over. */
  ledges: Ledge[]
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

/** The floor out to `reach` with room at each of `stops`. */
export function layFloor(reach: number, stops: readonly Stop[]): Floor {
  const height = new Float32Array(SIDE * SIDE).fill(BASE)
  const ink = new Float32Array(SIDE * SIDE)
  const index = (i: number, j: number) => (j + HALF) * SIDE + i + HALF
  const inside = (i: number, j: number) => i >= -HALF && j >= -HALF && i < HALF && j < HALF
  for (let j = -HALF; j < HALF; j++) {
    for (let i = -HALF; i < HALF; i++) {
      const at = index(i, j)
      if (inFront(i + 0.5, j + 0.5, reach, 2)) continue
      const land = roll((Math.floor(i / SLAB) + 0.5) * SLAB, (Math.floor(j / SLAB) + 0.5) * SLAB)
      // No court under the billboard, whose light would make a pond of it.
      if (land < 0.27 && !inFront(i, j, reach, 16)) {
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
          if (x < 0 && x > -reach - BOARD_OUT - 4 && z > -40 && z < 88) continue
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

  // Low walls here and there, where there's level floor to land on and nobody has gathered.
  const ledges: Ledge[] = []
  for (let j = -HALF; j + PLOT <= HALF; j += PLOT) {
    for (let i = -HALF; i + PLOT <= HALF; i += PLOT) {
      if (chance(i + 3, j + 11) > WALLS) continue
      const along = chance(i - 9, j + 2) < 0.5 ? 'x' : 'z'
      const long = 3 + Math.floor(chance(i + 5, j - 8) * 3)
      const [wide, deep] = along === 'x' ? [long, 1] : [1, long]
      const [li, lj] = [i + LEVEL + Math.floor(chance(i, j + 4) * (PLOT - wide - LEVEL * 2 + 1)), j + LEVEL + Math.floor(chance(i + 4, j) * (PLOT - deep - LEVEL * 2 + 1))]
      const [x, z] = [li + wide / 2, lj + deep / 2]
      // None where the billboard is seen from, which is where you come in.
      if (Math.hypot(x, z) > reach || inFront(x, z, reach, 10)) continue
      if (stops.some((stop) => Math.hypot(stop.x - x, stop.z - z) < stop.radius + long / 2 + 3)) continue
      const stands = height[index(li, lj)]
      let level = stands >= BASE
      for (let dj = -LEVEL; level && dj < deep + LEVEL; dj++) for (let di = -LEVEL; di < wide + LEVEL; di++) level &&= height[index(li + di, lj + dj)] === stands
      if (!level) continue
      for (let dj = 0; dj < deep; dj++) for (let di = 0; di < wide; di++) [height[index(li + di, lj + dj)], ink[index(li + di, lj + dj)]] = [stands + LEDGE, RAIL]
      ledges.push({ x, z, long, along })
    }
  }
  return { height, ink, solid, ledges }
}
