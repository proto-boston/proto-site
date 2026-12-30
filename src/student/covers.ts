// The picture for something on the calendar that hasn't one of its own: a night scene in the same
// flat squares, inks and dither as the street behind a page's head (skyline.ts), one for each kind
// of thing it is. Each stands on the water and is given back by it. Drawn from a seed, so two of a
// kind aren't alike and each is the same every time. Cells of inks, so it's tested without a canvas.

import type { EventKind } from '../../shared/constants.ts'
import { dither, INKS as STREET, lampOf, seeded } from './skyline.ts'

export type CoverKind = EventKind | 'Hackathon'

/** The street's inks, then what's lit by them: the print's cream, and its pale iris. */
export const INKS = [...STREET, '#f6f7e9', '#8fa5ff'] as const
const [NONE, WALL, EDGE, ROYAL, BLUE, SKY, RED, LIT, WARM, PAPER, IRIS] = INKS.keys()

/** The light behind it: from the horizon up. */
const SKIES = {
  dusk: [RED, ROYAL, ROYAL],
  sea: [SKY, BLUE, ROYAL],
  late: [BLUE, ROYAL, ROYAL],
  ember: [WARM, RED, ROYAL],
} as const

/** Everything a scene draws with. `mid` is the middle column; `ground` the row things stand on. */
interface Pen {
  cols: number
  rows: number
  mid: number
  ground: number
  random: () => number
  set: (x: number, y: number, ink: number) => void
  get: (x: number, y: number) => number
  rect: (x: number, y: number, width: number, height: number, ink: number) => void
  disc: (x: number, y: number, radius: number, ink: number) => void
  line: (x1: number, y1: number, x2: number, y2: number, ink: number) => void
  /** Rows of letters, each an ink; a space is left as it was. */
  sprite: (x: number, y: number, rows: readonly string[], inks: Readonly<Record<string, number>>) => void
  /** Light falling from a point, thinning as it goes: `spread` is how wide it is at the bottom. */
  beam: (x: number, y: number, toX: number, toY: number, spread: number, ink: number) => void
  sky: (kind: keyof typeof SKIES, height?: number) => void
  block: (left: number, top: number, width: number, lit: number) => void
}

function penOn(cells: Uint8Array, cols: number, rows: number, seed: number): Pen {
  const random = seeded(seed)
  const mid = cols >> 1
  const ground = Math.round(rows * 0.8)
  const set: Pen['set'] = (x, y, ink) => {
    if (x >= 0 && x < cols && y >= 0 && y < rows) cells[y * cols + x] = ink
  }
  const get: Pen['get'] = (x, y) => (x >= 0 && x < cols && y >= 0 && y < rows ? cells[y * cols + x] : NONE)
  const rect: Pen['rect'] = (x, y, width, height, ink) => {
    for (let down = 0; down < height; down++) for (let along = 0; along < width; along++) set(x + along, y + down, ink)
  }
  return {
    cols,
    rows,
    mid,
    ground,
    random,
    set,
    get,
    rect,
    disc: (cx, cy, radius, ink) => {
      for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) if (x * x + y * y <= radius * radius + radius * 0.6) set(cx + x, cy + y, ink)
    },
    line: (x1, y1, x2, y2, ink) => {
      const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1)
      for (let step = 0; step <= steps; step++) set(Math.round(x1 + ((x2 - x1) * step) / steps), Math.round(y1 + ((y2 - y1) * step) / steps), ink)
    },
    sprite: (x, y, lines, inks) => lines.forEach((line, down) => [...line].forEach((letter, along) => letter !== ' ' && set(x + along, y + down, inks[letter]))),
    beam: (x, y, toX, toY, spread, ink) => {
      for (let row = y; row < toY; row++) {
        const far = (row - y) / (toY - y)
        const centre = x + (toX - x) * far
        const half = 1 + (spread / 2) * far
        for (let at = Math.ceil(centre - half); at <= centre + half; at++) {
          if (at >= 0 && at < cols && get(at, row) !== PAPER && 0.5 - far * 0.3 > dither(at, row)) set(at, row, ink)
        }
      }
    },
    sky: (kind, height = 1) => {
      const [low, middle, high] = SKIES[kind]
      const lean = random() * 6
      for (let y = 0; y < ground; y++) {
        const up = (ground - y) / (ground * height)
        for (let x = 0; x < cols; x++) {
          const light = (1 - up) ** 1.1 + 0.07 * Math.sin(x / 11 + lean + y / 7)
          if (light > dither(x, y)) set(x, y, up < 0.36 ? low : up < 0.54 ? (dither(y, x) > (up - 0.36) / 0.18 ? low : middle) : up < 0.74 ? middle : high)
        }
      }
      for (let count = 9; count > 0; count--) set(Math.floor(random() * cols), Math.floor(random() * ground * 0.5), random() < 0.4 ? PAPER : IRIS)
    },
    block: (left, top, width, lit) => {
      for (let y = top; y < ground; y++) for (let x = left; x < left + width; x++) set(x, y, y === top ? EDGE : WALL)
      for (let y = top + 2; y < ground - 1; y += 3) for (let x = left + 1; x < left + width - 1; x += 2) set(x, y, random() < lit ? lampOf(random()) : EDGE)
    },
  }
}

/** Low roofs along the back, clear of what's in front of them. */
function roofs({ cols, ground, random, block }: Pen, tall: number) {
  for (let x = -2; x < cols; ) {
    const width = 7 + Math.floor(random() * 7)
    block(x, ground - Math.round(ground * tall * (0.55 + random() * 0.6)), width, 0.3)
    x += width
  }
}

/** Someone standing, seen from the front: 7 wide, 15 tall, feet on `y`. */
const STANDING = ['  hhh  ', '  sss  ', '  sss  ', '   s   ', ' ccccc ', 'ccccccc', 'c ccc c', 'c ccc c', 's ccc s', '  ppp  ', '  p p  ', '  p p  ', '  p p  ', '  p p  ', ' pp pp ']
const SITTING = ['  hhh  ', '  sss  ', '  sss  ', '   s   ', ' ccccc ', 'ccccccc', 'c ccc c', 'cccccc ', '  pppp ', '  p  p ', '  p  p ', ' pp pp ']
const COATS = [SKY, RED, LIT, IRIS, BLUE, PAPER]
const person = (pen: Pen, x: number, y: number, coat: number, rows = STANDING) => pen.sprite(x, y - rows.length, rows, { h: EDGE, s: WARM, c: COATS[coat % COATS.length], p: ROYAL })

/** Heads and shoulders in front of whatever it is, dark against it. */
function crowd({ cols, ground, rows, random, disc, rect }: Pen) {
  for (let x = 2 - Math.floor(random() * 5); x < cols + 4; x += 12) {
    const top = ground + Math.floor(random() * 3)
    rect(x - 4, top + 4, 9, rows, EDGE)
    rect(x - 3, top + 3, 7, 1, EDGE)
    disc(x, top, 3, EDGE)
  }
}

// ---- One for each kind ----

/** Its own city for each hackathon, around one of five landmarks. */
function hackathon(pen: Pen) {
  const { cols, mid, ground, random, sky, block, disc, rect, line, set } = pen
  sky((['dusk', 'sea', 'ember'] as const)[Math.floor(random() * 3)], 1.05)
  const landmark = Math.floor(random() * 5)
  const side = random() < 0.5 ? -1 : 1
  const at = mid + side * Math.round(cols * 0.14)
  disc(mid - side * Math.round(cols * 0.28), Math.round(ground * 0.24), 5, PAPER)
  disc(mid - side * Math.round(cols * 0.28) + 2, Math.round(ground * 0.24) - 1, 4, NONE)
  roofs(pen, 0.25)
  const tall = Math.round(ground * 0.82)
  if (landmark === 0) {
    // Floors in boxes, each pushed off the one below.
    ;[0, 3, -2, 2, -1].forEach((shift, index) => {
      const height = Math.round(tall / 5)
      const top = ground - (index + 1) * height
      rect(at - 9 + shift, top, 19, height, WALL)
      rect(at - 9 + shift, top, 19, 1, IRIS)
      for (let y = top + 2; y < top + height - 1; y += 3) for (let x = at - 8 + shift; x < at + 9 + shift; x += 2) set(x, y, random() < 0.9 ? lampOf(random() * 0.5) : EDGE)
    })
  } else if (landmark === 1) {
    // A bridge hung from two towers.
    const deck = ground - Math.round(ground * 0.2)
    rect(0, deck, cols, 2, EDGE)
    for (let x = 1; x < cols; x += 5) set(x, deck, random() < 0.6 ? LIT : RED)
    for (const tower of [at - 22, at + 22]) {
      const top = ground - Math.round(ground * 0.72)
      for (let step = 1; step <= 6; step++) for (const way of [-1, 1]) line(tower, top + step, tower + way * step * 4, deck, IRIS)
      rect(tower - 1, top - 2, 3, ground - top + 2, PAPER)
      set(tower, top - 3, RED)
    }
  } else if (landmark === 2) {
    // A dome on columns.
    const base = ground - 17
    disc(at, base, 12, IRIS)
    for (let y = base - 13; y < base; y++) for (let x = at - 13; x < at; x++) if (pen.get(x, y) === IRIS && dither(x, y) > 0.35) set(x, y, PAPER)
    rect(at - 16, base, 33, 17, WALL)
    rect(at - 16, base, 33, 2, PAPER)
    for (let x = at - 14; x <= at + 14; x += 4) rect(x, base + 3, 2, 12, PAPER)
    for (let x = at - 12; x < at + 14; x += 4) rect(x, base + 6, 2, 9, LIT)
    rect(at - 18, ground - 2, 37, 2, EDGE)
  } else if (landmark === 3) {
    // A big wheel, lit all the way round.
    const [hub, radius] = [ground - 22, 17]
    line(at, hub, at - 9, ground - 1, PAPER)
    line(at, hub, at + 9, ground - 1, PAPER)
    for (let turn = 0; turn < 120; turn++) set(at + Math.round(radius * Math.cos((turn * Math.PI) / 60)), hub + Math.round(radius * Math.sin((turn * Math.PI) / 60)), IRIS)
    for (let spoke = 0; spoke < 12; spoke++) {
      const [x, y] = [Math.cos((spoke * Math.PI) / 6), Math.sin((spoke * Math.PI) / 6)]
      line(at, hub, at + Math.round(x * (radius - 1)), hub + Math.round(y * (radius - 1)), ROYAL)
      rect(at + Math.round(x * radius) - 1, hub + Math.round(y * radius) - 1, 3, 3, [LIT, RED, SKY][spoke % 3])
    }
    disc(at, hub, 2, PAPER)
  } else {
    // A tall one that narrows, with a light at its tip.
    ;[17, 13, 9, 5].forEach((width, index) => block(at - (width >> 1), ground - Math.round((tall * (index + 1)) / 4.6), width, 0.85))
    // Drawn tallest last would hide the wider floors, so those go over it again.
    ;[5, 9, 13, 17].forEach((width, index) => block(at - (width >> 1), ground - Math.round((tall * (4 - index)) / 4.6), width, 0.85))
    // The rim of each step.
    ;[17, 13, 9, 5].forEach((width, index) => rect(at - (width >> 1), ground - Math.round((tall * (index + 1)) / 4.6), width, 1, IRIS))
    line(at, ground - tall - 3, at, ground - Math.round(tall / 1.15), PAPER)
    set(at, ground - tall - 4, RED)
  }
}

/** A tower going up: the next lit floor on its way in. */
function build(pen: Pen) {
  const { mid, ground, random, sky, rect, line, set } = pen
  sky('sea', 0.8)
  roofs(pen, 0.2)
  const left = mid - 20
  const floors = 2 + Math.floor(random() * 2)
  const floor = (x: number, y: number) => {
    rect(x, y, 23, 7, WALL)
    rect(x, y, 23, 1, SKY)
    for (let at = x + 2; at < x + 21; at += 4) rect(at, y + 2, 2, 3, lampOf(random() * 0.5))
  }
  for (let at = 0; at < floors; at++) floor(left + [0, 3, -2, 1][at], ground - 7 * (at + 1))
  // The crane.
  const mast = mid + 22
  const top = Math.max(3, ground - 45)
  for (let y = top; y < ground; y++) {
    set(mast, y, WARM)
    set(mast + 3, y, WARM)
    set(mast + 1 + (y % 2), y, WARM)
  }
  rect(left + 4, top, mast + 12 - left - 4, 1, WARM)
  rect(left + 8, top + 2, mast - left - 8, 1, WARM)
  for (let x = left + 8; x < mast; x += 4) set(x, top + 1, WARM)
  rect(mast + 8, top + 1, 5, 4, EDGE)
  rect(mast + 1, top - 3, 2, 3, WARM)
  const load = left + 11
  const hang = ground - 7 * floors - 11
  line(load, top + 3, load, hang - 3, PAPER)
  line(load, hang - 3, load - 9, hang, PAPER)
  line(load, hang - 3, load + 9, hang, PAPER)
  floor(load - 11, hang)
}

/** A bench under a lamp, with something half made on it. */
function workshop(pen: Pen) {
  const { cols, mid, ground, random, rect, beam, line, disc, set } = pen
  // Tools on the wall.
  for (let y = 4; y < ground - 18; y += 4) for (let x = 3 + (y % 8 ? 2 : 0); x < cols; x += 4) set(x, y, EDGE)
  const bench = ground - 11
  beam(mid - 8, 13, mid - 1, bench, 54, WARM)
  rect(mid + 20, 8, 2, 11, IRIS)
  rect(mid + 17, 6, 8, 4, SKY)
  line(mid + 31, 7, mid + 31, 18, SKY)
  disc(mid + 31, 8, 2, IRIS)
  rect(mid - 34, 7, 3, 5, RED)
  rect(mid - 33, 12, 1, 8, PAPER)
  // The lamp, on its arm.
  line(mid - 30, bench, mid - 24, bench - 16, IRIS)
  line(mid - 24, bench - 16, mid - 9, 10, IRIS)
  rect(mid - 33, bench - 2, 8, 2, IRIS)
  pen.sprite(mid - 14, 8, ['    rrrr    ', '   rrrrrr   ', '  rrrrrrrr  ', ' rrrrrrrrrr ', '   llllll   '], { r: RED, l: PAPER })
  // A board with parts on it, and a wire to a screen.
  rect(mid - 13, bench - 3, 24, 3, ROYAL)
  for (let x = mid - 11; x < mid + 10; x += 4) rect(x, bench - 5 - Math.floor(random() * 3), 2, 5, [SKY, LIT, RED, PAPER][Math.floor(random() * 4)])
  line(mid + 11, bench - 2, mid + 17, bench - 2, LIT)
  rect(mid + 17, bench - 13, 17, 13, EDGE)
  rect(mid + 19, bench - 11, 13, 9, ROYAL)
  const lean = random() * 6
  for (let x = 0; x < 13; x++) set(mid + 19 + x, bench - 7 + Math.round(3 * Math.sin(x / 2 + lean)), SKY)
  rect(4, bench, cols - 8, 3, WARM)
  rect(4, bench + 3, cols - 8, 1, RED)
  for (const x of [9, cols - 13]) rect(x, bench + 4, 4, 7, RED)
}

/** Something on a big screen, over the heads in front. */
function demo(pen: Pen) {
  const { cols, mid, ground, random, rect, beam, set, line } = pen
  pen.sky('dusk', 0.7)
  beam(4, 0, mid - 12, ground, 30, IRIS)
  beam(cols - 5, 0, mid + 12, ground, 30, IRIS)
  const [left, top, width, height] = [mid - 27, 7, 55, Math.min(33, ground - 15)]
  rect(left - 2, top - 2, width + 4, height + 4, EDGE)
  rect(left, top, width, height, ROYAL)
  for (let y = top; y < top + height; y++) for (let x = left; x < left + width; x++) if ((y - top) / height > dither(x, y) + 0.12) set(x, y, BLUE)
  // What they made: a graph going up, and a button to press.
  const bars = Array.from({ length: 6 }, (_, at) => 4 + at * 2 + Math.floor(random() * 5))
  bars.forEach((tall, at) => rect(left + 5 + at * 5, top + height - 4 - tall, 3, tall, at === 5 ? LIT : SKY))
  line(left + 4, top + height - 4, left + 34, top + height - 4, PAPER)
  pen.sprite(left + 38, top + 9, ['r        ', 'rrr      ', 'rrrrr    ', 'rrrrrrr  ', 'rrrrrrrrr', 'rrrrrrr  ', 'rrrrr    ', 'rrr      ', 'r        '], { r: RED })
  rect(left + 5, top + 4, 18, 2, PAPER)
  rect(left + 5, top + 8, 11, 1, IRIS)
  // The room is dark under it.
  rect(0, ground - 5, cols, 5, NONE)
  crowd(pen)
}

/** Four people on a stage, one of them talking. */
function panel(pen: Pen) {
  const { cols, mid, ground, random, rect, beam, sprite } = pen
  for (let x = 1; x < cols; x++) for (let y = 0; y < ground; y++) if (dither(x, y) < 0.1 + 0.32 * Math.abs(Math.sin(x / 5))) pen.set(x, y, ROYAL)
  const seats = [-34, -15, 4, 23]
  const talking = Math.floor(random() * 4)
  const from = Math.floor(random() * 6)
  seats.forEach((x) => {
    rect(mid + x + 2, 0, 7, 2, EDGE)
    beam(mid + x + 5, 2, mid + x + 5, ground, 15, x === seats[talking] ? LIT : IRIS)
  })
  seats.forEach((x, at) => {
    rect(mid + x, ground - 13, 2, 11, EDGE)
    rect(mid + x, ground - 6, 11, 2, EDGE)
    rect(mid + x + 1, ground - 4, 1, 4, EDGE)
    rect(mid + x + 9, ground - 4, 1, 4, EDGE)
    person(pen, mid + x + 2, ground - 1, from + at, SITTING)
  })
  const x = mid + seats[talking] + (talking > 1 ? -17 : 4)
  sprite(x, 9, [' pppppppppppppppppp ', 'pppppppppppppppppppp', 'pppppppppppppppppppp', 'ppprrpppprrpppprrppp', 'ppprrpppprrpppprrppp', 'pppppppppppppppppppp', 'pppppppppppppppppppp', ' pppppppppppppppppp '], { p: PAPER, r: ROYAL })
  rect(talking > 1 ? x + 14 : x + 3, 17, 4, 2, PAPER)
  rect(talking > 1 ? x + 16 : x + 3, 19, 2, 2, PAPER)
  rect(0, ground - 1, cols, 1, IRIS)
}

/** A fire outside, and people around it. */
function fireside(pen: Pen) {
  const { cols, mid, ground, random, set, rect, sky } = pen
  sky('ember', 0.72)
  // Trees, darker than the sky.
  for (let x = -3; x < cols + 4; x += 8) {
    const tall = 17 + Math.floor(random() * 13) + (Math.abs(x - mid) < 14 ? -9 : 0)
    for (let down = 0; down < tall; down++) {
      const half = Math.min(6, Math.floor((down % 7) / 2) + Math.floor(down / 6))
      rect(x - half, ground - tall + down, half * 2 + 1, 1, down % 7 === 0 && down ? EDGE : WALL)
    }
  }
  const lean = random() * 6
  for (let up = 0; up < 25; up++) {
    const half = 8.5 * (1 - up / 25) ** 0.75 * (0.82 + 0.18 * Math.sin(up / 2 + lean)) * (up < 3 ? 0.75 + up * 0.08 : 1)
    const sway = 1.7 * Math.sin(up / 4 + lean) * (up / 14)
    for (let x = Math.ceil(-half); x <= half; x++) {
      const hot = Math.abs(x) / (half + 0.1) + up / 27
      set(Math.round(mid + x + sway), ground - 4 - up, hot < 0.42 ? PAPER : hot < 0.78 ? LIT : hot < 1.12 ? WARM : RED)
    }
  }
  for (let count = 11; count > 0; count--) set(mid - 10 + Math.floor(random() * 21), ground - 28 - Math.floor(random() * 13), random() < 0.5 ? WARM : LIT)
  pen.line(mid - 11, ground - 1, mid + 8, ground - 5, RED)
  pen.line(mid - 11, ground - 2, mid + 8, ground - 6, WARM)
  pen.line(mid + 11, ground - 1, mid - 8, ground - 5, RED)
  pen.line(mid + 11, ground - 2, mid - 8, ground - 6, WARM)
  const from = Math.floor(random() * 6)
  ;[-35, -23, 17, 29].forEach((x, at) => {
    rect(mid + x - 1, ground - 3, 10, 3, EDGE)
    person(pen, mid + x, ground, from + at, SITTING)
  })
}

/** People out under a string of lights. */
function social(pen: Pen) {
  const { cols, mid, ground, random, rect, set, sky } = pen
  sky('late', 0.85)
  roofs(pen, 0.34)
  for (const [row, sag, off] of [[4, 9, 0], [11, 7, 17]]) {
    for (let x = 0; x < cols; x++) {
      const along = ((x + off) % 40) / 40
      const y = row + Math.round(sag * 4 * along * (1 - along))
      set(x, y, EDGE)
      if ((x + off) % 5 === 2) rect(x, y + 1, 2, 2, [LIT, WARM, PAPER][Math.floor(random() * 3)])
    }
  }
  const from = Math.floor(random() * 6)
  ;[-37, -28, -9, 0, 20, 29].forEach((x, at) => person(pen, mid + x, ground, from + at))
  // Something to eat between them.
  for (const x of [mid - 20, mid + 9]) {
    rect(x, ground - 8, 9, 1, PAPER)
    rect(x + 4, ground - 7, 1, 7, PAPER)
    rect(x + 1, ground - 10, 3, 2, RED)
    rect(x + 5, ground - 11, 2, 3, LIT)
  }
}

/** The trolley pulling in, the night before. */
function prep(pen: Pen) {
  const { cols, mid, ground, random, rect, disc, set, line, sky } = pen
  sky('late', 1)
  roofs(pen, 0.56)
  rect(0, ground - 25, cols, 1, EDGE)
  const left = mid - 30
  line(left + 24, ground - 21, left + 29, ground - 25, IRIS)
  line(left + 34, ground - 21, left + 29, ground - 25, IRIS)
  rect(left + 2, ground - 21, 56, 1, EDGE)
  rect(left, ground - 20, 60, 16, BLUE)
  rect(left, ground - 20, 60, 2, PAPER)
  rect(left, ground - 7, 60, 1, LIT)
  for (const x of [3, 11, 27, 35, 51]) rect(left + x, ground - 16, 6, 7, random() < 0.8 ? LIT : WARM)
  for (const x of [19, 43]) {
    rect(left + x, ground - 16, 6, 12, EDGE)
    rect(left + x + 1, ground - 15, 2, 9, WARM)
    rect(left + x + 3, ground - 15, 2, 9, LIT)
  }
  // Heads at the windows.
  for (const x of [4, 13, 29, 37, 53]) {
    if (random() > 0.75) continue
    rect(left + x, ground - 12, 3, 3, ROYAL)
    set(left + x + 1, ground - 13, ROYAL)
  }
  rect(left + 59, ground - 6, 1, 2, RED)
  rect(left, ground - 6, 1, 2, PAPER)
  for (const x of [8, 15, 44, 51]) {
    disc(left + x, ground - 3, 2, EDGE)
    set(left + x, ground - 3, IRIS)
  }
  rect(0, ground - 1, cols, 1, IRIS)
  // The stop.
  rect(left - 7, ground - 23, 1, 22, PAPER)
  disc(left - 7, ground - 25, 3, RED)
  rect(left - 8, ground - 26, 3, 3, PAPER)
  person(pen, left + 62, ground - 1, Math.floor(random() * 6))
}

/** Late, at a laptop by the window. */
function hack(pen: Pen) {
  const { mid, ground, random, rect, disc, set } = pen
  pen.sky('sea', 1.05)
  roofs(pen, 0.34)
  disc(mid + 28, 8, 4, PAPER)
  // The window it's all seen through.
  const { cols } = pen
  rect(0, 0, cols, 1, EDGE)
  for (const x of [mid - 38, mid + 37]) rect(x, 0, 2, ground, EDGE)
  rect(0, ground - 5, cols, 5, EDGE)
  rect(0, ground - 5, cols, 1, IRIS)
  const top = ground - 36
  rect(mid - 25, top, 50, 31, IRIS)
  rect(mid - 23, top + 2, 46, 26, NONE)
  for (let y = top + 2; y < top + 28; y++) for (let x = mid - 23; x < mid + 23; x++) set(x, y, WALL)
  let indent = 0
  for (let y = top + 5; y < top + 25; y += 3) {
    let x = mid - 20 + indent * 3
    for (let words = 1 + Math.floor(random() * 3); words > 0 && x < mid + 12; words--) {
      const long = 3 + Math.floor(random() * 8)
      rect(x, y, Math.min(long, mid + 20 - x), 1, [SKY, LIT, PAPER, RED, IRIS][Math.floor(random() * 5)])
      x += long + 2
    }
    if (y + 3 >= top + 25) rect(x, y - 1, 2, 3, LIT)
    indent = Math.max(0, Math.min(3, indent + Math.floor(random() * 3) - (indent > 1 ? 1 : 0)))
  }
  rect(mid - 30, ground - 5, 60, 2, PAPER)
  rect(mid - 30, ground - 3, 60, 1, IRIS)
  // Something hot.
  rect(mid - 36, ground - 11, 5, 6, RED)
  set(mid - 31, ground - 9, RED)
  for (const [x, up] of [[-35, 13], [-34, 15], [-33, 13], [-34, 17]]) set(mid + x, ground - up, PAPER)
}

/** One person, one light, and everyone listening. */
function pitch(pen: Pen) {
  const { cols, mid, ground, random, rect, beam, set } = pen
  // Curtains, in folds.
  const open = 25
  for (let x = 0; x < cols; x++) {
    const from = Math.abs(x - mid) - open
    if (from < 0) continue
    const fold = 0.5 + 0.5 * Math.sin(x / 1.6)
    for (let y = 0; y < ground - 2; y++) set(x, y, from < 1 || fold > dither(x, y) ? RED : WALL)
  }
  rect(0, 0, cols, 5, RED)
  rect(0, 4, cols, 1, WARM)
  beam(mid - 9, 5, mid - 9, ground - 2, 26, LIT)
  // The idea, on a board beside them.
  const left = mid + 5
  rect(left, ground - 30, 17, 14, PAPER)
  rect(left + 1, ground - 29, 15, 12, ROYAL)
  const tall = [2, 4 + Math.floor(random() * 2), 6 + Math.floor(random() * 3), 10]
  tall.forEach((height, at) => rect(left + 3 + at * 3, ground - 18 - height, 2, height, at === 3 ? LIT : SKY))
  pen.line(left + 4, ground - 16, left + 1, ground - 3, PAPER)
  pen.line(left + 12, ground - 16, left + 15, ground - 3, PAPER)
  person(pen, mid - 12, ground - 2, Math.floor(random() * 6))
  rect(mid - 14, ground - 12, 1, 10, EDGE)
  rect(mid - 14, ground - 14, 1, 2, PAPER)
  rect(0, ground - 2, cols, 2, WARM)
  crowd(pen)
}

/** One building with its lights on in the shape of the question. */
function why(pen: Pen) {
  const { mid, ground, random, rect, sky } = pen
  sky('dusk', 1)
  roofs(pen, 0.24)
  const MARK = ['  xxxxx  ', ' xxxxxxx ', ' xx   xx ', '      xx ', '     xxx ', '    xxx  ', '   xxx   ', '   xx    ', '         ', '   xx    ', '   xx    ']
  const [left, top] = [mid - 18, ground - 41]
  rect(left, top, 37, 41, WALL)
  rect(left, top, 37, 1, EDGE)
  rect(left + 6, top - 3, 9, 3, WALL)
  rect(left + 6, top - 3, 9, 1, EDGE)
  rect(mid + 9, top - 8, 1, 8, IRIS)
  rect(mid + 9, top - 9, 1, 1, RED)
  MARK.forEach((row, down) => [...row].forEach((on, along) => rect(left + 1 + along * 4, top + 3 + down * 3, 3, 2, on === 'x' ? (random() < 0.85 ? LIT : WARM) : EDGE)))
  rect(mid - 3, ground - 4, 6, 4, WARM)
}

const SCENES: Record<CoverKind, (pen: Pen) => void> = {
  Hackathon: hackathon,
  'Build night': build,
  Workshop: workshop,
  'Demo night': demo,
  Panel: panel,
  Fireside: fireside,
  Social: social,
  'Prep night': prep,
  'Hack night': hack,
  'Pitch night': pitch,
  'Why hackathons': why,
}

/** The same number for the same words, and a far one for words only a letter apart. */
function seedOf(words: string): number {
  let sum = [...words].reduce((before, letter) => Math.imul(before ^ (letter.codePointAt(0) ?? 0), 16777619), 2166136261)
  sum = Math.imul(sum ^ (sum >>> 15), 2246822507)
  return (sum ^ (sum >>> 13)) >>> 0
}

/** The scene for one thing on the calendar. `of` tells it from others of its kind: its name and day. */
export function cover(kind: CoverKind, of: string, cols: number, rows: number): Uint8Array {
  const cells = new Uint8Array(cols * rows)
  const pen = penOn(cells, cols, rows, seedOf(of))
  SCENES[kind](pen)
  // The river gives it back, thinner the further it comes, as it does under the street.
  const { ground } = pen
  for (let y = ground; y < rows; y++) {
    const down = (y - ground) / Math.max(1, rows - ground)
    const sway = Math.round((0.6 + down * 2) * Math.sin(y * 0.9))
    for (let x = 0; x < cols; x++) {
      if (cells[y * cols + x] !== NONE) continue
      const ink = pen.get(x + sway, ground - 1 - (y - ground) * 2)
      if (ink !== NONE && ink !== WALL && ink !== EDGE && dither(x, y) > 0.3 + down * 0.6) cells[y * cols + x] = ink
    }
  }
  return cells
}
