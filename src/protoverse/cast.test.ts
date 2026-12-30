// npm test: who comes to an island, how they sort themselves, and what it suggests.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Verse, VersePost } from '../../shared/protoverse.ts'
import { castOf, forYou, grownBy, groupsBy, matches, questionsOn, roomOf, stepOn, teammateFor } from './cast.ts'

const NAMES = { building: 'Building', open: 'Open', looking: 'Looking', gave: 'Gave', team: (name: string) => `${name}’s` }
const person = (id: number, interests: string[], going: Verse['people'][number]['going'] = []) => ({ id, name: `P${id}`, look: null, interests, going, skills: [] })
const post = (id: number, who: number, more: Partial<VersePost> = {}): VersePost => ({ id, person: who, kind: 'talk', text: `post ${id}`, topics: [], project: null, drawing: null, at: `2026-12-0${id}T10:00:00Z`, replies: [], solved: false, helper: null, ...more })
const at = (team: number | null, open: boolean) => [{ hackathon: 1, team, open }]
const verse = (): Verse => ({
  me: { id: 1, can: true, stopped: false, public: true, asked: [] },
  people: [person(1, ['AI', 'Frontend'], at(null, true)), person(2, ['AI'], at(7, true)), person(3, ['Hardware', 'Health'], at(7, true)), person(4, ['AI', 'Hardware'], at(null, true)), person(5, ['Climate']), person(6, ['AI'], at(8, false))],
  projects: [
    { id: 10, title: 'Plant', link: 'https://www.example.com/plant/', picture: '', person: 2, bright: false, liked: false },
    { id: 11, title: 'Plant', link: 'https://example.com/plant', picture: '/p.png', person: 3, bright: true, liked: true },
    { id: 12, title: 'Boat', link: '', picture: '', person: 5, bright: false, liked: false },
  ],
  posts: [post(4, 4, { kind: 'help', topics: ['AI'], replies: [{ id: 1, person: 5, text: 'Try it', at: '' }] }), post(3, 2, { kind: 'help', topics: ['AI'] }), post(2, 5, { kind: 'update', project: 12 }), post(1, 6, { kind: 'help', topics: ['AI'], solved: true })],
  hackathons: [{ id: 1, name: 'MakeMIT', starts: '', ends: '' }],
  teams: [{ id: 7, hackathon: 1, name: 'Lobsters', people: [2, 3], room: 1 }, { id: 8, hackathon: 1, name: 'Full House', people: [6], room: 0 }],
})

test('one project on two cards is one island with both of them, and keeps the best of each card', () => {
  const cast = castOf(verse())
  assert.equal(cast.made.length, 2)
  assert.deepEqual(cast.made[0].people, [1, 2])
  assert.deepEqual([cast.made[0].picture, cast.made[0].bright, cast.made[0].liked, cast.made[0].ids], ['/p.png', true, true, [10, 11]])
  const groups = groupsBy(cast, 'projects', 'No Project')
  assert.equal(groups.find(({ key }) => key === 'open')?.label, 'No Project')
  assert.equal(groups.flatMap(({ people }) => people).length, 6)
})

test('a tower grows with posts about its project and when plenty like it, and nobody without a project has one', () => {
  const cast = castOf(verse())
  // The plant is liked by plenty; the boat has a post about it.
  assert.deepEqual([grownBy(cast, [0]), grownBy(cast, [1]), grownBy(cast, [])], [3, 2, 0])
  const groups = groupsBy(cast, 'projects', 'No Project')
  assert.equal(groups.find(({ label }) => label === 'Boat')?.grown, 2)
  assert.equal(groups.find(({ key }) => key === 'open')?.grown, 0)
  assert.ok(groupsBy(cast, 'interests', 'Other').some(({ grown }) => grown! > 0))
})

test('everyone into a subject comes to its island, whoever else they stood with, and stands once', () => {
  const cast = castOf(verse())
  const room = roomOf(cast, { by: 'interests', key: 'AI' }, NAMES)
  const all = room.flatMap(({ people }) => people)
  assert.equal(all.length, 6)
  assert.equal(new Set(all).size, 6)
  // The question nobody has answered comes first, and whoever answered one stands by who asked.
  const questions = room.filter(({ role }) => role === 'question')
  assert.deepEqual(questions.map(({ about }) => about), [3, 4])
  assert.deepEqual(questions[1].people, [3, 4])
  assert.ok(room.filter(({ role }) => role === 'rest').every(({ dim }) => dim))
})

test('a hackathon sorts into its teams, those with room first and a spot kept for each, then whoever is looking', () => {
  const room = roomOf(castOf(verse()), { by: 'hackathons', key: '1' }, NAMES)
  assert.deepEqual(room.filter(({ role }) => role === 'team').map(({ label, spots }) => [label, spots]), [['Lobsters', 1], ['Full House', 0]])
  assert.deepEqual(room.find(({ role }) => role === 'looking')?.people, [0, 3])
})

test('it suggests who adds the most, and never someone who can’t join', () => {
  const cast = castOf(verse())
  assert.equal(cast.people[teammateFor(cast, 1)!.person].id, 3)
  assert.deepEqual(teammateFor(cast, 1)!.brings, ['Hardware', 'Health'])
  // Once you've a team of your own, only someone without one can join it.
  const teamed = verse()
  teamed.people[0].going = at(9, true)
  teamed.teams.push({ id: 9, hackathon: 1, name: '', people: [1], room: 2 })
  assert.equal(castOf(teamed).people[teammateFor(castOf(teamed), 1)!.person].id, 4)
  teamed.teams[2].room = 0
  assert.equal(teammateFor(castOf(teamed), 1), null)
  assert.deepEqual(stepOn(castOf(teamed), { by: 'hackathons', key: '1' }), { kind: 'teamed', hackathon: 1 })
})

test('what’s next goes from answers to you, to people you could help, to your first post, and a visitor gets none', () => {
  const cast = castOf(verse())
  assert.deepEqual(forYou(cast).map(({ kind }) => kind), ['answer', 'answer', 'team', 'first'])
  assert.equal(stepOn(cast, { by: 'interests', key: 'AI' })?.kind, 'answer')
  assert.equal(stepOn(cast, { by: 'interests', key: 'Health' })?.kind, 'ask')
  const asked = verse()
  asked.posts.unshift(post(9, 1, { kind: 'help', topics: ['AI'], replies: [{ id: 2, person: 2, text: 'Yes', at: '' }] }))
  assert.equal(forYou(castOf(asked))[0].kind, 'answers')
  assert.equal(stepOn(castOf(asked), { by: 'interests', key: 'AI' })?.kind, 'answers')
  assert.deepEqual(forYou(castOf({ ...verse(), me: null })), [])
  assert.equal(stepOn(castOf({ ...verse(), me: null }), { by: 'interests', key: 'AI' }), null)
})

test('a search looks at names, interests, projects, hackathons and posts, and needs every word', () => {
  const cast = castOf(verse())
  assert.ok(matches(cast, 1, 'plant'))
  assert.ok(matches(cast, 0, 'makemit frontend'))
  assert.ok(!matches(cast, 0, 'makemit hardware'))
  assert.ok(!matches(cast, 0, ' '))
})

test('reading everything again keeps people in their places, and drops a post by someone who left', () => {
  const next = verse()
  next.people.reverse()
  const cast = castOf(next, [1, 2, 3, 4, 5, 6])
  assert.deepEqual(cast.people.map(({ id }) => id), [1, 2, 3, 4, 5, 6])
  next.people = next.people.filter(({ id }) => id !== 4)
  assert.deepEqual(questionsOn(castOf(next)).map(({ id }) => id), [3])
})
