// npm test: the sidebar lists the same places on every page (student/sidebar.ts).

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { placesAt, placesFrom } from './sidebar.ts'

const make = { id: 1, name: 'MakeMIT' }
const bit = { id: 2, name: 'Bitcamp' }
const penn = { id: 3, name: 'PennApps' }
const home = [
  { hackathon: make, entry: {}, prep: null },
  { hackathon: bit, entry: {}, prep: null },
  { hackathon: penn, entry: null, prep: null },
]

test('home and profile list just what the hackathon’s own pages do', () => {
  assert.deepEqual(placesFrom(home, 'bitcamp'), placesAt({ hackathon: bit, prep: null, mine: [make, bit] }))
  // Looking around one without a card there yet.
  assert.deepEqual(placesFrom(home, 'pennapps'), placesAt({ hackathon: penn, prep: null, mine: [make, bit] }))
})

test('before you’ve been on one it’s your next, and without a card there’s none', () => {
  assert.equal(placesFrom(home, null).open?.name, 'MakeMIT')
  assert.equal(placesFrom(home, 'gone')?.open?.name, 'MakeMIT')
  assert.deepEqual(placesFrom([home[2]], null), { open: null, others: [] })
})
