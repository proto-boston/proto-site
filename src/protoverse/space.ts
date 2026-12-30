// The Protoverse's space. The world is 3D, and it's looked at from one fixed diagonal with no
// perspective: a block is a diamond 16 texels wide and 8 tall, wherever it stands. A texel is one
// pixel of the small picture that's enlarged onto the screen. Heights are in texels too.

/** Blocks along each side of the ground. */
export const SIDE = 240
const HALF = SIDE / 2

/** Where a place in the world lands in the small picture, right and down from the middle of the ground. */
export const across = (x: number, z: number) => (x - z) * 8
export const down = (x: number, z: number, height = 0) => (x + z) * 4 - height

/** The place on flat ground at this height that lands there. The other way round from the two above. */
export function placeAt(right: number, below: number, height = 0): { x: number; z: number } {
  const sum = (below + height) / 4
  const difference = right / 8
  return { x: (sum + difference) / 2, z: (sum - difference) / 2 }
}

/** A stretch of floor lit for a group. */
export interface Patch {
  x: number
  z: number
  radius: number
  /** How far it stands above the open floor, in texels. */
  height: number
  /** Which of the inks lights its edge (INKS in world.ts). */
  ink: number
}

/** The billboard, on its posts out in the skyline. Its face looks along +x, back over the field, so it slants up to the right as we see it. */
export interface Board {
  /** The middle of its face. */
  x: number
  z: number
  /** How long it is in blocks, how tall in texels, and how high its lower edge hangs. */
  long: number
  tall: number
  height: number
}
/** How far past the rim it stands. */
export const BOARD_OUT = 9

/** What a team stands round: a table lit from inside, two blocks long, by the block it ends in. */
export interface Bench {
  x: number
  z: number
  height: number
  ink: number
}
/** How long a block takes to rise or sink, and how long the change takes to spread across the ground, in seconds. */
const RISE = 0.9
const SPREAD = 1.5

/** Ripples running through the ground at once, how fast one travels in blocks a second, and how soon it dies. */
export const RIPPLES = 4
const RUN = 17
const FADE = 1.15

/** The ink an open spot on a team is lit in. */
const SPOT = 6

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

/** An uneven edge: the same bend for the same block, so a place isn't a drawn circle. */
const ragged = (x: number, z: number) => Math.sin(x * 0.9 + z * 0.35) * 0.45 + Math.sin(z * 1.1 - x * 0.5) * 0.45
/** A number from 0 to 1 for a block, always the same one. */
const chance = (i: number, j: number) => {
  let bits = Math.imul(i + 1, 0x27d4eb2d) ^ Math.imul(j + 1, 0x165667b1)
  bits = Math.imul(bits ^ (bits >>> 15), 0x2c1b3c6d)
  return ((bits ^ (bits >>> 13)) >>> 0) / 0x100000000
}
/** Here and there on the open floor a cube has come up a little, low enough to step onto. */
const LOOSE = 0.05
const looseAt = (i: number, j: number) => (chance(i, j) < LOOSE ? 2 + Math.floor(chance(j, i) * 3) : 0)

/**
 * The ground: a square of blocks, each rising or sinking from where it was to where the places want
 * it. The page keeps the two heights for every block and hands them to the graphics card as one small
 * picture (`cells`), which draws from the same formula as `heightAt`, so feet always meet the ground.
 */
export class Ground {
  /** Four numbers a block: the height it leaves, the height it goes to, and the ink at each. */
  readonly cells = new Float32Array(SIDE * SIDE * 4)
  /** When the last change began, and the block it spread from. */
  since = -100
  from = { x: 0, z: 0 }
  /** Set when `cells` has something new for the graphics card. */
  changed = true
  still = false
  /** What the open floor is, when it's more than flat (floor.ts). */
  floor: { height: Float32Array; ink: Float32Array } | null = null
  /** Four numbers a ripple: where it began, when, and how high it lifts the ground, in texels. */
  readonly ripples = new Float32Array(RIPPLES * 4)
  private nextRipple = 0

  /** Something landed here. */
  ripple(x: number, z: number, time: number, strength: number): void {
    if (this.still) return
    this.ripples.set([x, z, time, strength], this.nextRipple * 4)
    this.nextRipple = (this.nextRipple + 1) % RIPPLES
  }

  private lift(x: number, z: number, time: number): number {
    let sum = 0
    for (let at = 0; at < this.ripples.length; at += 4) {
      const age = time - this.ripples[at + 2]
      if (!this.ripples[at + 3] || age < 0 || age > 5) continue
      const off = Math.hypot(x - this.ripples[at], z - this.ripples[at + 1]) - age * RUN
      sum += this.ripples[at + 3] * Math.exp(-off * off * 0.22 - age * FADE)
    }
    return sum
  }

  /** How far along a block's own change is. The change runs outward from where it began. */
  private progress(x: number, z: number, time: number): number {
    if (this.still) return 1
    const away = Math.hypot(x - this.from.x, z - this.from.z) / HALF
    return smooth((time - this.since - away * SPREAD) / RISE)
  }

  /** The floor's own slow movement. It's flat where people have gathered. */
  private wave(x: number, z: number, time: number): number {
    return this.still ? 0 : Math.sin(x * 0.32 + time * 0.9) * 1.6 + Math.sin(z * 0.27 - time * 0.7 + x * 0.11) * 1.6
  }

  /** Raise these and let the rest sink. Every block starts from wherever it is now. Each of `spots` is one block lit up. */
  raise(patches: readonly Patch[], time: number, from = { x: 0, z: 0 }, spots: readonly { x: number; z: number }[] = [], benches: readonly Bench[] = []): void {
    const { cells, floor } = this
    for (let j = 0; j < SIDE; j++) {
      for (let i = 0; i < SIDE; i++) {
        const at = (j * SIDE + i) * 4
        const [x, z] = [i - HALF + 0.5, j - HALF + 0.5]
        const done = this.progress(x, z, time)
        cells[at] += (cells[at + 1] - cells[at]) * done
        if (done > 0.5) cells[at + 2] = cells[at + 3]
        cells[at + 1] = floor ? floor.height[at / 4] : looseAt(i, j)
        cells[at + 3] = floor ? floor.ink[at / 4] : 0
      }
    }
    // Only the blocks round each place, since the floor is large and most of it is open.
    for (const patch of patches) {
      const [li, hi, lj, hj] = [patch.x - patch.radius - 2, patch.x + patch.radius + 2, patch.z - patch.radius - 2, patch.z + patch.radius + 2].map((edge) => Math.min(SIDE - 1, Math.max(0, Math.floor(edge + HALF))))
      for (let j = lj; j <= hj; j++) {
        for (let i = li; i <= hi; i++) {
          const at = (j * SIDE + i) * 4
          const [x, z] = [i - HALF + 0.5, j - HALF + 0.5]
          const inside = patch.radius + ragged(x, z) - Math.hypot(x - patch.x, z - patch.z)
          if (inside <= 0) continue
          cells[at + 1] = patch.height
          // The rim carries the place's ink: a whole number for the rim, and a half more inside it.
          cells[at + 3] = patch.ink + (inside < 1.1 ? 0 : 0.5)
        }
      }
    }
    for (const { x, z, height, ink } of benches) {
      for (const i of [-1, 0]) {
        const at = ((z + HALF) * SIDE + x + i + HALF) * 4
        cells[at + 1] = height
        cells[at + 3] = ink
      }
    }
    for (const { x, z } of spots) {
      const at = (Math.floor(z + HALF) * SIDE + Math.floor(x + HALF)) * 4
      cells[at + 1] += 1
      cells[at + 3] = SPOT
    }
    this.since = time
    this.from = from
    this.changed = true
  }

  /** How high the block under this place stands. */
  heightAt(x: number, z: number, time: number): number {
    const i = Math.floor(x + HALF)
    const j = Math.floor(z + HALF)
    if (i < 0 || j < 0 || i >= SIDE || j >= SIDE) return 0
    const at = (j * SIDE + i) * 4
    const [mx, mz] = [i - HALF + 0.5, j - HALF + 0.5]
    const height = this.cells[at] + (this.cells[at + 1] - this.cells[at]) * this.progress(mx, mz, time)
    return height + this.wave(mx, mz, time) * (1 - Math.min(1, height / 4)) + this.lift(mx, mz, time)
  }

  /** Whether the ground has stopped changing. */
  settled = (time: number) => this.still || time - this.since > RISE + SPREAD * 1.5
}

/** `heightAt` for the graphics card. `cell` is a block's four numbers, `middle` where it stands. */
export const HEIGHT_GLSL = `
uniform float time;
uniform float since;
uniform vec2 origin;
uniform float still;
uniform vec4 ripples[${RIPPLES}];
float liftAt(vec2 middle) {
  float sum = 0.0;
  for (int i = 0; i < ${RIPPLES}; i++) {
    float age = time - ripples[i].z;
    if (ripples[i].w == 0.0 || age < 0.0 || age > 5.0) continue;
    float off = length(middle - ripples[i].xy) - age * ${RUN.toFixed(1)};
    sum += ripples[i].w * exp(-off * off * 0.22 - age * ${FADE.toFixed(2)});
  }
  return sum;
}
float progressAt(vec2 middle) {
  float away = length(middle - origin) / ${HALF.toFixed(1)};
  return still > 0.5 ? 1.0 : smoothstep(0.0, 1.0, (time - since - away * ${SPREAD.toFixed(2)}) / ${RISE.toFixed(2)});
}
float heightOf(vec4 cell, vec2 middle) {
  float height = mix(cell.x, cell.y, progressAt(middle));
  float wave = still > 0.5 ? 0.0 : sin(middle.x * 0.32 + time * 0.9) * 1.6 + sin(middle.y * 0.27 - time * 0.7 + middle.x * 0.11) * 1.6;
  return height + wave * (1.0 - min(1.0, height / 4.0)) + liftAt(middle);
}`
