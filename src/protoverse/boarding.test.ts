// npm test: the plane for the next hackathon, and those boarding it.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { departuresOf, LONG, passengerAt, PASSENGERS, planeBoxes, standOf } from './boarding.ts'
import { BASE } from './floor.ts'

const stand = standOf(74)
const everyone = (time: number) => Array.from({ length: PASSENGERS }, (_, which) => passengerAt(which, time, stand))

test('people come round the plane, wait in line and go up the stairs, and nobody stands on another', () => {
  for (let time = 0; time < 60; time += 0.25) {
    const there = everyone(time).flatMap((one) => one ?? [])
    assert.ok(there.length >= 11, `${there.length} of them`)
    for (const [i, a] of there.entries()) for (const b of there.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.9, `two at once after ${time} s`)
  }
})

test('nobody jumps from one place to another while they can be seen', () => {
  for (let which = 0; which < PASSENGERS; which++) {
    let before = passengerAt(which, 0, stand)
    for (let time = 0.05; time < 60; time += 0.05) {
      const now = passengerAt(which, time, stand)
      if (before && now) {
        assert.ok(Math.hypot(now.x - before.x, now.z - before.z) < 0.35, `${which} at ${time.toFixed(2)} s`)
        assert.ok(Math.abs(now.height - before.height) < 2)
      } else if (now) assert.ok(now.x < stand.x - 3, 'they come from behind it')
      else if (before) assert.ok(before.x < stand.x + 1.5 && before.height > BASE + 15, 'they go in by the door')
      before = now
    }
  }
})

test('as many windows are lit as there are people going, and its board clears it', () => {
  const lamps = (going: number) => planeBoxes(stand, going).filter((value, at) => at % 7 === 6 && value === 7).length
  assert.deepEqual([lamps(0), lamps(2), lamps(60)], [0, 3, 7])
  const board = departuresOf(stand)
  assert.ok(board.x < stand.x && board.z - board.long / 2 > stand.z && board.z + board.long / 2 > stand.z + LONG)
})
