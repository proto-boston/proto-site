// npm test: the student home's skyline (student/skyline.ts).

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { frame, INKS, skyline } from './skyline.ts'

const at = (cols: number, rows: number, seconds: number) => {
  const cells = new Uint8Array(cols * rows)
  frame(skyline(cols, rows), seconds, cells)
  return cells
}
const TIMES = [0, 3, 11.4, 25, 90]

test('it draws at a phone’s width and a wide screen’s, in its own inks only, the same each time', () => {
  for (const cols of [60, 90, 320, 640]) {
    const { windows, city } = skyline(cols, 56)
    assert.ok(windows.length > 20 && windows.every((window) => window >= 0 && window < city.length))
    for (const seconds of TIMES) {
      const cells = at(cols, 56, seconds)
      assert.ok(cells.every((ink) => ink < INKS.length))
      assert.deepEqual(at(cols, 56, seconds), cells)
    }
  }
})

test('the top left, where the title stands, stays nearly clear, and the foot stays dark', () => {
  const [cols, rows] = [320, 56]
  for (const seconds of TIMES) {
    const cells = at(cols, rows, seconds)
    const drawn = (x1: number, y0: number, y1: number) => cells.reduce((count, ink, cell) => count + Number(ink > 0 && cell % cols < x1 && cell >= y0 * cols && cell < y1 * cols), 0) / (x1 * (y1 - y0))
    assert.ok(drawn(130, 0, 20) < 0.08, `title at ${seconds}s: ${drawn(130, 0, 20)}`)
    assert.ok(drawn(cols, rows - 2, rows) < 0.06, `foot at ${seconds}s: ${drawn(cols, rows - 2, rows)}`)
  }
})

test('it moves, a little at a time: some of it changes in a second, most of it doesn’t', () => {
  const before = at(320, 56, 10)
  const after = at(320, 56, 11)
  const changed = before.reduce((count, ink, cell) => count + Number(ink !== after[cell]), 0) / before.length
  assert.ok(changed > 0.01 && changed < 0.2, String(changed))
})
