// Low walls, and getting over them. Whoever walks at one puts a hand on it and swings their legs
// across. Where they are on the way over is the crowd's (crowd.ts), and how high is worked out here.

/** How high a wall stands above the floor, in texels: about to the hip. */
export const LEDGE = 11
/** How far before a wall someone takes off, and how far past it they land, in blocks. */
export const RUNUP = 0.55
export const LANDS = 0.65
/** How much higher than the wall their feet go. */
const CLEARS = 3

/** A wall one block thick. */
export interface Ledge {
  /** Its middle. */
  x: number
  z: number
  /** How many blocks long it is, and whether that's along x or along z. */
  long: number
  along: 'x' | 'z'
}

/** Somewhere (or some way) as a wall sees it: how far across it, and how far along it. Its own way back, too. */
export const turnedTo = ({ along }: Ledge, x: number, z: number): readonly [across: number, along: number] => (along === 'z' ? [x, z] : [z, x])

/** Whether somewhere is on a wall, or within `more` of it. */
export function onLedge(ledge: Ledge, x: number, z: number, more = 0): boolean {
  const [across, along] = turnedTo(ledge, x - ledge.x, z - ledge.z)
  return Math.abs(across) < 0.5 + more && Math.abs(along) < ledge.long / 2 + more
}

/** How high someone's feet are above the floor, `done` of the way over from 0 to 1, when they took off from `from` texels up. */
export const vaultHeight = (done: number, from = 0) => (LEDGE + CLEARS) * Math.sin(Math.PI * Math.min(1, Math.max(0, done))) ** 0.6 + from * (1 - done) ** 2
