// npm test: the Protoverse's ground, groups and crowd, without a screen.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Crowd, headingOf, turnTo } from './crowd.ts'
import { BASE, inFront, layFloor, OUT } from './floor.ts'
import { hereOf, plan, ROAM, share, spell } from './groups.ts'
import { SCENE, SCENE_INKS, scene } from './scene.ts'
import { DOMAINS } from '../../shared/match.ts'
import { across, down, Ground, placeAt, SIDE } from './space.ts'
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
  for (const [i, a] of groups.entries()) for (const b of groups.slice(i + 1)) assert.ok(Math.hypot(a.patch.x - b.patch.x, a.patch.z - b.patch.z) > a.patch.radius + b.patch.radius)
  let nearest = Infinity
  for (let i = 0; i < 1000; i++) for (let j = 0; j < i; j++) nearest = Math.min(nearest, Math.hypot(x[i] - x[j], z[i] - z[j]))
  assert.ok(nearest > 1, `nearest ${nearest}`)
  assert.ok(reach < SIDE / 2 - 8, `reach ${reach}`)
})

test('sixty teams and a hundred on their own share one plaza: teams in circles, the rest all over it', () => {
  const teams = Array.from({ length: 60 }, (_, team) => ({ key: `${team}`, label: '', people: [0, 1, 2].map((one) => team * 3 + one) }))
  const alone = { key: 'alone', label: '', loose: true, people: Array.from({ length: 100 }, (_, i) => 180 + i) }
  const { x, z, groups, facing, billboard, reach, roam } = plan([...teams, alone], nowhere(280), { spread: true })
  let nearest = Infinity
  for (let i = 0; i < 280; i++) for (let j = 0; j < i; j++) nearest = Math.min(nearest, Math.hypot(x[i] - x[j], z[i] - z[j]))
  assert.ok(nearest > 0.9, `nearest ${nearest}`)
  // Each team is round its own middle and looks into it, near enough to talk.
  const circles = groups.filter((group) => group.key !== 'alone')
  for (const { patch, people } of circles) {
    for (const i of people) {
      const out = Math.hypot(x[i] - patch.x, z[i] - patch.z)
      assert.ok(out > 0.8 && out < 1.4, `${out} from the middle`)
      assert.ok(Math.abs(turnTo(headingOf(patch.x - x[i], patch.z - z[i]), facing[i])) < 0.5)
    }
  }
  for (const i of alone.people) assert.ok(Number.isNaN(facing[i]))
  // Nobody has gathered before the billboard or where you begin, and those alone reach every quarter of it.
  const here = hereOf(reach)
  for (const { patch: { x: bx, z: bz } } of circles) assert.ok(!inFront(bx, bz, reach) && Math.hypot(bx - here.x, bz - here.z) > 6)
  const quarters = new Set(alone.people.map((i) => `${x[i] > 0}${z[i] > 0}`))
  assert.equal(quarters.size, 4)
  for (const i of alone.people) assert.ok(Math.hypot(x[i], z[i]) < reach + OUT && roam[i * ROAM + 3] > 0)
  assert.equal(roam[ROAM * 4 + 3], 0)
  // The billboard stands past the rim, and all of it is on the ground there is.
  assert.ok(billboard && -billboard.x > reach && -billboard.x < SIDE / 2)
})

test('the city begins at no one distance, leaves its streets open, and keeps clear of the billboard and everyone who has gathered', () => {
  const { groups, billboard, reach } = plan(share(220, topicsOf, 'Everything else'), nowhere(220), { spread: true })
  const { solid, ink, height } = layFloor(reach, groups.map(({ patch }) => patch))
  assert.ok(solid.length > 60, `${solid.length} buildings`)
  const from = solid.map(({ x, z }) => Math.hypot(x, z))
  assert.ok(Math.max(...from) - Math.min(...from) > 20)
  for (const { patch } of groups) for (const { x, z, wall } of solid) assert.ok(Math.hypot(x - patch.x, z - patch.z) > patch.radius + wall)
  for (const { x, z } of solid) assert.ok(!(x > billboard!.x && x < 0 && Math.abs(z) < billboard!.long / 2))
  // The same blocks that stand up are the ones nobody walks through.
  for (const { x, z } of solid) {
    const at = (z + SIDE / 2) * SIDE + x + SIDE / 2
    assert.ok(Math.abs(ink[at] - 20) < 1e-6 && height[at] > 25)
  }
})

test('two hundred gatherings are laid out in a moment, none on another', () => {
  const people = (g: number) => [g * 3, g * 3 + 1, g * 3 + 2]
  const teams = Array.from({ length: 200 }, (_, g) => ({ key: `g${g}`, label: '', people: people(g), heat: g < 6 ? 2 : 0 }))
  const began = performance.now()
  const { groups } = plan([...teams, { key: 'rest', label: '', loose: true, people: Array.from({ length: 400 }, (_, i) => 600 + i) }], nowhere(1000), { spread: true })
  assert.ok(performance.now() - began < 2500, `${performance.now() - began} ms`)
  const circles = groups.filter(({ key }) => key !== 'rest').map(({ patch }) => patch)
  assert.equal(circles.length, 200)
  for (const [i, a] of circles.entries()) for (const b of circles.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 3)
})

test('the floor is level where people have gathered, and before the billboard', () => {
  const { groups, reach } = plan(share(220, topicsOf, 'Everything else'), nowhere(220), { spread: true })
  const { height, ink } = layFloor(reach, groups.map(({ patch }) => patch))
  const at = (px: number, pz: number) => (Math.floor(pz) + SIDE / 2) * SIDE + Math.floor(px) + SIDE / 2
  for (const { patch } of groups) for (const [dx, dz] of [[0, 0], [1, 1], [-1, 1], [1, -1]]) assert.equal(height[at(patch.x + dx, patch.z + dz)], BASE)
  for (let j = -14; j < 14; j++) for (let i = 15; i < 20; i++) assert.deepEqual([height[at(i - reach, j)], ink[at(i - reach, j)]], [BASE, 0])
})

test('a team in a circle talks among itself, stays there, and looks in', () => {
  const crowd = new Crowd(5)
  const { x, z, facing, roam } = plan([{ key: 'team', label: '', people: [0, 1, 2, 3] }, { key: 'rest', label: '', loose: true, people: [4] }], crowd)
  ;[crowd.facing, crowd.roam, crowd.roams] = [facing, roam, true]
  crowd.place(x, z)
  let talking = 0
  for (let step = 0; step < 30 * 60; step++) {
    crowd.step()
    for (const i of [0, 1, 2, 3]) {
      if (crowd.doing[i] === 'talk') talking++
      assert.ok(Math.hypot(crowd.x[i] - x[i], crowd.z[i] - z[i]) < 0.6, 'someone left the circle')
      assert.ok(!['type', 'sit', 'walk'].includes(crowd.doing[i]), crowd.doing[i])
    }
  }
  assert.ok(talking > 30 * 40, `${talking / 30} seconds of talk in a minute`)
})

test('nobody is sent to stand in a building', () => {
  const crowd = new Crowd(40)
  crowd.solid = [{ x: 5, z: 5, wall: 1.55 }, { x: 7, z: 5, wall: 1.55 }]
  crowd.roam = Float32Array.from({ length: 40 * ROAM }, (_, at) => [0, 0, 0, 20][at % ROAM])
  crowd.place(new Float32Array(40).fill(5.5), new Float32Array(40).fill(5))
  for (let i = 0; i < 40; i++) for (const bx of [5, 7]) assert.ok(Math.hypot(crowd.x[i] - bx, crowd.z[i] - 5) >= 1.55)
})

test('a project without a picture has a scene of its subject, always the same and never another’s', () => {
  const [w, h] = [SCENE.w, SCENE.h]
  for (const topic of ['', ...DOMAINS]) {
    const one = scene('Plant That Texts You', topic)
    assert.equal(one.length, w * h)
    assert.ok(one.every((ink) => ink < SCENE_INKS.length))
    assert.ok(new Set(one).size >= 4, `${topic} is nearly blank`)
    assert.deepEqual(scene('Plant That Texts You', topic), one)
    assert.notDeepEqual(scene('Splitter', topic), one)
  }
})

test('nobody walks through a wall, and everyone gets past it', () => {
  const crowd = new Crowd(3)
  crowd.mine = 2
  crowd.place([0, 0, 0], [0, 0.4, 20])
  crowd.solid = [{ x: 5, z: 0 }]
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
  const patch = { x: 0, z: 0, radius: 8, height: 8, ink: 1 }
  ground.raise([patch], 0)
  assert.ok(ground.heightAt(0.5, 0.5, 0) < 7.5)
  assert.equal(ground.heightAt(0.5, 0.5, 5), 8)
  assert.ok(Math.abs(ground.heightAt(30, 30, 5)) < 7.3)
  const [half, x, z] = [5.4, 3.5, 2.5]
  ground.raise([], 5)
  const before = ground.heightAt(x, z, half)
  ground.raise([patch], half)
  assert.ok(Math.abs(ground.heightAt(x, z, half) - before) < 0.01)
})

test('a word is spelled straight across the screen, a person to a square, with everyone else round it', () => {
  const { x, z, spelling, groups, reach } = spell('PROTO', Array.from({ length: 220 }, (_, i) => i), nowhere(220))
  const rows = new Set([...spelling].map((i) => Math.round(down(x[i], z[i]))))
  assert.equal(rows.size, 7)
  assert.ok([...spelling].every((i) => Math.hypot(x[i], z[i]) < groups[0].patch.radius))
  assert.ok(Array.from({ length: 220 }, (_, i) => i).every((i) => spelling.has(i) || Math.hypot(x[i], z[i]) > groups[0].patch.radius))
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

test('what lights the floor is found once each: a place’s rim and its open spot', () => {
  const ground = new Ground()
  ground.raise([{ x: 0, z: 0, radius: 6, height: 4, ink: 3 }], 0, undefined, [{ x: 2.5, z: 1.5 }])
  const { rims, spots } = lit(ground.cells)
  assert.deepEqual(spots.map(({ x, z }) => [x, z]), [[2.5, 1.5]])
  assert.ok(rims.length > 20 && rims.length < 60 && rims.every(({ ink }) => ink === 3), `${rims.length} blocks of rim`)
})
