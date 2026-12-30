// npm test: the drawing board.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DRAWING } from '../../../shared/protoverse.ts'
import { DRAWING_INKS } from '../../../shared/protoverseInks.ts'
import { blank, fill, H, isBlank, lineTo, pack, pagesOf, paint, redo, tip, turn, undo, unpack, W } from './drawing.ts'

test('it’s the size and the inks the server takes', () => {
  assert.deepEqual([W, H, DRAWING_INKS.length], [DRAWING.w, DRAWING.h, DRAWING.inks])
  assert.match(pack(paint(blank(), [[0, 0]], 8)), new RegExp(`^[0-8]{${W * H}}$`))
  assert.deepEqual(unpack(pack(paint(blank(), [[3, 4]], 5))), paint(blank(), [[3, 4]], 5))
  assert.ok(isBlank(unpack('123')))
})

test('a line has no gaps, whichever way it goes', () => {
  for (const to of [[20, 3], [3, 20], [0, 0], [10, 10], [31, 9]] as const) {
    const line = lineTo([10, 10], to)
    assert.deepEqual([line[0], line.at(-1)], [[10, 10], to])
    for (const [at, [x, y]] of line.entries()) if (at) assert.ok(Math.max(Math.abs(x - line[at - 1][0]), Math.abs(y - line[at - 1][1])) === 1)
  }
})

test('the mirror draws both sides, and nothing wraps round an edge', () => {
  const cells = paint(blank(), [[0, 5]], 3, { size: 2, mirror: true })
  assert.deepEqual([cells[5 * W], cells[5 * W + W - 1]], [3, 3])
  assert.equal(cells.filter(Boolean).length, 8)
  assert.equal(paint(blank(), [[0, 0]], 1, { size: 4 }).filter(Boolean).length, 8)
  assert.equal(tip([5, 5], 4).length, 12)
})

test('filling stops at a line and doesn’t cross corners', () => {
  const wall = paint(blank(), lineTo([10, 0], [10, H - 1]), 1)
  const cells = fill(wall, [0, 0], 4)
  assert.equal(cells.filter((ink) => ink === 4).length, 10 * H)
  assert.equal(fill(wall, [0, 0], 4, true).filter((ink) => ink === 4).length, (W - 1) * H)
  assert.deepEqual(fill(cells, [0, 0], 4), cells)
})

test('undo and redo go back and forth, and a new stroke ends what was ahead', () => {
  const one = paint(blank(), [[1, 1]], 1)
  const two = paint(one, [[2, 2]], 2)
  let pages = turn(turn(pagesOf(blank()), one), two)
  assert.equal(turn(pages, two), pages)
  pages = undo(pages)
  assert.deepEqual(pages.now, one)
  assert.deepEqual(redo(pages).now, two)
  assert.deepEqual(turn(pages, blank()).future, [])
  assert.deepEqual(undo(undo(undo(pages))).now, blank())
})
