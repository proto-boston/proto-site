// The pictures on the tiles: a printed scene for a project without a picture of its own, and an emblem
// for each interest. Drawn in code in the site's inks, like the covers on Home (student/covers.ts).

import { DOMAINS } from '../../shared/match.ts'
import { dither, seeded } from '../student/skyline.ts'

export const TILE = { w: 36, h: 30 } as const
/** 0 isn't drawn. */
export const TILE_INKS = ['#000000', '#0c1d27', '#142833', '#1d3a4a', '#133cdc', '#1280cd', '#2cdaf5', '#8fa5ff', '#ce3f3c', '#ff6b5e', '#ffb066', '#fbf989', '#f6f7e9'] as const
const [, HARBOR, NAVY, EDGE, ROYAL, BLUE, SKY, IRIS, RED, ROSE, AMBER, SUN, CREAM] = TILE_INKS.keys()

type Domain = (typeof DOMAINS)[number]

/** Each interest as a picture eleven squares across. # is cream and o the scene's bright ink. */
const EMBLEMS: Record<Domain, string> = {
  AI: '..#.#.#.#../.#########./##ooooooo##/.#o#ooo#o#./##ooooooo##/.#ooo#ooo#./##o#ooo#o##/.#oo###oo#./##ooooooo##/.#########./..#.#.#.#..',
  'Data Science': '.........../.......###./.......#o#./.......#o#./...###.#o#./...#o#.#o#./...#o#.#o#./###o#.#o#./#o#o###o#./#o#o#o#o#./###########',
  'Game Dev': '.........../.........../..##...##../.#########./###o###o###/##ooo#o#o##/###o###o###/###########/###.....###/##.......##/...........',
  Hardware: '.#..#..#..#/.##########/##oooooooo#/.#o######o#/.#o#oooo#o#/##o#o##o#o#/.#o#oooo#o#/.#o######o#/##oooooooo#/.##########/.#..#..#..#',
  'Design/UI': '#........../##........./###......../####......./#####....../######...../#######..../####......./#.##..ooo../...##.ooo../.......ooo.',
  'Marketing/Business': '.........#./.......###./.....#####./##########./#oo#######./#oo#######./##########./.##..#####./.##....###./.###.....#./...........',
  Education: '.........../.....#...../...#####.../.#########./###########/.#########./..#ooooo#.#/..#ooooo#.#/..#######.#/...#####.oo/...........',
  Health: '.........../..##...##../.####.####./###########/####.o.####/###ooooo###/.###.o.###./..#######../...#####.../....###..../.....#.....',
  Climate: '.......###./.....#####./...######o./..#####oo#./.####oo###./.###o#####./.##o#####../.#o#####.../.o####...../o........../...........',
  Finance: '....###..../..#######../.###ooo###./.##o#o###../###oo#####./####oo####./#####oo###./..###o#o##./.###ooo###./..#######../....###....',
  'AR/VR': '.........../.........../.#########./###########/#ooo###ooo#/#ooo###ooo#/#ooo###ooo#/#####.#####/.###...###./.........../...........',
  Security: '.........../.....#...../.#########./.####o####./.###ooo###./.####o####./.####o####./..###o###../..#######../...#####.../.....#.....',
  Frontend: '###########/#o#o#o#####/###########/#.........#/#.ooo.###.#/#.ooo.....#/#.ooo.###.#/#.........#/#.#######.#/#.........#/###########',
  Backend: '.#########./#o#o#######/###########/.#########./.........../.#########./#o#o#######/###########/.#########./.....#...../..#######..',
}

/** The ground a scene is printed on: its night, its light, and its brightest ink. */
const SKIES = [
  [HARBOR, ROYAL, SKY],
  [ROYAL, BLUE, SUN],
  [NAVY, RED, AMBER],
  [ROYAL, IRIS, ROSE],
  [EDGE, BLUE, SUN],
  [RED, ROSE, SUN],
] as const

const hash = (words: string) => [...words].reduce((before, letter) => Math.imul(before ^ letter.charCodeAt(0), 16777619) >>> 0, 2166136261)

/** One tile, framed in cream with its corners cut. `of` tells one project's from another's with the same interest. */
export function tileArt(of: string, interest: string | undefined): Uint8Array {
  const { w, h } = TILE
  const cells = new Uint8Array(w * h)
  const random = seeded(hash(of))
  random()
  const [night, light, bright] = SKIES[Math.floor(random() * SKIES.length)]
  const lean = random() * 1.4 - 0.7
  const [hill, roll] = [h * (0.62 + random() * 0.16), 0.14 + random() * 0.12]
  const sunX = 6 + random() * (w - 12)
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const level = y / h + (lean * (x - w / 2)) / w
      const ridge = hill + Math.sin(x * roll + lean * 9) * 2.4
      let ink: number = dither(x, y) < level * 0.9 ? light : night
      if (Math.hypot(x - sunX, (y - hill) * 1.1) < 7) ink = dither(x, y) < 0.72 ? bright : light
      if (y > ridge) ink = y - ridge < 1 ? light : HARBOR
      cells[y * w + x] = ink
    }
  }
  const emblem = EMBLEMS[(interest ?? '') as Domain]?.split('/')
  if (emblem) {
    const [left, top] = [Math.floor((w - 11) / 2), Math.floor((h - 11) / 2)]
    const at = (x: number, y: number) => emblem[y]?.[x] ?? '.'
    for (let y = -1; y <= 11; y++) {
      for (let x = -1; x <= 11; x++) {
        const mark = at(x, y)
        // A dark line all round, so it stands off whatever is behind it.
        const beside = [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => at(x + dx, y + dy) !== '.'))
        if (mark !== '.' || beside) cells[(top + y) * w + left + x] = mark === '#' ? CREAM : mark === 'o' ? bright : HARBOR
      }
    }
  }
  const corner = (x: number, y: number) => Math.min(x, w - 1 - x) + Math.min(y, h - 1 - y)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1
      if (corner(x, y) < 2) cells[y * w + x] = 0
      else if (edge || corner(x, y) === 2) cells[y * w + x] = CREAM
    }
  }
  return cells
}

/** The colour a tile throws on what's under it: its brightest ink, by how much of it there is. */
export function tileLight(cells: Uint8Array): number[] {
  const count = new Array<number>(TILE_INKS.length).fill(0)
  for (const ink of cells) count[ink]++
  const best = [ROYAL, BLUE, SKY, IRIS, RED, ROSE, AMBER, SUN].toSorted((a, b) => count[b] - count[a])[0]
  return [1, 3, 5].map((at) => parseInt(TILE_INKS[best].slice(at, at + 2), 16) / 255)
}
