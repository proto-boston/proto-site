import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Crowd, STEP } from './crowd.ts'
import { BASE, inFront, layFloor } from './floor.ts'
import { plan, ROAM } from './groups.ts'
import { SIDE } from './space.ts'
import { LEDGE, type Ledge, onLedge, vaultHeight } from './vault.ts'

/** Across the way from one side to the other, five blocks long. */
const WALL: Ledge = { x: 5.5, z: 0.5, long: 5, along: 'z' }

/** You, with the keys held one way from somewhere, for so many seconds. */
function walk(from: readonly [number, number], push: readonly [number, number], seconds: number, each: (crowd: Crowd) => void = () => {}): Crowd {
  const crowd = new Crowd(1)
  crowd.mine = 0
  crowd.place([from[0]], [from[1]])
  crowd.ledges = [WALL]
  crowd.push = { x: push[0], z: push[1] }
  for (let t = 0; t < seconds; t += STEP) {
    crowd.step()
    each(crowd)
  }
  return crowd
}

test('whoever walks at a low wall vaults it, straight or at a slant, and lands past it', () => {
  for (const push of [[1, 0], [1, 1], [1, -1]] as const) {
    const seen: number[] = []
    const crowd = walk([2, 0.5 - push[1] * 3], push, 1.5, (now) => {
      const over = now.vaulting(0)
      if (over >= 0) seen.push(over)
      else assert.ok(!onLedge(WALL, now.x[0], now.z[0]), 'they walked through it')
    })
    assert.ok(seen.length > 8 && seen.length < 20, `${seen.length} steps over it`)
    assert.ok(seen.every((over, i) => i === 0 || over >= seen[i - 1]))
    assert.equal(seen.at(-1), 1)
    assert.ok(crowd.x[0] > 7, `got to ${crowd.x[0]}`)
  }
})

test('their feet are above the wall for as long as they’re over it', () => {
  walk([2, 0.5], [1, 0], 1.5, (now) => {
    if (onLedge(WALL, now.x[0], now.z[0])) assert.ok(vaultHeight(now.vaulting(0)) >= LEDGE, `${vaultHeight(now.vaulting(0))} high at ${now.x[0]}`)
  })
  assert.ok(vaultHeight(0) < 0.01 && vaultHeight(1) < 0.01)
  assert.equal(vaultHeight(0, 7), 7)
})

test('turning round halfway doesn’t leave anyone in the wall', () => {
  const crowd = walk([2, 0.5], [1, 0], 1.5, (now) => {
    if (now.vaulting(0) > 0.3 && now.vaulting(0) < 0.5) now.push = { x: 0, z: 0 }
  })
  assert.equal(crowd.vaulting(0), -1)
  assert.ok(crowd.x[0] > 6.5 && !onLedge(WALL, crowd.x[0], crowd.z[0]))
  assert.equal(crowd.doing[0], 'idle')
})

test('end on they go round it, and along it they go by', () => {
  for (const [from, push] of [[[5.5, -6], [0, 1]], [[4.7, -4], [0.1, 1]]] as const) {
    const crowd = walk(from, push, 3, (now) => assert.ok(now.vaulting(0) >= 0 || !onLedge(WALL, now.x[0], now.z[0])))
    assert.ok(crowd.z[0] > 4, `stuck at ${crowd.x[0]}, ${crowd.z[0]}`)
  }
})

test('high enough in a jump, they’re over it without a vault', () => {
  const crowd = walk([2, 0.5], [1, 0], 1.5, (now) => {
    now.high = 20
    assert.equal(now.vaulting(0), -1)
  })
  assert.ok(crowd.x[0] > 8)
})

test('a click on a wall, or just before it, is somewhere they get to and stop', () => {
  for (const x of [5.5, 4.6, 4.2, 6.5]) {
    const crowd = new Crowd(1)
    crowd.mine = 0
    crowd.place([0], [0.5])
    crowd.ledges = [WALL]
    crowd.goal = { x, z: 0.5 }
    for (let step = 0; step < 90; step++) crowd.step()
    assert.equal(crowd.goal, null, `still on the way to ${x}`)
    assert.ok(!onLedge(WALL, crowd.x[0], crowd.z[0]))
  }
})

test('the crowd vaults too, gets where it’s going, and nobody stands in a wall', () => {
  const crowd = new Crowd(30, 4)
  const spread = (x: number) => [Array.from({ length: 30 }, () => x), Array.from({ length: 30 }, (_, i) => (i - 15) * 0.9)] as const
  crowd.place(...spread(-2))
  crowd.ledges = [WALL]
  crowd.send(...spread(13))
  const vaulted = new Set<number>()
  for (let step = 0; step < 30 * 15; step++) {
    crowd.step()
    for (let i = 0; i < 30; i++) {
      if (crowd.vaulting(i) >= 0) vaulted.add(i)
      else assert.ok(!onLedge(WALL, crowd.x[i], crowd.z[i]), `${i} is in the wall`)
    }
  }
  assert.ok(vaulted.size >= 4, `${vaulted.size} vaulted`)
  assert.equal(crowd.walking(), 0)
})

test('someone who’s here themselves is seen to vault where they cross one, and not when they stand there', () => {
  const crowd = new Crowd(2)
  crowd.ledges = [WALL]
  const over = [4.5, 5.5, 6.5].map((x) => {
    crowd.guide(1, { x, z: 0.5, heading: Math.PI / 4, doing: 'run' })
    return crowd.vaulting(1)
  })
  assert.ok(over[0] > 0 && over[0] < 0.1 && Math.abs(over[1] - 0.5) < 1e-6 && over[2] > 0.9 && over[2] < 1, `${over}`)
  crowd.guide(1, { x: 5.5, z: 0.5, heading: Math.PI / 4, doing: 'idle' })
  assert.equal(crowd.vaulting(1), -1)
})

test('only people near someone who jumps jump along, and nobody who’s here themselves', () => {
  const crowd = new Crowd(12, 3)
  crowd.place(Array.from({ length: 12 }, (_, i) => (i < 8 ? i * 0.5 : 40)), Array.from({ length: 12 }, () => 0))
  crowd.mine = 0
  crowd.guide(1, { x: 0.5, z: 0, heading: 0, doing: 'idle' })
  const jumpers = crowd.jumpers(0)
  assert.ok(jumpers.length > 0 && jumpers.every(({ person }) => person > 1 && person < 8))
})

test('low walls stand on level floor, clear of every gathering and of where you come in', () => {
  const teams = Array.from({ length: 12 }, (_, g) => ({ key: `${g}`, label: '', people: [g * 3, g * 3 + 1, g * 3 + 2] }))
  const at = { x: new Float32Array(220), z: new Float32Array(220) }
  const { groups, reach, x, z, roam } = plan([...teams, { key: 'rest', label: '', loose: true, people: Array.from({ length: 184 }, (_, i) => 36 + i) }], at, { spread: true })
  const circles = groups.filter((group) => group.key !== 'rest').map(({ patch }) => patch)
  const { ledges, height, solid } = layFloor(reach, circles)
  assert.ok(ledges.length >= 5, `${ledges.length} walls`)
  const high = (px: number, pz: number) => height[(Math.floor(pz) + SIDE / 2) * SIDE + Math.floor(px) + SIDE / 2]
  for (const ledge of ledges) {
    for (const patch of circles) assert.ok(Math.hypot(patch.x - ledge.x, patch.z - ledge.z) > patch.radius + ledge.long / 2)
    assert.ok(!inFront(ledge.x, ledge.z, reach, 6))
    for (const one of solid) assert.ok(!onLedge(ledge, one.x, one.z, 2))
    const [ax, az] = ledge.along === 'z' ? [1, 0] : [0, 1]
    const floor = high(ledge.x, ledge.z) - LEDGE
    assert.ok(floor >= BASE)
    for (const off of [-3, -1, 1, 3]) assert.equal(high(ledge.x + ax * off, ledge.z + az * off), floor)
  }
  // And nobody in the crowd is stood on one, or ends up in one.
  const crowd = new Crowd(220)
  ;[crowd.solid, crowd.ledges, crowd.roam, crowd.roams] = [solid, ledges, roam, true]
  crowd.place(x, z)
  let vaults = 0
  for (let step = 0; step < 30 * 60; step++) {
    crowd.step()
    for (let i = 0; i < 220; i++) {
      if (crowd.vaulting(i) >= 0) vaults++
      else assert.ok(!ledges.some((ledge) => onLedge(ledge, crowd.x[i], crowd.z[i])), `${i} stands in a wall`)
    }
  }
  assert.equal(roam.length, 220 * ROAM)
  assert.ok(vaults > 0, 'nobody vaulted in a minute')
})
