// The student home's own ground: Commonwealth Avenue on a planning night, printed in the site's
// small flat squares. The tower of shifted floors is 665, where the night before a hackathon is
// spent, with its lights still on; the river lies under it and the page stands on the dark after
// that. A picture of cells, each the index of an ink, so it can be tested without a canvas.

/** Inks by index: 0 is the harbor itself and isn't drawn. */
export const INKS = ['', '#142833', '#1d3a4a', '#133cdc', '#1280cd', '#2cdaf5', '#ce3f3c', '#fbf989', '#ffb066'] as const
const [NONE, WALL, EDGE, ROYAL, BLUE, SKY, RED, LIT, WARM] = INKS.keys()

export interface Skyline {
  cols: number
  rows: number
  cells: Uint8Array
  /** Where the windows are, as cell indexes, so a light can go on or off by itself. */
  windows: number[]
}

/** The 8 by 8 ordered-dither thresholds, from 0 up to 1. */
const threshold = (x: number, y: number) => {
  let value = 0
  for (let bit = 0; bit < 3; bit++) value = value * 4 + ((((x >> bit) ^ (y >> bit)) & 1) * 2 + ((y >> bit) & 1))
  return (value + 0.5) / 64
}

/** The same street every time. */
function seeded(seed: number) {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

/** Lit or warm or dark, for one window. */
export const lampOf = (chance: number) => (chance < 0.34 ? LIT : chance < 0.46 ? WARM : EDGE)

export function skyline(cols: number, rows: number): Skyline {
  const cells = new Uint8Array(cols * rows)
  const windows: number[] = []
  const random = seeded(665)
  const horizon = Math.round(rows * 0.74)
  const set = (x: number, y: number, ink: number) => {
    if (x >= 0 && x < cols && y >= 0 && y < rows) cells[y * cols + x] = ink
  }

  // The last light behind the city: strongest at the horizon and to the right, gone by the title.
  for (let y = 0; y < horizon; y++) {
    for (let x = 0; x < cols; x++) {
      const up = (horizon - y) / horizon
      const side = 0.12 + 0.88 * (x / cols) ** 1.4
      const wave = 0.05 * Math.sin(x / 23 + y / 9)
      const light = (1 - up) ** 1.25 * side + wave * side
      if (light <= threshold(x, y) * 0.95) continue
      set(x, y, up < 0.16 ? RED : up < 0.3 ? (threshold(y, x) > 0.5 ? RED : ROYAL) : up < 0.55 ? BLUE : ROYAL)
    }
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

  // The river gives the city back, thinner the further it comes toward you.
  for (let y = horizon; y < rows; y++) {
    const down = (y - horizon) / (rows - horizon)
    const from = horizon - 1 - (y - horizon) * 2
    for (let x = 0; x < cols; x++) {
      const ink = from >= 0 ? cells[from * cols + x + (y % 3 === 0 ? 1 : 0)] : NONE
      if (ink !== NONE && ink !== WALL && ink !== EDGE && threshold(x, y) > 0.35 + down * 0.65) set(x, y, ink)
    }
  }
  return { cols, rows, cells, windows }
}
