// npm test: matching, filters and the steps to being ready (shared/match.ts).

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { studentProfileInput } from '../../shared/home.ts'
import { applyFilters, filterToDrop, LIMITS, matchOf, nextStep, NO_FILTERS, prepNightFor, sortPeople, sponsorOf, type Listed, type Seeker } from '../../shared/match.ts'

const seeker = (over: Partial<Seeker> = {}): Seeker => ({ goal: 'win', brings: ['Backend', 'Health'], needs: ['Design/UI', 'Hardware'], ...over })

test('someone with your goal beats someone into what you are but without your goal', () => {
  const me = seeker()
  const sameGoal = matchOf(me, seeker({ brings: [], needs: [] }))
  const sameInterest = matchOf(me, seeker({ goal: 'learn', brings: ['Health'], needs: [] }))
  assert.ok(sameGoal.score > sameInterest.score)
  assert.ok(sameGoal.sameGoal && !sameInterest.sameGoal)
})

test('a match says why: what they bring you, what you bring them, what you’re both into', () => {
  const match = matchOf(seeker(), seeker({ brings: ['Design/UI', 'Backend', 'Health'], needs: ['Backend'] }))
  assert.deepEqual([match.theyBring, match.youBring, match.shared], [['Design/UI'], ['Backend'], ['Health']])
  assert.equal(matchOf(seeker(), seeker({ brings: ['Design/UI', 'Hardware', 'Health'], needs: ['Backend'] })).score, 100)
})

const listed = (name: string, over: Partial<Listed> = {}): Listed => ({ name, year: 'First year', major: 'Physics', bio: '', building: '', skills: [], goal: 'learn', brings: ['Design/UI'], needs: [], teammates: [], room: 2, ...over })
const people = [
  listed('Ana'),
  listed('Ben', { goal: 'win', brings: ['Game Dev'], year: 'Third year', major: 'Economics' }),
  listed('Cy', { goal: 'win', brings: ['Hardware', 'Design/UI'], room: 0, year: 'Second year', major: '' }),
]
const names = (list: readonly Listed[]) => list.map((person) => person.name)

test('filters narrow together, and picks inside one widen it', () => {
  assert.deepEqual(names(applyFilters(people, NO_FILTERS)), ['Ana', 'Ben', 'Cy'])
  assert.deepEqual(names(applyFilters(people, { ...NO_FILTERS, brings: ['Game Dev', 'Hardware'] })), ['Ben', 'Cy'])
  assert.deepEqual(names(applyFilters(people, { ...NO_FILTERS, goal: ['win'], room: true })), ['Ben'])
  assert.deepEqual(names(applyFilters(people, { ...NO_FILTERS, q: 'econ game' })), ['Ben'])
  assert.deepEqual(names(applyFilters([listed('Ana', { needs: ['Hardware'] }), listed('Ben', { teammates: ['Dee Park'] })], { ...NO_FILTERS, needs: ['Hardware'] })), ['Ana'])
  // Someone is found by who's already on their team, too.
  assert.deepEqual(names(applyFilters([listed('Ana'), listed('Ben', { teammates: ['Dee Park'] })], { ...NO_FILTERS, q: 'dee' })), ['Ben'])
  // A year is found by either name for it.
  assert.deepEqual(names(applyFilters(people, { ...NO_FILTERS, q: 'sophomore' })), ['Cy'])
  assert.deepEqual(names(applyFilters(people, { ...NO_FILTERS, q: 'second year' })), ['Cy'])
})

test('with nobody left, it names the filter that brings the most people back', () => {
  const filters = { ...NO_FILTERS, goal: ['compete'], brings: ['Design/UI'] }
  assert.equal(applyFilters(people, filters).length, 0)
  assert.deepEqual(filterToDrop(people, filters), { key: 'goal', count: 2 })
  assert.equal(filterToDrop(people, { ...NO_FILTERS, goal: ['compete'], major: ['History'] }), null)
})

test('people with room come first, then the order asked for', () => {
  const matched = people.map((person) => ({ ...person, match: null }))
  assert.deepEqual(names(sortPeople(matched, 'year')), ['Ana', 'Ben', 'Cy'])
  assert.deepEqual(names(sortPeople(matched, 'major')), ['Ben', 'Ana', 'Cy'])
})

test('the prep night is the one that names the hackathon, else the last night in the week before', () => {
  const night = (kind: string, title: string, date: string) => ({ kind, title, date })
  const events = [
    night('Build night', 'Build night', '2027-02-11'),
    night('Build night', 'Build night', '2027-02-18'),
    night('Workshop', 'Soldering', '2027-02-19'),
    night('Build night', 'Build night', '2027-02-25'),
  ]
  const make = { name: 'MakeMIT', starts: '2027-02-20' }
  assert.equal(prepNightFor(make, events)?.date, '2027-02-18')
  assert.equal(prepNightFor(make, [...events, night('Prep night', 'MakeMIT prep night', '2027-02-09')])?.date, '2027-02-09')
  assert.equal(prepNightFor({ name: 'Bitcamp', starts: '2027-04-09' }, events), null)
})

test('search reads the skills people typed', () => {
  const people = [listed('Ana', { skills: ['Soldering'] }), listed('Ben')]
  assert.deepEqual(names(applyFilters(people, { ...NO_FILTERS, q: 'solder' })), ['Ana'])
})

test('a profile drops skills left empty or said twice, and takes three at most', () => {
  const profile = { name: 'Ana', year: 'First year', major: 'Physics', pronouns: '', bio: '', icebreaker: '', answer: '', brings: ['Design/UI'], discord: '', linkedin: '', github: '', showPhoto: true }
  assert.deepEqual(studentProfileInput.parse({ ...profile, skills: ['', ' CAD ', 'CAD'] }).skills, ['CAD'])
  assert.equal(studentProfileInput.safeParse({ ...profile, skills: ['a', 'b', 'c', 'd'] }).success, false)
  assert.equal(studentProfileInput.safeParse({ ...profile, skills: [], icebreaker: 'else' }).success, false)
})

test('a bio keeps its line breaks, one blank line at most, and its limit', () => {
  const profile = { name: 'Ana', year: 'First year', major: 'Physics', pronouns: '', icebreaker: '', answer: '', skills: [], brings: ['Design/UI'], discord: '', linkedin: '', github: '', showPhoto: true }
  assert.equal(studentProfileInput.parse({ ...profile, bio: ' One \r\n\r\n\r\n\r\nTwo\nThree\n' }).bio, 'One\n\nTwo\nThree')
  assert.equal(studentProfileInput.safeParse({ ...profile, bio: 'a'.repeat(LIMITS.bio) }).success, true)
  assert.equal(studentProfileInput.safeParse({ ...profile, bio: 'a'.repeat(LIMITS.bio + 1) }).success, false)
})

test('a sponsor line splits at its first colon', () => {
  assert.deepEqual(sponsorOf('Acme: Best hack: $500'), { name: 'Acme', offer: 'Best hack: $500' })
  assert.deepEqual(sponsorOf('Acme'), { name: 'Acme', offer: '' })
})

test('the next step moves along as things get done', () => {
  const start = { hasCard: false, applied: false, teamSize: 0, confirmed: 0, prepOpen: true }
  assert.equal(nextStep(start), 'card')
  assert.equal(nextStep({ ...start, hasCard: true, applied: true }), 'team')
  assert.equal(nextStep({ ...start, hasCard: true, applied: true, teamSize: 3, prepOpen: false, confirmed: 2 }), 'plan')
  assert.equal(nextStep({ ...start, hasCard: true, applied: true, teamSize: 3, prepOpen: false, confirmed: 3 }), null)
})
