// npm test: the sidebar lists the same places on every page (student/sidebar.ts).

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { HomeHackathon } from '../../shared/home.ts'
import { teamSpots } from '../../shared/match.ts'
import { placesAt, placesFrom } from './sidebar.ts'

// Far off, so they're all still open to apply to.
const at = (id: number, name: string, entry: object | null, team: object | null = null) =>
  ({ hackathon: { id, name, applyBy: `2999-01-0${id}`, starts: `2999-02-0${id}`, ends: `2999-02-0${id}` }, entry, team, prep: null }) as unknown as HomeHackathon

const make = at(1, 'MakeMIT', { application: 'sent', looking: 2 }, { members: [{}, {}], sizeGoal: 4 })
const bit = at(2, 'Bitcamp', { application: '', looking: 2 })
const penn = at(3, 'PennApps', null)
const home = [make, bit, penn]
const mine = [
  { id: 1, name: 'MakeMIT', application: 'sent' as const, prep: null, team: { members: 2, goal: 4 } },
  { id: 2, name: 'Bitcamp', application: '' as const, prep: null, team: teamSpots(null, 2) },
]
const names = ({ list }: { list: { name: string }[] }) => list.map(({ name }) => name)

test('every page lists every hackathon you’re going to, whichever you’re on', () => {
  const everywhere = placesFrom(home, null).list
  assert.deepEqual(everywhere, [
    { id: 1, name: 'MakeMIT', prep: null, team: { members: 2, goal: 4 } },
    { id: 2, name: 'Bitcamp', prep: null, team: { members: 1, goal: 3 } },
  ])
  assert.deepEqual(placesFrom(home, 'bitcamp').list, everywhere)
  for (const { id, name } of mine) assert.deepEqual(placesAt({ hackathon: { id, name }, prep: null, mine }).list, everywhere)
})

test('one you’re only looking around comes after yours, and stays', () => {
  const there = placesAt({ hackathon: { id: 3, name: 'PennApps' }, prep: null, mine })
  assert.deepEqual(names(there), ['MakeMIT', 'Bitcamp', 'PennApps'])
  assert.deepEqual(placesFrom(home, 'pennapps'), there)
})

test('one that turned you down goes last, on every page', () => {
  const no = at(1, 'MakeMIT', { application: 'rejected', looking: 2 }, { members: [{}, {}], sizeGoal: 4 })
  assert.deepEqual(names(placesFrom([no, bit, penn], null)), ['Bitcamp', 'MakeMIT'])
  assert.deepEqual(names(placesAt({ hackathon: { id: 1, name: 'MakeMIT' }, prep: null, mine: [{ ...mine[0], application: 'rejected' }, mine[1]] })), ['Bitcamp', 'MakeMIT'])
})

test('without a card anywhere it’s the next you could go to, and you’re not on it yet', () => {
  const none = placesFrom([penn], null)
  assert.deepEqual([names(none), none.at], [['PennApps'], null])
  assert.equal(placesFrom(home, null).at?.name, 'MakeMIT')
  assert.equal(placesFrom(home, 'gone').at?.name, 'MakeMIT')
})
