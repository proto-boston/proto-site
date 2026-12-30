// The thumbnail of a project that hasn't a picture of its own: a wide night scene in the site's inks
// and dither, of whatever it's about. Its colours and the way it's put together come from its name, so
// no two are alike and each is always the same.

import { dither, seeded } from '../student/skyline.ts'

export const SCENE = { w: 104, h: 60 } as const
export const SCENE_INKS = ['#0c1d27', '#142833', '#234254', '#133cdc', '#1280cd', '#2cdaf5', '#8fa5ff', '#ce3f3c', '#ff6b5e', '#ffb066', '#fbf989', '#f6f7e9'] as const
const [HARBOR, NAVY, EDGE, ROYAL, BLUE, SKY, IRIS, RED, ROSE, AMBER, SUN, CREAM] = SCENE_INKS.keys()

/** From the top of the sky to the horizon, then what shines in it, and its second colour. */
const LIGHTS = [
  [HARBOR, ROYAL, BLUE, SUN, SKY],
  [ROYAL, IRIS, ROSE, SUN, CREAM],
  [NAVY, RED, ROSE, SUN, AMBER],
  [HARBOR, ROYAL, IRIS, CREAM, ROSE],
  [ROYAL, BLUE, SKY, CREAM, SUN],
  [HARBOR, ROYAL, RED, AMBER, SKY],
] as const

const { w: W, h: H } = SCENE
/** The name goes over what's below this. */
const LOW = 43

const seedOf = (words: string) => [...words].reduce((before, letter) => Math.imul(before ^ letter.charCodeAt(0), 16777619) >>> 0, 2166136261)

function penOn(cells: Uint8Array, random: () => number, [high, middle, low, bright, second]: (typeof LIGHTS)[number]) {
  const set = (x: number, y: number, ink: number) => {
    const [i, j] = [Math.floor(x), Math.floor(y)]
    if (i >= 0 && j >= 0 && i < W && j < H) cells[j * W + i] = ink
  }
  const rect = (x: number, y: number, wide: number, tall: number, ink: number) => {
    for (let j = 0; j < tall; j++) for (let i = 0; i < wide; i++) set(x + i, y + j, ink)
  }
  const line = (x1: number, y1: number, x2: number, y2: number, ink: number, thick = 1) => {
    const steps = Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1))
    for (let step = 0; step <= steps; step++) rect(Math.round(x1 + ((x2 - x1) * step) / steps), Math.round(y1 + ((y2 - y1) * step) / steps), thick, thick, ink)
  }
  /** Everything within `size` of a point that `ink` gives a colour. */
  const round = (cx: number, cy: number, size: number, ink: (off: number, x: number, y: number) => number | null) => {
    for (let y = Math.floor(cy - size); y <= cy + size; y++) {
      for (let x = Math.floor(cx - size); x <= cx + size; x++) {
        const off = Math.hypot(x - cx, y - cy)
        const of = off <= size ? ink(off, x, y) : null
        if (of !== null) set(x, y, of)
      }
    }
  }
  const disc = (cx: number, cy: number, size: number, ink: number) => round(cx, cy, size, () => ink)
  /** A ball lit from the upper left. */
  const ball = (cx: number, cy: number, size: number, lit: number, dark: number) => round(cx, cy, size, (_, x, y) => (dither(x, y) < 1.05 - (x - cx + y - cy + size) / (size * 2) ? lit : dark))
  const sky = (stars = 14) => {
    const lean = random() * 6
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const fall = (y / LOW) * 1.9 + 0.16 * Math.sin(x / 13 + lean + y / 8)
        set(x, y, fall < 1 ? (dither(x, y) < fall ? middle : high) : dither(x, y) < fall - 1 ? low : middle)
      }
    }
    for (let star = 0; star < stars; star++) set(random() * W, random() * LOW * 0.6, random() < 0.5 ? CREAM : IRIS)
  }
  /** Low hills along the bottom, one behind another. */
  const hills = (top: number) => {
    for (const [ink, lift, roll] of [[EDGE, 6, 0.07], [NAVY, 2, 0.11], [HARBOR, -3, 0.15]] as const) {
      const shift = random() * 9
      for (let x = 0; x < W; x++) {
        const y = Math.round(top - lift - Math.abs(Math.sin(x * roll + shift)) * 6)
        rect(x, y, 1, H - y, ink)
        if (ink !== HARBOR) set(x, y, BLUE)
      }
    }
  }
  return { set, rect, line, round, disc, ball, sky, hills, random, bright, second, high, middle, low, some: <T,>(all: readonly T[]) => all[Math.floor(random() * all.length)] }
}
type Pen = ReturnType<typeof penOn>

/** One for each of DOMAINS (shared/match.ts). */
const SCENES: Record<string, (pen: Pen) => void> = {
  // A net of lights, each joined to all of the next few.
  AI: ({ sky, line, disc, random, bright, second, some }) => {
    sky()
    const across = [10, 37, 66, 94]
    const layers = across.map((x, at) => {
      const count = at === 0 || at === 3 ? 3 : 4 + Math.floor(random() * 2)
      return Array.from({ length: count }, (_, row) => ({ x, y: 4 + ((row + 0.5) * 40) / count }))
    })
    for (let at = 0; at < 3; at++) for (const a of layers[at]) for (const b of layers[at + 1]) line(a.x, a.y, b.x, b.y, EDGE)
    let from = some(layers[0])
    const lit = [from]
    for (const layer of layers.slice(1)) {
      const to = some(layer)
      line(from.x, from.y, to.x, to.y, second, 2)
      lit.push((from = to))
    }
    for (const node of layers.flat()) {
      disc(node.x, node.y, 4.4, HARBOR)
      disc(node.x, node.y, 3.3, lit.includes(node) ? bright : IRIS)
    }
  },
  // Columns that climb, and the line through them.
  'Data Science': ({ sky, rect, line, disc, random, bright, second }) => {
    sky(6)
    for (let y = 8; y < LOW; y += 8) for (let x = 0; x < W; x += 3) rect(x, y, 1, 1, EDGE)
    const tops = Array.from({ length: 9 }, (_, at) => 35 - at * 2.9 - random() * 9)
    for (const [at, top] of tops.entries()) {
      rect(4 + at * 11, top, 8, H, at % 3 === 2 ? BLUE : ROYAL)
      rect(4 + at * 11, top, 8, 1, SKY)
      rect(10 + at * 11, top + 1, 2, H, NAVY)
    }
    for (let at = 1; at < tops.length; at++) line(8 + (at - 1) * 11, tops[at - 1] - 6, 8 + at * 11, tops[at] - 6, second, 2)
    for (const [at, top] of tops.entries()) disc(8.5 + at * 11, top - 5.5, 2.3, bright)
  },
  // A level: ledges, coins and someone mid-jump.
  'Game Dev': ({ sky, rect, hills, disc, random, bright, second }) => {
    sky()
    hills(44)
    let y = 36
    for (let x = 2; x < W; x += 21) {
      y = Math.max(17, Math.min(40, y + (random() < 0.62 ? -8 : 7)))
      rect(x, y, 17, 5, RED)
      rect(x, y, 17, 2, second)
      for (let brick = 0; brick < 17; brick += 6) rect(x + brick, y + 2, 1, 3, HARBOR)
      for (const coin of [4, 12]) {
        disc(x + coin, y - 7, 2.3, bright)
        rect(x + coin, y - 8, 1, 3, AMBER)
      }
    }
    const x = 27 + Math.floor(random() * 3) * 21
    const hero = [' rrrr ', 'rrrrrr', ' ssss ', 'bssssb', 'bbbbbb', ' bbbb ', 'bb  bb', 'b    b']
    for (const [down, row] of hero.entries()) for (const [along, of] of [...row].entries()) if (of !== ' ') rect(x + along * 2, 2 + down * 2, 2, 2, of === 'r' ? ROSE : of === 's' ? AMBER : SKY)
  },
  // A chip, and the tracks that run from it.
  Hardware: ({ rect, line, disc, random, bright, second }) => {
    rect(0, 0, W, H, NAVY)
    for (let y = 2; y < H; y += 5) for (let x = 2; x < W; x += 5) rect(x, y, 1, 1, EDGE)
    const [cx, cy] = [52 + Math.round((random() - 0.5) * 20), 23]
    for (let at = -4; at <= 4; at++) {
      for (const side of [-1, 1]) {
        const [x, y] = [cx + side * 16, cy + at * 4]
        const [turn, end] = [x + side * (4 + random() * 9), y + (at + (random() - 0.5) * 3) * 3]
        const ink = random() < 0.3 ? second : random() < 0.5 ? SKY : BLUE
        line(x, y, turn, y, ink)
        line(turn, y, turn + side * Math.abs(end - y), end, ink)
        line(turn + side * Math.abs(end - y), end, side > 0 ? W : 0, end, ink)
        rect(x + (side > 0 ? 0 : -3), y, 4, 2, CREAM)
      }
    }
    rect(cx - 15, cy - 19, 31, 39, HARBOR)
    rect(cx - 15, cy - 19, 31, 1, IRIS)
    rect(cx - 15, cy - 19, 1, 39, IRIS)
    rect(cx - 9, cy - 9, 19, 19, ROYAL)
    for (let y = -9; y < 10; y++) for (let x = -9; x < 10; x++) if (dither(x + 40, y + 40) < 0.62 - (x + y + 18) / 48) rect(cx + x, cy + y, 1, 1, bright)
    disc(cx - 11, cy - 15, 1.5, bright)
  },
  // Plain shapes set against each other.
  'Design/UI': ({ rect, round, random, line, some }) => {
    const size = 26
    const papers = [[ROYAL, SUN, ROSE], [CREAM, ROYAL, RED], [ROSE, CREAM, ROYAL], [SUN, ROYAL, SKY], [SKY, HARBOR, SUN], [IRIS, SUN, ROYAL]]
    for (let y = 0; y < H; y += size) {
      for (let x = 0; x < W; x += size) {
        const [paper, ink, spot] = some(papers)
        const kind = Math.floor(random() * 5)
        rect(x, y, size, size, paper)
        const inside = (at: number, down: number) => at >= x && at < x + size && down >= y && down < y + size
        if (kind === 0) round(x + 12.5, y + 12.5, 10.5, (off) => (off < 4 ? spot : ink))
        if (kind === 1) round(x, y, size - 1, (off, at, down) => (inside(at, down) ? (off < 13 ? spot : ink) : null))
        if (kind === 2) for (let step = 0; step < size; step++) rect(x, y + step, step, 1, step % 6 < 3 ? ink : spot)
        if (kind === 3) for (let step = 0; step < size; step += 6) rect(x + step, y, 3, size, ink)
        if (kind === 4) {
          line(x + 3, y + 3, x + 19, y + 19, ink, 4)
          line(x + 19, y + 3, x + 3, y + 19, spot, 4)
        }
      }
    }
  },
  // A mast, and what it sends out over the town.
  'Marketing/Business': ({ sky, hills, round, line, disc, rect, random, bright, second }) => {
    sky()
    const x = 32 + random() * 40
    round(x, 13, 60, (off) => (off > 7 && off % 9 < 2 && off < 48 ? (off < 27 ? bright : second) : null))
    hills(47)
    for (const side of [-1, 1]) line(x, 13, x + side * 9, 52, CREAM, 2)
    for (let y = 20; y < 48; y += 7) {
      const wide = (y - 13) * 0.23
      line(x - wide, y, x + wide + 1.5, y + 6, CREAM)
      line(x + wide, y, x - wide - 1.5, y + 6, CREAM)
    }
    rect(x, 6, 2, 9, CREAM)
    disc(x + 0.5, 6, 3, RED)
  },
  // A shelf of books, some of them leaning.
  Education: ({ rect, line, random, some, sky }) => {
    sky(8)
    for (const shelf of [27, 58]) {
      for (let x = 2; x < W - 4; ) {
        const [wide, tall, ink] = [4 + Math.floor(random() * 5), 15 + Math.floor(random() * 9), some([RED, ROSE, ROYAL, BLUE, SKY, SUN, CREAM, IRIS, AMBER])]
        if (random() < 0.14) {
          for (let step = 0; step < 5; step++) line(x + step, shelf, x + step + 7, shelf - 19, ink)
          x += 15
          continue
        }
        rect(x, shelf - tall, wide, tall, ink)
        rect(x + wide - 1, shelf - tall, 1, tall, HARBOR)
        rect(x + 1, shelf - tall + 3, wide - 3, 2, ink === CREAM || ink === SUN ? RED : CREAM)
        x += wide
      }
      rect(0, shelf, W, 3, EDGE)
      rect(0, shelf, W, 1, IRIS)
    }
  },
  // A heartbeat across the whole of it.
  Health: ({ rect, line, disc, random, bright, second }) => {
    rect(0, 0, W, H, HARBOR)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x % 8 === 0 || y % 8 === 0) rect(x, y, 1, 1, NAVY)
    const beat = [[0, 0], [9, 0], [12, -4], [15, 0], [18, 4], [22, -20], [27, 17], [31, 0], [36, -6], [41, 0], [50, 0]]
    const shift = -Math.floor(random() * 30)
    const middle = 24
    for (const [thick, ink] of [[6, RED], [2, bright]] as const) {
      for (let from = shift; from < W; from += 50) for (let at = 1; at < beat.length; at++) line(from + beat[at - 1][0], middle + beat[at - 1][1] - (thick - 2) / 2, from + beat[at][0], middle + beat[at][1] - (thick - 2) / 2, ink, thick)
    }
    const x = shift + 72
    disc(x, 4, 4, second)
    disc(x, 4, 2, CREAM)
  },
  // Turbines on the hills, in front of a low sun.
  Climate: ({ sky, hills, ball, line, disc, random, bright, second }) => {
    sky(6)
    ball(30 + random() * 45, 33, 17, bright, second)
    hills(45)
    for (const [x, y, size] of [[17 + random() * 8, 18, 15], [53 + random() * 8, 24, 11], [83 + random() * 9, 14, 17]]) {
      line(x, y, x, 58, CREAM, 2)
      const turn = random() * 2
      for (let blade = 0; blade < 3; blade++) line(x, y, x + Math.cos(turn + blade * 2.094) * size, y + Math.sin(turn + blade * 2.094) * size, CREAM, 2)
      disc(x + 0.5, y + 0.5, 1.6, RED)
    }
  },
  // A run of candles that ends higher than it began.
  Finance: ({ rect, line, random, bright }) => {
    rect(0, 0, W, H, HARBOR)
    for (let y = 6; y < H; y += 9) rect(0, y, W, 1, NAVY)
    let at = 36
    const ends: number[] = []
    for (let x = 3; x < W; x += 7) {
      const to = Math.max(6, Math.min(41, at + (random() < 0.64 ? -1 : 1) * (2 + random() * 9)))
      const [top, tall, ink] = [Math.min(at, to), Math.max(2, Math.abs(at - to)), to < at ? SKY : ROSE]
      rect(x + 2, top - 2 - random() * 5, 1, tall + 5 + random() * 5, ink)
      rect(x, top, 5, tall, ink)
      ends.push((at = to))
    }
    for (let one = 2; one < ends.length; one++) line(5 + (one - 1) * 7, (ends[one - 1] + ends[one - 2]) / 2 + 5, 5 + one * 7, (ends[one] + ends[one - 1]) / 2 + 5, bright)
  },
  // A grid that runs off to a barred sun, and a cube of light hanging over it.
  'AR/VR': ({ sky, rect, line, round, random, bright, second }) => {
    sky(18)
    const cx = 30 + random() * 44
    round(52, 24, 17, (_, x, y) => (y > 14 && y % 5 === 0 ? null : dither(x, y) < (y - 5) / 34 ? second : bright))
    rect(0, 31, W, H, HARBOR)
    for (let row = 0; row < 9; row++) rect(0, 31 + row + row * row * 0.45, W, 1, row ? ROYAL : SKY)
    for (let at = -9; at <= 9; at++) line(52 + at * 5, 31, 52 + at * 21, H, BLUE)
    const [y, size] = [9, 13]
    for (const [dx, dy, ink] of [[6, -5, IRIS], [0, 0, CREAM]]) {
      const [x1, y1] = [cx + dx - size / 2, y + dy]
      for (const [a, b, c, d] of [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]]) line(x1 + a * size, y1 + b * size, x1 + c * size, y1 + d * size, ink)
    }
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) line(cx - size / 2 + a * size, y + b * size, cx - size / 2 + a * size + 6, y + b * size - 5, IRIS)
  },
  // The door of a vault.
  Security: ({ rect, round, line, disc, random, bright, second }) => {
    rect(0, 0, W, H, NAVY)
    for (let y = 0; y < H; y += 12) for (let x = (y / 12) % 2 ? -9 : 0; x < W; x += 18) {
      rect(x, y, 17, 11, HARBOR)
      rect(x, y, 17, 1, EDGE)
    }
    const [cx, cy] = [52 + (random() - 0.5) * 34, 23]
    round(cx, cy, 24, (off, x, y) => (off > 21 ? IRIS : off > 19 ? HARBOR : off > 15 ? (dither(x, y) < 0.5 - (x + y - cx - cy) / 60 ? SKY : BLUE) : off > 13.5 ? HARBOR : ROYAL))
    for (let bolt = 0; bolt < 12; bolt++) disc(cx + Math.cos(bolt * 0.5236) * 17, cy + Math.sin(bolt * 0.5236) * 17, 1.4, CREAM)
    const turn = random() * 2
    for (let spoke = 0; spoke < 5; spoke++) line(cx, cy, cx + Math.cos(turn + spoke * 1.2566) * 10.5, cy + Math.sin(turn + spoke * 1.2566) * 10.5, bright, 2)
    disc(cx + 0.5, cy + 0.5, 4.6, second)
    disc(cx + 0.5, cy + 0.5, 2, HARBOR)
  },
  // A page being laid out, one block over another.
  Frontend: ({ sky, rect, random, bright, second, some }) => {
    sky(8)
    for (const [x, y, wide, tall] of [[6 + random() * 6, 5, 44, 34], [56 - random() * 5, 10, 42, 38]]) {
      const [i, j] = [Math.round(x), y]
      rect(i + 3, j + 3, wide, tall, HARBOR)
      rect(i, j, wide, tall, CREAM)
      rect(i + 3, j + 3, wide - 6, 11, some([ROYAL, ROSE, BLUE]))
      rect(i + 6, j + 6, 15, 2, CREAM)
      rect(i + 6, j + 9, 9, 2, bright)
      const columns = random() < 0.5 ? 3 : 2
      const each = Math.floor((wide - 6 - (columns - 1) * 3) / columns)
      for (let column = 0; column < columns; column++) {
        rect(i + 3 + column * (each + 3), j + 17, each, 8, some([SKY, IRIS, AMBER, second]))
        rect(i + 3 + column * (each + 3), j + 27, each, 1, EDGE)
        rect(i + 3 + column * (each + 3), j + 29, each * 0.6, 1, IRIS)
      }
    }
  },
  // An aisle of machines with their lamps on.
  Backend: ({ rect, line, random, bright, second }) => {
    rect(0, 0, W, H, HARBOR)
    const end = 40 + random() * 24
    for (let y = 0; y < H; y++) rect(end - 6 - Math.abs(y - 24) * 0.1, y, 12, 1, y < 12 || y > 36 ? NAVY : dither(1, y) < 0.5 ? BLUE : SKY)
    for (const side of [-1, 1]) {
      for (let rack = 4; rack >= 0; rack--) {
        const [near, far] = [1 / (1 + rack * 0.55), 1 / (1.42 + rack * 0.55)]
        const x = (deep: number) => end + side * (8 + deep * 62)
        const [a, b] = [Math.min(x(near), x(far)), Math.max(x(near), x(far))]
        for (let at = Math.floor(a); at < b; at++) {
          const deep = (Math.abs(at - end) - 8) / 62
          const [top, foot] = [24 - deep * 34, 24 + deep * 44]
          rect(at, top, 1, foot - top, at - a < 1.2 ? EDGE : NAVY)
          for (let row = 1; row < 11; row++) {
            const y = top + ((foot - top) * row) / 11
            rect(at, y, 1, 1, HARBOR)
            if (random() < 0.4) rect(at, y - 2, 1, 1 + deep * 1.6, random() < 0.62 ? SKY : random() < 0.6 ? bright : second)
          }
        }
      }
      line(end + side * 8, 24, end + side * 70, 68, BLUE)
    }
  },
}

/** For what isn't about anything there's a scene for: a city, or a planet over the hills. */
function elsewhere({ sky, hills, ball, round, rect, random, bright, second }: Pen): void {
  sky(18)
  const [cx, size] = [20 + random() * 64, 11 + random() * 8]
  if (random() < 0.5) {
    ball(cx, 20, size, bright, second)
    round(cx, 20, size * 2, (off, x, y) => (Math.abs((y - 20) * 3.2 + (x - cx) * 0.7) < 2.4 && (off > size || x < cx) ? CREAM : null))
    hills(48)
    return
  }
  ball(cx, 34, size, bright, second)
  for (let x = -2; x < W; ) {
    const [wide, tall] = [6 + Math.floor(random() * 9), 12 + Math.floor(random() ** 2 * 34)]
    rect(x, H - tall, wide - 1, tall, NAVY)
    rect(x, H - tall, wide - 1, 1, BLUE)
    for (let y = H - tall + 3; y < H; y += 3) for (let i = 1; i < wide - 2; i += 2) if (random() < 0.45) rect(x + i, y, 1, 1, random() < 0.7 ? bright : SKY)
    x += wide
  }
}

/** The picture for a name, as places among SCENE_INKS, row by row. */
export function scene(of: string, topic = ''): Uint8Array {
  const cells = new Uint8Array(W * H)
  const random = seeded(seedOf(of))
  random()
  ;(SCENES[topic] ?? elsewhere)(penOn(cells, random, LIGHTS[Math.floor(random() * LIGHTS.length)]))
  return cells
}
