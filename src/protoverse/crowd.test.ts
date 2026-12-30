import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Crowd, STEP } from './crowd.ts'

/** Twelve people round the middle, the last of them live. */
const LIVE = 11
const home = (i: number) => ({ x: Math.cos((i / 12) * Math.PI * 2) * 4, z: Math.sin((i / 12) * Math.PI * 2) * 4 })
function crowd() {
  const made = new Crowd(12, 3)
  const homes = Array.from({ length: 12 }, (_, i) => home(i))
  made.place(homes.map(({ x }) => x), homes.map(({ z }) => z))
  return made
}
const run = (made: Crowd, seconds: number, each: () => void = () => {}) => {
  for (let t = 0; t < seconds; t += STEP) {
    each()
    made.step()
  }
}

test('someone who’s here themselves is only ever where they put themselves', () => {
  const made = crowd()
  made.mine = 0
  let at = -6
  run(made, 60, () => {
    at += STEP * 0.2
    made.guide(LIVE, { x: at, z: 0.5, heading: 1, doing: 'walk' })
    made.answer(0, 'wave')
  })
  assert.ok(Math.abs(made.x[LIVE] - at) < 1e-3 && Math.abs(made.z[LIVE] - 0.5) < 1e-3)
  assert.equal(made.doing[LIVE], 'walk')
  assert.equal(made.heading[LIVE], 1)
  // Their legs went as far as they did.
  assert.ok(Math.abs(made.walked[LIVE] - 12) < 0.1, `${made.walked[LIVE]}`)
})

test('the crowd makes room for them', () => {
  const made = crowd()
  let nearest = Infinity
  run(made, 20, () => made.guide(LIVE, { ...home(2), heading: 0, doing: 'idle' }))
  for (let i = 0; i < LIVE; i++) nearest = Math.min(nearest, Math.hypot(made.x[i] - made.x[LIVE], made.z[i] - made.z[LIVE]))
  assert.ok(nearest > 0.5, `someone stood in them, ${nearest} off`)
  // And without shuffling about: whoever's place it is waits beside it.
  const before = made.walked[2]
  run(made, 1, () => made.guide(LIVE, { ...home(2), heading: 0, doing: 'idle' }))
  assert.ok(made.walked[2] - before < 0.4, `they walked ${made.walked[2] - before} in a second`)
})

test('when they go, the crowd walks them back to their own place', () => {
  const made = crowd()
  made.guide(LIVE, { x: 12, z: 9, heading: 0, doing: 'dance' })
  made.release(LIVE)
  assert.equal(made.guided.size, 0)
  let back = Infinity
  run(made, 30, () => (back = Math.min(back, Math.hypot(made.x[LIVE] - home(LIVE).x, made.z[LIVE] - home(LIVE).z))))
  assert.ok(back < 1, `they got no nearer than ${back}`)
  // Letting go of someone who wasn't here changes nothing.
  made.release(3)
})

test('being put somewhere from far off isn’t walked', () => {
  const made = crowd()
  made.guide(LIVE, { x: 0, z: 0, heading: 0, doing: 'idle' })
  const before = made.walked[LIVE]
  made.guide(LIVE, { x: 90, z: 0, heading: 0, doing: 'idle' })
  assert.equal(made.walked[LIVE], before)
})

test('with less motion asked for, they’re back at their own place at once', () => {
  const made = crowd()
  made.still = true
  made.guide(LIVE, { x: 12, z: 9, heading: 0, doing: 'dance' })
  made.release(LIVE)
  assert.ok(Math.hypot(made.x[LIVE] - home(LIVE).x, made.z[LIVE] - home(LIVE).z) < 1e-3)
  const before = [...made.x]
  run(made, 1)
  assert.deepEqual([...made.x], before)
})
