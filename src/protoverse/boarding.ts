// The plane for the next hackathon, parked to the left of the billboard: the boxes it's made of, the
// board over it, and the people boarding. They're nobody in particular, so that they can be there for
// a visitor too, who isn't told where anyone is going. How many are going is on the board.

import { BASE } from './floor.ts'
import { type Board, headingOf } from './space.ts'

/** What a box is painted, as its number in PAINTS: 0 and 1 are the billboard's own posts and screen. */
export const PAINTS = ['#23424f', '#000000', '#f6f7e9', '#8fa5ff', '#ff6b5e', '#133cdc', '#0c1d27', '#ffe9a3', '#c9d2d6'] as const
const [CREAM, IRIS, ROSE, BLUE, DARK, LAMP, METAL] = [2, 3, 4, 5, 6, 7, 8]

/** Where its tail is along z, and how long it is, in blocks. Its middle is on x. */
const FROM = 38
export const LONG = 22
/** The bottom of the hull and the sill of its door, in texels. */
const BELLY = BASE + 12
const SILL = BELLY + 10
/** The door, along the plane from its tail, and how far out from its middle the stairs begin and end. */
const DOOR = 15.5
const [TOP, FOOT] = [3.2, 8.2]

export interface Stand {
  x: number
  z: number
}
/** Where the plane stands on a field that goes out to `reach`. */
export const standOf = (reach: number): Stand => ({ x: -reach - 1, z: FROM })
/** The board over it, with when it leaves and who's coming. */
export const departuresOf = ({ x, z }: Stand): Board => ({ x: x - 5, z: z + 15.5, long: 27, tall: 98, height: BASE + 74 })

/** Its hull a length at a time, from the tail: where, how long, how wide, and how much is off the bottom and the top. */
const HULL = [[0, 2, 0.35, 26, 4], [2, 2, 0.6, 16, 2], [4, 2, 0.85, 8, 0], [6, 11, 1, 0, 0], [17, 2, 0.94, 0, 6], [19, 1.5, 0.76, 4, 18], [20.5, 1, 0.5, 9, 28]] as const
/** And what it is across, from the bottom up: from where, to where, how wide, and in what. */
const RINGS = [[0, 6, 0.62, IRIS], [6, 14, 0.88, IRIS], [14, 44, 1, CREAM], [44, 52, 0.88, CREAM], [52, 58, 0.62, CREAM]] as const
const HALF = 3
/** Windows along it. As many are lit as there are people going. */
const WINDOWS = [6.6, 7.9, 9.2, 10.5, 11.8, 13.1]

/** Every box of it, as the world draws them: its near corner (x, z and how high), how big, and its paint. */
export function planeBoxes({ x, z }: Stand, going: number): number[] {
  const boxes: number[] = []
  const box = (at: number, along: number, high: number, wide: number, long: number, tall: number, paint: number) => boxes.push(x + at, z + along, high, wide, long, tall, paint)
  for (const [along, long, size, bottom, top] of HULL) {
    for (const [low, high, wide, paint] of RINGS) {
      const [from, to] = [Math.max(low, bottom), Math.min(high, 58 - top)]
      if (to > from) box(-HALF * size * wide, along, BELLY + from, HALF * 2 * size * wide, long, to - from, paint)
    }
  }
  // Along its side: a stripe, the windows, and the way in.
  box(HALF, 6, BELLY + 18, 0.05, 11, 4, ROSE)
  for (const [index, at] of WINDOWS.entries()) box(HALF, at, BELLY + 27, 0.07, 0.75, 10, index < going ? LAMP : DARK)
  box(HALF, DOOR - 1, SILL - 1, 0.08, 2, 43, METAL)
  box(HALF, DOOR - 0.8, SILL, 0.12, 1.6, 40, going > 0 ? LAMP : DARK)
  // Its cockpit, on the front and round the side.
  box(-2.2, 19, BELLY + 42, 4.4, 0.08, 9, DARK)
  box(HALF * 0.94, 17.5, BELLY + 33, 0.08, 1.4, 9, DARK)
  // The fin and the small wings at the tail.
  for (const [along, long, low, high, paint] of [[1, 5, 50, 62, BLUE], [0.5, 4, 62, 73, BLUE], [0, 3.2, 73, 82, BLUE], [-0.4, 2.6, 82, 90, ROSE]]) box(-0.4, along, BELLY + low, 0.8, long, high - low, paint)
  for (const side of [-4.4, 0.9]) box(side, 0, BELLY + 38, 3.5, 2.2, 3, IRIS)
  // Wings, swept back, each with an engine under it.
  for (let out = 0; out < 7; out++) {
    const [along, long] = [8.4 - out * 0.62, 4.8 - out * 0.4]
    for (const side of [HALF + out, -HALF - out - 1]) box(side, along, BELLY + 13, 1, long, 4, out === 6 ? ROSE : CREAM)
  }
  for (const side of [5, -7]) {
    box(side, 8.4, BELLY + 1, 2, 3.6, 11, ROSE)
    box(side + 0.3, 12, BELLY + 3, 1.4, 0.06, 7, DARK)
  }
  for (const [side, along] of [[-0.4, 18], [1.6, 9.5], [-2.4, 9.5]]) box(side, along, BASE, 0.8, 1, BELLY - BASE, DARK)
  // The stairs, and a rail on the far side of them, where it hides nobody.
  for (let step = 0; step < 5; step++) {
    const top = SILL - step * 4.4
    box(TOP + step - 0.1, DOOR - 1, BASE, 1, 2, top - BASE, METAL)
    box(TOP + step - 0.1, DOOR - 1.15, top + 15, 1, 0.15, 3, IRIS)
  }
  return boxes
}

/** What nobody walks through: the hull, the wing on our side and the line of people. */
export const planeSolid = ({ x, z }: Stand): { x: number; z: number; wall: number }[] => [
  ...Array.from({ length: 8 }, (_, i) => ({ x, z: z + 1 + i * 2.8, wall: 4 })),
  ...[5, 7.5, 9.5].map((out) => ({ x: x + out, z: z + 8, wall: 2.4 })),
  ...Array.from({ length: 13 }, (_, i) => ({ x: x + 4 + i * 1.6, z: z + DOOR, wall: 1.3 })),
]

/** Seconds from one person going up the stairs to the next, and how much of that the line takes to move up. */
const EVERY = 3.3
const MOVES = 0.4
/** How many of those someone spends coming, in the line, and out of sight once they're aboard. */
const [COMING, LINE, ABOARD] = [4, 7, 3]
/** How many people it takes for one to be at each point of that. */
export const PASSENGERS = COMING + LINE + 1 + ABOARD

const APART = 2
const place = (inLine: number): readonly [number, number] => [FOOT + 1.4 + inLine * APART, DOOR]
/** Round from behind the plane, where nobody sees them appear, past its nose, to the end of the line. */
const WAY: readonly (readonly [number, number])[] = [[-4, 19], [-4, 25], [5, 25], [place(LINE)[0], DOOR + 3], place(LINE)]
const LEGS = WAY.slice(1).map(([x, z], i) => Math.hypot(x - WAY[i][0], z - WAY[i][1]))
const WAY_LONG = LEGS.reduce((sum, leg) => sum + leg, 0)

/** Where someone is `at` turns into it, from the middle of the plane and its tail, and how far they've walked to get there. */
function spotAt(at: number): { x: number; z: number; walked: number } | null {
  const [turn, part] = [Math.floor(at), at % 1]
  if (turn < COMING) {
    let far = (at / COMING) * WAY_LONG
    const walked = far
    let leg = 0
    while (leg < LEGS.length - 1 && far > LEGS[leg]) far -= LEGS[leg++]
    const [from, to, share] = [WAY[leg], WAY[leg + 1], far / LEGS[leg]]
    return { x: from[0] + (to[0] - from[0]) * share, z: from[1] + (to[1] - from[1]) * share, walked }
  }
  const [end] = place(LINE)
  if (turn < COMING + LINE) {
    const inLine = LINE - (turn - COMING) - Math.min(1, part / MOVES)
    const [x, z] = place(inLine)
    return { x, z, walked: WAY_LONG + end - x }
  }
  if (turn > COMING + LINE) return null
  const [front] = place(0)
  const x = front + (0.5 - front) * part
  return { x, z: DOOR, walked: WAY_LONG + end - x }
}

export interface Passenger {
  x: number
  z: number
  /** How high their feet are, in texels. */
  height: number
  heading: number
  walked: number
  walking: boolean
}

/** Where one of the PASSENGERS is at a time in seconds, or null while they're aboard. It's the same for the same moment, so nothing is kept. */
export function passengerAt(which: number, time: number, stand: Stand): Passenger | null {
  const turns = (now: number) => (((now / EVERY + which) % PASSENGERS) + PASSENGERS) % PASSENGERS
  const here = spotAt(turns(time))
  if (!here) return null
  // Which way they're going is from a moment ago to a moment from now, so they turn a corner and don't snap round it.
  const [before, after] = [spotAt(turns(time - 0.16)) ?? here, spotAt(turns(time + 0.16)) ?? here]
  const [dx, dz] = [after.x - before.x, after.z - before.z]
  const walking = Math.hypot(dx, dz) > 0.02
  // Every third one waits turned a little to us.
  const heading = walking ? headingOf(dx, dz) : headingOf(-1, 0) + (which % 3 === 1 ? 1.7 : 0)
  const up = here.z === DOOR && here.x < FOOT ? Math.min(1, (FOOT - here.x) / (FOOT - TOP)) : 0
  return { x: stand.x + here.x, z: stand.z + here.z, height: BASE + (SILL - BASE) * up, heading, walked: here.walked, walking }
}
