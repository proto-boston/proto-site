// npm test: the pictures for things on the calendar without one (student/covers.ts).

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EVENT_KINDS } from '../../shared/constants.ts'
import { cover, INKS, type CoverKind } from './covers.ts'

const KINDS: CoverKind[] = ['Hackathon', ...EVENT_KINDS]
const SIZES = [[80, 50], [96, 60], [100, 63], [126, 79]]

test('every kind draws at every size a cover comes in, in its own inks only, the same each time', () => {
  for (const kind of KINDS) {
    for (const [cols, rows] of SIZES) {
      const cells = cover(kind, 'One 2027-02-20', cols, rows)
      assert.equal(cells.length, cols * rows)
      assert.ok(cells.every((ink) => ink < INKS.length), kind)
      const drawn = cells.reduce((count, ink) => count + Number(ink > 0), 0) / cells.length
      assert.ok(drawn > 0.15 && drawn < 0.95, `${kind} at ${cols}: ${drawn}`)
      assert.deepEqual(cover(kind, 'One 2027-02-20', cols, rows), cells)
    }
  }
})

test('two of a kind aren’t alike, and no two kinds are', () => {
  const differ = (a: Uint8Array, b: Uint8Array) => a.reduce((count, ink, at) => count + Number(ink !== b[at]), 0) / a.length
  const all = KINDS.map((kind) => cover(kind, 'One', 100, 63))
  KINDS.forEach((kind, at) => {
    assert.ok(differ(all[at], cover(kind, 'Two', 100, 63)) > 0.01, kind)
    all.slice(at + 1).forEach((other) => assert.ok(differ(all[at], other) > 0.2, kind))
  })
})
