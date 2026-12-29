// npm test: the directory's filters in the page's address (student/filters.ts).

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NO_FILTERS } from '../../shared/match.ts'
import { clearFilters, readFilters, readSort, writeFilters } from './filters.ts'

test('filters come back from the address as they went in, and leave the open card alone', () => {
  const filters = { ...NO_FILTERS, q: 'robot arm', pace: ['all-in'], brings: ['Design/UI', 'Health'], major: ['Economics'], room: ['2', '3'] }
  const params = writeFilters(new URLSearchParams('who=7'), filters)
  assert.deepEqual(readFilters(params), filters)
  assert.equal(clearFilters(params).toString(), 'who=7')
})

test('a choice that doesn’t exist is ignored rather than hiding everyone', () => {
  assert.deepEqual(readFilters(new URLSearchParams('pace=party&brings=Design%2FUI&brings=Juggling&year=&room=lots&major=Wizardry')), { ...NO_FILTERS, brings: ['Design/UI'] })
})

test('best fit is the order only when there’s a card to fit', () => {
  assert.equal(readSort(new URLSearchParams(), true), 'match')
  assert.equal(readSort(new URLSearchParams('sort=match'), false), 'name')
  assert.equal(readSort(new URLSearchParams('sort=year'), false), 'year')
})
