// npm test: matching, filters and what a profile takes (shared/match.ts, shared/home.ts).

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { projectInput, studentDraftInput, studentProfileInput } from '../../shared/home.ts'
import { applyFilters, filterToDrop, LIMITS, matchOf, NO_FILTERS, PACES, prepNightFor, setupLeft, sortPeople, sponsorOf, type Listed, type Pace, type Seeker } from '../../shared/match.ts'

const seeker = (over: Partial<Seeker> = {}): Seeker => ({ pace: 'all-in', brings: ['Backend', 'Health'], ...over })

test('someone at your pace beats someone into what you are but at another', () => {
  const me = seeker()
  const samePace = matchOf(me, seeker({ brings: [] }))
  const sameInterest = matchOf(me, seeker({ pace: 'mild', brings: ['Health'] }))
  assert.ok(samePace.score > sameInterest.score)
  assert.ok(samePace.samePace && !sameInterest.samePace)
})

test('up for anything goes with every pace, a little below the same one', () => {
  const alone = (mine: Pace, theirs: Pace) => matchOf(seeker({ pace: mine, brings: [] }), seeker({ pace: theirs, brings: [] })).score
  assert.deepEqual(PACES.map((pace) => alone('any', pace)), [45, 36, 36, 36])
  assert.deepEqual(PACES.map((pace) => alone('all-in', pace)), [36, 0, 17, 45])
  assert.equal(alone('mild', 'medium'), alone('medium', 'mild'))
})

test('a match says why: what they can do that you can’t, and what you’re both into', () => {
  const match = matchOf(seeker(), seeker({ brings: ['Design/UI', 'Backend', 'Health'] }))
  assert.deepEqual([match.theyBring, match.shared], [['Design/UI'], ['Health']])
  assert.equal(matchOf(seeker(), seeker({ brings: ['Design/UI', 'Hardware', 'Health'] })).score, 100)
  // A subject of theirs you don't share isn't a job they can do for you.
  assert.deepEqual(matchOf(seeker(), seeker({ brings: ['Backend', 'Climate'] })).theyBring, [])
})

const listed = (name: string, over: Partial<Listed> = {}): Listed => ({ name, year: 'First year', major: 'Physics', bio: '', hopes: '', wants: '', skills: [], pace: 'mild', brings: ['Design/UI'], teammates: [], room: 2, ...over })
const people = [
  listed('Ana'),
  listed('Ben', { pace: 'all-in', brings: ['Game Dev'], year: 'Third year', major: 'Economics' }),
  listed('Cy', { pace: 'all-in', brings: ['Hardware', 'Design/UI'], room: 0, year: 'Second year', major: '' }),
]
const names = (list: readonly Listed[]) => list.map((person) => person.name)

test('filters narrow together, and picks inside one widen it', () => {
  assert.deepEqual(names(applyFilters(people, NO_FILTERS)), ['Ana', 'Ben', 'Cy'])
  assert.deepEqual(names(applyFilters(people, { ...NO_FILTERS, brings: ['Game Dev', 'Hardware'] })), ['Ben', 'Cy'])
  assert.deepEqual(names(applyFilters(people, { ...NO_FILTERS, pace: ['all-in'], room: ['1', '2'] })), ['Ben'])
  assert.deepEqual(names(applyFilters(people, { ...NO_FILTERS, room: ['1', '3'] })), [])
  assert.deepEqual(names(applyFilters(people, { ...NO_FILTERS, q: 'econ game' })), ['Ben'])
  // Someone is found by who's already on their team, too.
  assert.deepEqual(names(applyFilters([listed('Ana'), listed('Ben', { teammates: [{ name: 'Dee Park' }] })], { ...NO_FILTERS, q: 'dee' })), ['Ben'])
  // A year is found by either name for it.
  assert.deepEqual(names(applyFilters(people, { ...NO_FILTERS, q: 'sophomore' })), ['Cy'])
  assert.deepEqual(names(applyFilters(people, { ...NO_FILTERS, q: 'second year' })), ['Cy'])
})

test('with nobody left, it names the filter that brings the most people back', () => {
  const filters = { ...NO_FILTERS, pace: ['medium'], brings: ['Design/UI'] }
  assert.equal(applyFilters(people, filters).length, 0)
  assert.deepEqual(filterToDrop(people, filters), { key: 'pace', count: 2 })
  assert.equal(filterToDrop(people, { ...NO_FILTERS, pace: ['medium'], major: ['History'] }), null)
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

const empty = { name: '', year: '', major: '', pronouns: '', bio: '', icebreaker: '', answer: '', skills: [], brings: [], hopes: '', discord: '', instagram: '', x: '', linkedin: '', github: '' }
const profile = { ...empty, name: 'Ana', year: 'First year', major: 'Physics', bio: 'Hi.', skills: ['CAD'], brings: ['Design/UI'] }

test('a draft can leave anything out; publishing says everything that’s missing at once', () => {
  assert.equal(studentDraftInput.safeParse(empty).success, true)
  const { error } = studentProfileInput.safeParse(empty)
  assert.deepEqual(error?.issues.map(({ path }) => path[0]).toSorted(), ['bio', 'brings', 'major', 'name', 'skills', 'year'])
  assert.equal(studentProfileInput.safeParse(profile).success, true)
  // Too long is too long, draft or not.
  assert.equal(studentDraftInput.safeParse({ ...empty, bio: 'a'.repeat(LIMITS.bio + 1) }).success, false)
})

test('a profile drops skills left empty or said twice, and takes three at most', () => {
  assert.deepEqual(studentProfileInput.parse({ ...profile, skills: ['', ' CAD ', 'CAD'] }).skills, ['CAD'])
  assert.equal(studentProfileInput.safeParse({ ...profile, skills: ['', ' '] }).success, false)
  assert.equal(studentProfileInput.safeParse({ ...profile, skills: ['a', 'b', 'c', 'd'] }).success, false)
  assert.equal(studentProfileInput.safeParse({ ...profile, icebreaker: 'else' }).success, false)
})

test('a bio keeps its line breaks, one blank line at most, and its limit', () => {
  assert.equal(studentProfileInput.parse({ ...profile, bio: ' One \r\n\r\n\r\n\r\nTwo\nThree\n' }).bio, 'One\n\nTwo\nThree')
  assert.equal(studentProfileInput.safeParse({ ...profile, bio: 'a'.repeat(LIMITS.bio) }).success, true)
  assert.equal(studentProfileInput.safeParse({ ...profile, bio: 'a'.repeat(LIMITS.bio + 1) }).success, false)
})

test('a username is kept bare however it’s typed, and a project’s link is only ever a web address', () => {
  const handles = (x: string, instagram: string) => {
    const { data } = studentDraftInput.safeParse({ ...empty, x, instagram })
    return data && [data.x, data.instagram]
  }
  assert.deepEqual(handles('@ana_b', 'https://www.instagram.com/ana.b/?hl=en'), ['ana_b', 'ana.b'])
  assert.deepEqual(handles('twitter.com/ana_b', 'ana.b'), ['ana_b', 'ana.b'])
  assert.equal(handles('https://evil.example/ana', ''), undefined)
  const link = (value: string) => projectInput.safeParse({ title: 'Lamp', link: value }).data?.link
  assert.deepEqual([link('lamp.example.com/a'), link('')], ['https://lamp.example.com/a', ''])
  assert.deepEqual([link('javascript:alert(1)'), link('ftp://a.example'), link('lamp')], [undefined, undefined, undefined])
})

test('a sponsor line splits at its first colon', () => {
  assert.deepEqual(sponsorOf('Acme: Best hack: $500'), { name: 'Acme', offer: 'Best hack: $500' })
  assert.deepEqual(sponsorOf('Acme'), { name: 'Acme', offer: '' })
})

test('setting up is done once the profile is up, the plans are in and the Discord is answered', () => {
  assert.deepEqual(setupLeft({ stage: 'draft', planned: false, social: '' }), ['profile', 'hackathons', 'social'])
  assert.deepEqual(setupLeft({ stage: 'published', planned: true, social: '' }), ['social'])
  assert.deepEqual(setupLeft({ stage: 'published', planned: true, social: 'skipped' }), [])
})
