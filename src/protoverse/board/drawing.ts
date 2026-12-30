// The drawing board's own rules: squares, lines between them, filling, mirroring, and going back.
// A drawing is a list of inks, row by row, 0 the paper. DRAWING in shared/protoverse.ts has the
// same size; it isn't read from there so the server's checking stays out of the page.

export const W = 48
export const H = 32
export type Cells = Uint8Array<ArrayBuffer>
export type Square = readonly [x: number, y: number]

export const blank = (): Cells => new Uint8Array(W * H)
export const pack = (cells: Cells) => cells.join('')
export const unpack = (drawing: string | null): Cells => (drawing?.length === W * H ? Uint8Array.from(drawing, Number) : blank())
export const isBlank = (cells: Cells) => cells.every((ink) => ink === 0)

/** Every square from one to another, so a quick hand still leaves a line. */
export function lineTo([x, y]: Square, [toX, toY]: Square): Square[] {
  const [dx, dy] = [Math.abs(toX - x), -Math.abs(toY - y)]
  const [sx, sy] = [x < toX ? 1 : -1, y < toY ? 1 : -1]
  const squares: Square[] = []
  for (let off = dx + dy; ; ) {
    squares.push([x, y])
    if (x === toX && y === toY) return squares
    const twice = off * 2
    if (twice >= dy) [off, x] = [off + dy, x + sx]
    if (twice <= dx) [off, y] = [off + dx, y + sy]
  }
}

const mirrored = (squares: readonly Square[], mirror: boolean) => (mirror ? [...squares, ...squares.map(([x, y]): Square => [W - 1 - x, y])] : squares)

/** The squares a pencil this many across covers, with its middle on one. */
export function tip([x, y]: Square, size: number): Square[] {
  const back = Math.floor((size - 1) / 2)
  // The largest has its corners off, so it's round.
  const round = (dx: number, dy: number) => size < 4 || !((dx === 0 || dx === size - 1) && (dy === 0 || dy === size - 1))
  return Array.from({ length: size * size }, (_, at): Square => [at % size, Math.floor(at / size)]).filter(([dx, dy]) => round(dx, dy)).map(([dx, dy]): Square => [x - back + dx, y - back + dy])
}

/** Ink some squares, and their reflections. What's off the edge is let go. */
export function paint(cells: Cells, squares: readonly Square[], ink: number, { size = 1, mirror = false } = {}): Cells {
  const next = cells.slice()
  for (const [x, y] of mirrored(squares.flatMap((square) => tip(square, size)), mirror)) if (x >= 0 && x < W && y >= 0 && y < H) next[y * W + x] = ink
  return next
}

/** Fill everything joined to a square that's the same ink as it. */
export function fill(cells: Cells, square: Square, ink: number, mirror = false): Cells {
  const next = cells.slice()
  for (const [fromX, fromY] of mirrored([square], mirror)) {
    const was = next[fromY * W + fromX]
    if (was === ink) continue
    const todo: Square[] = [[fromX, fromY]]
    while (todo.length) {
      const [x, y] = todo.pop()!
      if (x < 0 || x >= W || y < 0 || y >= H || next[y * W + x] !== was) continue
      next[y * W + x] = ink
      todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1])
    }
  }
  return next
}

const same = (a: Cells, b: Cells) => a.every((ink, at) => ink === b[at])
const KEPT = 120

/** What's drawn, and every step either side of it. */
export interface Pages {
  past: readonly Cells[]
  now: Cells
  future: readonly Cells[]
}
export const pagesOf = (cells: Cells): Pages => ({ past: [], now: cells, future: [] })
/** One stroke done. A stroke that changed nothing isn't a step. */
export const turn = (pages: Pages, cells: Cells): Pages => (same(pages.now, cells) ? pages : { past: [...pages.past, pages.now].slice(-KEPT), now: cells, future: [] })
export const undo = ({ past, now, future }: Pages): Pages => (past.length ? { past: past.slice(0, -1), now: past.at(-1)!, future: [now, ...future] } : { past, now, future })
export const redo = ({ past, now, future }: Pages): Pages => (future.length ? { past: [...past, now], now: future[0], future: future.slice(1) } : { past, now, future })
