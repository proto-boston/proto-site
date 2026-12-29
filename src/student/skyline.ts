// The student home's own ground: Commonwealth Avenue on a planning night, printed in the site's
// small flat squares. The tower of shifted floors is 665, where the night before a hackathon is
// spent, with its lights still on. A trolley goes by, cars pass, and the river under it moves; the
// page stands on the dark after that. All of it is a picture of cells, each the index of an ink,
// worked out from the time, so it can be tested without a canvas.

/** Inks by index: 0 is the harbor itself and isn't drawn. */
export const INKS = ['', '#142833', '#1d3a4a', '#133cdc', '#1280cd', '#2cdaf5', '#ce3f3c', '#fbf989', '#ffb066'] as const
const [NONE, WALL, EDGE, ROYAL, BLUE, SKY, RED, LIT, WARM] = INKS.keys()

export interface Skyline {
  cols: number
  rows: number
  /** The row the street stands on, and the river starts at. */
  horizon: number
  /** How strong the light is in each cell of the sky, before it drifts. */
  glow: Float32Array
  /** Buildings and stars; 0 where the sky shows. */
  city: Uint8Array
  /** Where the windows are in `city`, so a light can go on or off by itself. */
  windows: number[]
  cars: { from: number; speed: number; ink: number }[]
}

/** The 8 by 8 ordered-dither thresholds, from 0 up to 1. */
const threshold = (x: number, y: number) => {
  let value = 0
  for (let bit = 0; bit < 3; bit++) value = value * 4 + ((((x >> bit) ^ (y >> bit)) & 1) * 2 + ((y >> bit) & 1))
  return (value + 0.5) / 64
}
const DITHER = Float32Array.from({ length: 64 }, (_, at) => threshold(at % 8, at >> 3))
export const dither = (x: number, y: number) => DITHER[(y % 8) * 8 + (x % 8)]

/** The same street every time. */
export function seeded(seed: number) {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

/** Lit or warm or dark, for one window. */
export const lampOf = (chance: number) => (chance < 0.34 ? LIT : chance < 0.46 ? WARM : EDGE)

/** Everything about the street that doesn't move. */
export function skyline(cols: number, rows: number): Skyline {
  const glow = new Float32Array(cols * rows)
  const city = new Uint8Array(cols * rows)
  const windows: number[] = []
  const random = seeded(665)
  const horizon = Math.round(rows * 0.74)
  const set = (x: number, y: number, ink: number) => {
    if (x >= 0 && x < cols && y >= 0 && y < rows) city[y * cols + x] = ink
  }

  // The last light behind the city: strongest at the horizon and to the right, gone by the title.
  for (let y = 0; y < horizon; y++) {
    for (let x = 0; x < cols; x++) glow[y * cols + x] = (y / horizon) ** 1.25 * sideOf(x, cols)
  }
  // A few stars where there's no light left.
  for (let count = Math.round(cols / 9); count > 0; count--) set(Math.floor(random() * cols), Math.floor(random() * horizon * 0.6), random() < 0.3 ? SKY : EDGE)

  const block = (left: number, top: number, width: number, bottom: number, lit: number) => {
    for (let y = top; y < bottom; y++) for (let x = left; x < left + width; x++) set(x, y, y === top ? EDGE : WALL)
    for (let y = top + 2; y < bottom - 1; y += 3) {
      for (let x = left + 1; x < left + width - 1; x += 2) {
        if (x < 0 || x >= cols) continue
        const lamp = random() < lit ? lampOf(random()) : EDGE
        set(x, y, lamp)
        windows.push(y * cols + x)
      }
    }
  }

  // The street: low on the left, under the title, and taller toward the tower.
  for (let x = -2; x < cols; ) {
    const width = 7 + Math.floor(random() * 11)
    const tall = 0.1 + 0.24 * (x / cols) + random() * 0.09
    block(x, horizon - Math.round(horizon * tall), width, horizon, 0.45)
    x += width + (random() < 0.3 ? 1 : 0)
  }

  // 665: floors stacked in boxes, each pushed off the one below.
  const wide = Math.max(15, Math.min(37, Math.round(cols * 0.09)))
  const left = Math.round(cols * 0.8 - wide / 2)
  const shifts = [0, 3, -2, 2, -3, 1]
  const tier = Math.max(5, Math.floor((horizon * 0.86) / shifts.length))
  shifts.forEach((shift, index) => {
    const bottom = horizon - index * tier
    block(left + shift, bottom - tier, wide - Math.floor(index / 2) * 2, bottom, 0.95)
  })

  // Headlights coming one way, tail lights going the other.
  const cars = Array.from({ length: Math.max(2, Math.round(cols / 45)) }, (_, index) => {
    const away = index % 2 === 1
    return { from: random() * cols, speed: (away ? 1 : -1) * (7 + random() * 6), ink: away ? RED : LIT }
  })
  return { cols, rows, horizon, glow, city, windows, cars }
}

const sideOf = (x: number, cols: number) => 0.12 + 0.88 * (x / cols) ** 1.4

/** The trolley: cells to a car, cars, how tall, how many cells it goes in a second, and the dark
    track between one and the next. */
const CAR = 17
const TROLLEY = CAR * 2 + 1
const TALL = 5
const SPEED = 20
const HEADWAY = 220

/** One cell of the trolley, `along` it from its front and `down` from its roof. */
function trolley(along: number, down: number): number {
  const at = along % (CAR + 1)
  if (at === CAR) return down === 3 ? EDGE : NONE
  if (down === 0) return at === 0 || at === CAR - 1 ? NONE : EDGE
  if (down === TALL - 1) return at % 6 === 2 || at % 6 === 3 ? WALL : EDGE
  if (down === 3) return along === 0 ? WARM : BLUE
  return at % 4 === 0 ? EDGE : LIT
}

/** The street `seconds` in, into `out`. At 0 the trolley hasn't come yet, which is the still picture. */
export function frame(scene: Skyline, seconds: number, out: Uint8Array): void {
  const { cols, rows, horizon, glow, city, cars } = scene
  // The sky drifts: two slow waves through the light, so its edge is always moving a little.
  const waves = Float32Array.from({ length: cols }, (_, x) => sideOf(x, cols))
  for (let y = 0; y < horizon; y++) {
    const up = (horizon - y) / horizon
    for (let x = 0; x < cols; x++) {
      const at = y * cols + x
      if (city[at] !== NONE) {
        out[at] = city[at]
        continue
      }
      const light = glow[at] + waves[x] * (0.06 * Math.sin(x / 23 + y / 9 + seconds * 0.5) + 0.05 * Math.sin(x / 41 - y / 6 - seconds * 0.35))
      if (light <= dither(x, y) * 0.95) out[at] = NONE
      else out[at] = up < 0.16 ? RED : up < 0.3 ? (dither(y, x) > 0.5 ? RED : ROYAL) : up < 0.55 ? BLUE : ROYAL
    }
  }

  // The trolley comes in from the right, along the front of the street.
  const front = cols - Math.floor((seconds * SPEED) % (cols + TROLLEY + HEADWAY))
  for (let along = 0; along < TROLLEY; along++) {
    const x = front + along
    if (x < 0 || x >= cols) continue
    for (let down = 0; down < TALL; down++) {
      const ink = trolley(along, down)
      if (ink !== NONE) out[(horizon - 1 - TALL + down) * cols + x] = ink
    }
  }
  for (const { from, speed, ink } of cars) {
    const x = Math.floor((((from + speed * seconds) % cols) + cols) % cols)
    out[(horizon - 1) * cols + x] = ink
    if (x + 1 < cols) out[(horizon - 1) * cols + x + 1] = ink
  }

  // The river gives the city back, swaying, and thinner the further it comes toward you.
  for (let y = horizon; y < rows; y++) {
    const down = (y - horizon) / (rows - horizon)
    const from = horizon - 1 - (y - horizon) * 2
    const sway = Math.round((0.6 + down * 2) * Math.sin(seconds * 1.1 + y * 0.9))
    for (let x = 0; x < cols; x++) {
      const back = x + sway
      const ink = from >= 0 && back >= 0 && back < cols ? out[from * cols + back] : NONE
      out[y * cols + x] = ink !== NONE && ink !== WALL && ink !== EDGE && dither(x, y) > 0.35 + down * 0.65 ? ink : NONE
    }
  }
}
