// npm test: the student home's skyline (student/skyline.ts).

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { INKS, skyline } from './skyline.ts'

test('it draws at a phone’s width and a wide screen’s, in its own inks only, the same each time', () => {
  for (const cols of [60, 90, 320, 640]) {
    const { cells, windows, rows } = skyline(cols, 80)
    assert.equal(cells.length, cols * rows)
    assert.ok(cells.every((ink) => ink < INKS.length))
    assert.ok(windows.length > 20 && windows.every((at) => at >= 0 && at < cells.length))
    assert.deepEqual(skyline(cols, 80).cells, cells)
  }
})

test('the top left, where the title stands, is nearly clear, and the foot has gone dark', () => {
  const { cells, cols, rows } = skyline(320, 80)
  const drawn = (x0: number, x1: number, y0: number, y1: number) => {
    let count = 0
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (cells[y * cols + x]) count++
    return count / ((x1 - x0) * (y1 - y0))
  }
  assert.ok(drawn(0, 130, 0, 30) < 0.06)
  assert.ok(drawn(0, cols, rows - 2, rows) < 0.06)
})
