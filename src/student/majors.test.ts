// npm test: BU's majors and finding one by typing (shared/majors.ts).

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findMajors, majorGroups, MAJORS } from '../../shared/majors.ts'

test('every major is there once, however the list is cut', () => {
  assert.equal(new Set(MAJORS).size, MAJORS.length)
  for (const year of ['First year', 'Grad student']) {
    const all = majorGroups(year).flatMap((group) => group.majors)
    assert.equal(all.length, MAJORS.length)
    assert.deepEqual(new Set(all), new Set(MAJORS))
  }
  assert.equal(majorGroups('Grad student')[0].label, 'Graduate')
  assert.deepEqual(MAJORS.slice(-2), ['Undecided', 'Other'])
})

test('a major is found by the start of its words, its initials or what people call it', () => {
  assert.equal(findMajors('computer science')[0], 'Computer Science')
  assert.equal(findMajors('comp sci')[0], 'Computer Science')
  assert.equal(findMajors('CS')[0], 'Computer Science')
  assert.equal(findMajors('econ')[0], 'Economics')
  assert.equal(findMajors('ir')[0], 'International Relations')
  assert.equal(findMajors('bme')[0], 'Biomedical Engineering')
  assert.ok(findMajors('marketing').includes('Business Administration'))
  assert.equal(findMajors('econ and math')[0], 'Economics & Mathematics')
  assert.deepEqual(findMajors('zzz'), [])
  assert.equal(findMajors('  ').length, MAJORS.length)
})
