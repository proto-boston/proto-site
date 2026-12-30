// npm test: the Protoverse's ground, groups and crowd, without a screen.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Crowd, headingOf, turnTo } from './crowd.ts'
import { plan, share, spell } from './groups.ts'
import { across, down, Ground, placeAt, SIDE } from './space.ts'
import { printed, TILE, tileArt } from './tiles.ts'
import { lit } from './world.ts'

const TOPICS = ['AI', 'Health', 'Climate', 'Games', 'Hardware', 'Finance']
const topicsOf = (person: number) => (person % 11 === 0 ? [] : [TOPICS[person % 6], TOPICS[(person * 5 + 1) % 6]])
const nowhere = (count: number) => ({ x: new Float32Array(count), z: new Float32Array(count) })

test('a place on screen leads back to the place in the world', () => {
  for (const [x, z, height] of [[3, -7, 0], [-12.5, 4.25, 8]]) {
    const back = placeAt(across(x, z), down(x, z, height), height)
    assert.ok(Math.abs(back.x - x) < 1e-6 && Math.abs(back.z - z) < 1e-6)
  }
})

test('everyone is in one group they belong to, and nobody is left out', () => {
  const groups = share(500, topicsOf, 'Everything else')
  const seen = groups.flatMap((group) => group.people)
  assert.equal(seen.length, 500)
  assert.equal(new Set(seen).size, 500)
  for (const group of groups) for (const person of group.people) assert.ok(topicsOf(person).includes(group.key) || (group.key === 'Everything else' && topicsOf(person).length === 0))
  const sizes = groups.filter((group) => group.key !== 'Everything else').map((group) => group.people.length)
  assert.ok(Math.max(...sizes) - Math.min(...sizes) < 25, `sizes ${sizes}`)
})

test('places stand clear of each other, and everyone on them has room to move', () => {
  const { groups, x, z, reach } = plan(share(1000, topicsOf, 'Everything else'), nowhere(1000))
  for (const [i, a] of groups.entries()) for (const b of groups.slice(i + 1)) assert.ok(Math.hypot(a.island.x - b.island.x, a.island.z - b.island.z) > a.island.radius + b.island.radius)
  let nearest = Infinity
  for (let i = 0; i < 1000; i++) for (let j = 0; j < i; j++) nearest = Math.min(nearest, Math.hypot(x[i] - x[j], z[i] - z[j]))
  assert.ok(nearest > 1, `nearest ${nearest}`)
  assert.ok(reach < SIDE / 2 - 8, `reach ${reach}`)
})

test('two hundred people in sixty teams have open floor all round them, and it all fits on the ground', () => {
  const teams = Array.from({ length: 60 }, (_, team) => ({ key: `${team}`, label: '', grown: team % 9, people: [0, 1, 2].map((one) => team * 3 + one) }))
  const { x, z, towers, groups, reach } = plan(teams, nowhere(180), { close: true })
  let nearest = Infinity
  for (let i = 0; i < 180; i++) for (let j = 0; j < i; j++) nearest = Math.min(nearest, Math.hypot(x[i] - x[j], z[i] - z[j]))
  assert.ok(nearest > 1.6, `nearest ${nearest}`)
  assert.ok(reach < SIDE / 2 - 8, `reach ${reach}`)
  // A tower for everyone who has done anything, clear of people, and taller the more they did.
  assert.equal(towers.length, teams.filter(({ grown }) => grown > 0).length)
  for (const tower of towers) for (let i = 0; i < 180; i++) assert.ok(Math.hypot(tower.x - x[i], tower.z - z[i]) > 1.8, 'someone stands in a tower')
  const heightOf = (grown: number) => towers.find((tower) => groups[tower.group].grown === grown)!.height
  assert.ok(heightOf(1) < heightOf(4) && heightOf(4) < heightOf(7) && heightOf(8) === heightOf(7))
})

test('nobody walks through a tower, and everyone gets past it', () => {
  const crowd = new Crowd(3)
  crowd.mine = 2
  crowd.place([0, 0, 0], [0, 0.4, 20])
  crowd.towers = [{ x: 5, z: 0 }]
  crowd.send([10, 10, 0], [0, 0.4, 20])
  let nearest = Infinity
  for (let step = 0; step < 30 * 12; step++) {
    crowd.step()
    for (const i of [0, 1]) nearest = Math.min(nearest, Math.hypot(crowd.x[i] - 5, crowd.z[i]))
  }
  assert.ok(nearest > 1.6, `nearest ${nearest}`)
  assert.equal(crowd.walking(), 0)
})

test('a thousand people cross over to new places on foot and end up in nobody else’s place', () => {
  const crowd = new Crowd(1000)
  const first = plan([{ key: 'a', label: '', people: Array.from({ length: 1000 }, (_, i) => i) }], crowd)
  crowd.place(first.x, first.z)
  const next = plan(share(1000, topicsOf, 'Everything else'), crowd)
  crowd.send(next.x, next.z)
  let steps = 0
  let furthest = 0
  while ((steps < 30 || crowd.walking() > 0) && steps < 30 * 20) {
    crowd.step()
    steps++
    for (let i = 0; i < 1000; i++) furthest = Math.max(furthest, Math.hypot(crowd.x[i] - crowd.px[i], crowd.z[i] - crowd.pz[i]))
  }
  assert.equal(crowd.walking(), 0)
  assert.ok(steps < 30 * 9, `took ${steps / 30} seconds`)
  assert.ok(furthest < 1.1, `someone jumped ${furthest}`)
  let nearest = Infinity
  for (let i = 0; i < 1000; i++) for (let j = 0; j < i; j++) nearest = Math.min(nearest, Math.hypot(crowd.x[i] - crowd.x[j], crowd.z[i] - crowd.z[j]))
  assert.ok(nearest > 0.55, `nearest ${nearest}`)
})

test('with less motion asked for, they’re there at once', () => {
  const crowd = new Crowd(50)
  crowd.still = true
  const to = plan([{ key: 'a', label: '', people: Array.from({ length: 50 }, (_, i) => i) }], crowd)
  crowd.send(to.x, to.z)
  assert.equal(crowd.walking(), 0)
})

test('your own person goes where you push, stops at the edge, and pushes the others aside', () => {
  const crowd = new Crowd(2)
  crowd.mine = 0
  crowd.reach = 10
  crowd.place([0, 1], [0, 0])
  crowd.push = { x: 1, z: 0 }
  for (let i = 0; i < 150; i++) crowd.step()
  assert.ok(Math.abs(Math.hypot(crowd.x[0], crowd.z[0]) - 10) < 0.01)
  assert.equal(crowd.doing[0], 'run')
  assert.ok(Math.abs(turnTo(crowd.heading[0], headingOf(1, 0))) < 0.01)
  crowd.push = { x: 0, z: 0 }
  crowd.goal = { x: 3, z: 0 }
  for (let i = 0; i < 90; i++) crowd.step()
  assert.ok(Math.hypot(crowd.x[0] - 3, crowd.z[0]) < 0.2)
  assert.equal(crowd.doing[0], 'idle')
})

test('the ground rises under a place, goes flat after it, and never jumps when it changes again', () => {
  const ground = new Ground()
  const island = { x: 0, z: 0, radius: 8, height: 8, ink: 1 }
  ground.raise([island], 0)
  assert.ok(ground.heightAt(0.5, 0.5, 0) < 7.5)
  assert.equal(ground.heightAt(0.5, 0.5, 5), 8)
  assert.ok(Math.abs(ground.heightAt(30, 30, 5)) < 7.3)
  const [half, x, z] = [5.4, 3.5, 2.5]
  ground.raise([], 5)
  const before = ground.heightAt(x, z, half)
  ground.raise([island], half)
  assert.ok(Math.abs(ground.heightAt(x, z, half) - before) < 0.01)
})

test('a word is spelled straight across the screen, a person to a square, with everyone else round it', () => {
  const { x, z, spelling, groups, reach } = spell('PROTO', Array.from({ length: 220 }, (_, i) => i), nowhere(220))
  const rows = new Set([...spelling].map((i) => Math.round(down(x[i], z[i]))))
  assert.equal(rows.size, 7)
  assert.ok([...spelling].every((i) => Math.hypot(x[i], z[i]) < groups[0].island.radius))
  assert.ok(Array.from({ length: 220 }, (_, i) => i).every((i) => spelling.has(i) || Math.hypot(x[i], z[i]) > groups[0].island.radius))
  assert.ok(reach < 50)
})

test('a landing runs outward through the ground and dies away', () => {
  const ground = new Ground()
  ground.raise([{ x: 0, z: 0, radius: 40, height: 8, ink: 1 }], -50)
  ground.ripple(0.5, 0.5, 0, 9)
  assert.ok(ground.heightAt(0.5, 0.5, 0.01) > 15)
  assert.ok(ground.heightAt(17.5, 0.5, 0.1) < 8.1)
  assert.ok(ground.heightAt(17.5, 0.5, 1) > 10)
  assert.ok(ground.heightAt(17.5, 0.5, 6) < 8.1)
})

test('people turn the short way round, a little at a time', () => {
  assert.equal(headingOf(1, 1), 0)
  assert.ok(Math.abs(headingOf(1, -1) - Math.PI / 2) < 1e-9)
  const crowd = new Crowd(1)
  crowd.mine = 0
  crowd.heading[0] = crowd.aim[0] = 3
  crowd.aim[0] = -3
  crowd.step()
  assert.ok(Math.abs(turnTo(crowd.heading[0], -3)) < 0.01)
  crowd.aim[0] = 0
  crowd.step()
  assert.ok(Math.abs(turnTo(crowd.heading[0], 0)) > 2)
})

/** Forty people in two places, left to themselves for a while. */
const leftAlone = (seconds: number, watch: (crowd: Crowd) => void) => {
  const crowd = new Crowd(40, 3)
  const at = plan(share(40, (person) => [person % 2 ? 'AI' : 'Games'], 'Everything else'), nowhere(40))
  crowd.habits = Array.from({ length: 40 }, () => ['type', 'tinker'])
  crowd.place(at.x, at.z)
  crowd.roams = true
  for (let step = 0; step < seconds * 30; step++) {
    crowd.step()
    watch(crowd)
  }
  return { crowd, at }
}

test('people stroll and walk over to each other, stay near their own place, and come back to it', () => {
  const visits = new Set<number>()
  let furthest = 0
  const homes = plan(share(40, (person) => [person % 2 ? 'AI' : 'Games'], 'Everything else'), nowhere(40))
  const { crowd, at } = leftAlone(240, (crowd) => {
    for (let i = 0; i < 40; i++) {
      if (crowd.doing[i] === 'walk') visits.add(i)
      furthest = Math.max(furthest, Math.hypot(crowd.x[i] - homes.x[i], crowd.z[i] - homes.z[i]))
    }
  })
  assert.ok(visits.size > 10, `${visits.size} went anywhere`)
  assert.ok(furthest < 11, `someone was ${furthest} from their place`)
  // Most are at their own place at any moment, so you can still see who is with whom.
  const out = Array.from({ length: 40 }, (_, i) => Math.hypot(crowd.x[i] - at.x[i], crowd.z[i] - at.z[i])).filter((far) => far > 0.5)
  assert.ok(out.length < 14, `${out.length} away at once`)
})

test('a high five takes two, close by, on the same beat', () => {
  let seen = 0
  leftAlone(240, (crowd) => {
    const hands = Array.from({ length: 40 }, (_, i) => i).filter((i) => crowd.doing[i] === 'highfive')
    for (const i of hands) {
      const other = hands.find((j) => j !== i && crowd.began[j] === crowd.began[i] && Math.hypot(crowd.x[j] - crowd.x[i], crowd.z[j] - crowd.z[i]) < 1.5)
      assert.ok(other !== undefined, 'someone high-fived the air')
      seen++
    }
  })
  assert.ok(seen > 0, 'nobody did')
})

test('work goes well or badly, and people who watch clap', () => {
  const seen = new Set<string>()
  leftAlone(240, (crowd) => { for (const doing of crowd.doing) seen.add(doing) })
  for (const doing of ['talk', 'listen', 'facepalm', 'cheer', 'clap', 'shrug']) assert.ok(seen.has(doing), `nobody did ${doing}`)
})

test('someone with a question calls you over when you come near, and running into someone makes them jump', () => {
  const crowd = new Crowd(3, 5)
  crowd.place([0, 4, 20], [0, 0, 20])
  crowd.mine = 0
  crowd.asking = new Set([1])
  const seen = new Set<string>()
  for (let step = 0; step < 120; step++) {
    crowd.step()
    seen.add(crowd.doing[1])
  }
  assert.ok(seen.has('beckon'))
  crowd.push = { x: 1, z: 0 }
  for (let step = 0; step < 90; step++) {
    crowd.step()
    seen.add(crowd.doing[1])
  }
  assert.ok(seen.has('startle'))
  assert.notEqual(crowd.doing[2], 'startle')
})

test('what lights the floor is found once each: a place’s rim, its open spot and its tower', () => {
  const ground = new Ground()
  ground.raise([{ x: 0, z: 0, radius: 6, height: 4, ink: 3 }], 0, undefined, [{ x: 2.5, z: 1.5 }], [{ x: -6, z: -6, height: 26, ink: 3 }])
  const { rims, spots, towers } = lit(ground.cells)
  assert.deepEqual(spots, [{ x: 2.5, z: 1.5, height: 5, ink: 6 }])
  assert.deepEqual(towers, [{ x: -6, z: -6, height: 26, ink: 3 }])
  assert.ok(rims.length > 20 && rims.length < 60, `${rims.length} blocks of rim`)
  for (const rim of rims) assert.ok(rim.ink === 3 && Math.abs(Math.hypot(rim.x, rim.z) - 6) < 2)
})

test('a picture is printed in the tile’s inks inside the same frame as a cover', () => {
  const [w, h] = [TILE.w - 2, TILE.h - 2]
  const flat = (r: number, g: number, b: number, solid = 255) => Uint8Array.from({ length: w * h * 4 }, (_, at) => [r, g, b, solid][at % 4])
  const cover = tileArt('Anything', 'AI')
  const cream = printed(flat(246, 247, 233))
  // The frame and its cut corners are the cover's own.
  for (let y = 0; y < TILE.h; y++) for (const x of [0, TILE.w - 1]) assert.equal(cream[y * TILE.w + x], cover[y * TILE.w + x])
  assert.equal(cream[0], 0)
  assert.equal(new Set(cream.subarray(TILE.w * 5 + 3, TILE.w * 5 + TILE.w - 3)).size, 1)
  // A colour between two inks is the two of them in a pattern, and a see-through picture is the night.
  const between = new Set(printed(flat(15, 94, 212)).subarray(TILE.w * 5 + 3, TILE.w * 5 + TILE.w - 3))
  assert.equal(between.size, 2)
  assert.deepEqual([...new Set(printed(flat(255, 0, 0, 0)).subarray(TILE.w * 5 + 3, TILE.w * 5 + TILE.w - 3))], [1])
  // Light to dark across a picture takes more than two inks, and never one that isn't there.
  const ramp = printed(Uint8Array.from({ length: w * h * 4 }, (_, at) => (at % 4 === 3 ? 255 : Math.round((((at >> 2) % w) / (w - 1)) * 255))))
  assert.ok(new Set(ramp).size > 3 && ramp.every((ink) => ink < 13))
})
