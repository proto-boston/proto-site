// npm test: who comes to a place, how they sort themselves, and what it suggests.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Verse, VersePost } from '../../shared/protoverse.ts'
import { castOf, forYou, talkOf, groupsBy, matches, questionsOn, roomOf, stepOn, teammateFor, newest } from './cast.ts'

const NAMES = { building: 'Building', open: 'Open', looking: 'Looking', gave: 'Gave', team: (name: string) => `${name}’s` }
const person = (id: number, interests: string[], going: Verse['people'][number]['going'] = []) => ({ id, name: `P${id}`, look: null, interests, going, skills: [] })
const post = (id: number, who: number, more: Partial<VersePost> = {}): VersePost => ({ id, person: who, kind: 'talk', text: `post ${id}`, topics: [], project: null, drawing: null, at: `2026-12-0${id}T10:00:00Z`, replies: [], solved: false, helper: null, ...more })
const at = (team: number | null, open: boolean) => [{ hackathon: 1, team, open }]
const verse = (): Verse => ({
  me: { id: 1, can: true, stopped: false, public: true, asked: [] },
  people: [person(1, ['AI', 'Frontend'], at(null, true)), person(2, ['AI'], at(7, true)), person(3, ['Hardware', 'Health'], at(7, true)), person(4, ['AI', 'Hardware'], at(null, true)), person(5, ['Climate']), person(6, ['AI'], at(8, false))],
  projects: [
    { id: 10, title: 'Plant', link: 'https://www.example.com/plant/', picture: '', person: 2, likes: 0, rising: 0, bright: false, liked: false },
    { id: 11, title: 'Plant', link: 'https://example.com/plant', picture: '/p.png', person: 3, likes: 4, rising: 1, bright: true, liked: true },
    { id: 12, title: 'Boat', link: '', picture: '', person: 5, likes: 0, rising: 0, bright: false, liked: false },
  ],
  posts: [post(4, 4, { kind: 'help', topics: ['AI'], replies: [{ id: 1, person: 5, text: 'Try it', at: '' }] }), post(3, 2, { kind: 'help', topics: ['AI'] }), post(2, 5, { kind: 'update', project: 12 }), post(1, 6, { kind: 'help', topics: ['AI'], solved: true })],
  departure: null,
  hackathons: [{ id: 1, name: 'MakeMIT', starts: '', ends: '' }],
  teams: [{ id: 7, hackathon: 1, name: 'Lobsters', people: [2, 3], room: 1 }, { id: 8, hackathon: 1, name: 'Full House', people: [6], room: 0 }],
})

test('one project on two cards is one place with both of them, and keeps the best of each card', () => {
  const cast = castOf(verse())
  assert.equal(cast.made.length, 2)
  assert.deepEqual(cast.made[0].people, [1, 2])
  assert.deepEqual([cast.made[0].picture, cast.made[0].likes, cast.made[0].bright, cast.made[0].liked, cast.made[0].ids], ['/p.png', 4, true, true, [10, 11]])
  const groups = groupsBy(cast, 'projects')
  assert.equal(groups.flatMap(({ people, round = [] }) => [...people, ...round]).length, 6)
})

test('people stand together over a project they share or one plenty like, and everyone else walks about', () => {
  const cast = castOf(verse())
  const groups = groupsBy(cast, 'projects')
  assert.deepEqual(groups.filter(({ loose }) => !loose).map(({ label, people }) => [label, people]), [['Plant', [1, 2]]])
  // Whoever made the boat alone is out on the floor with those who have made nothing.
  assert.equal(groups.find(({ loose }) => loose)?.people.length, 4)
})

test('what gains upvotes and comments this week is hot, what gained them long ago is not, and only a few are at once', () => {
  const many = verse()
  many.projects = Array.from({ length: 12 }, (_, i) => ({ id: 100 + i, title: `P${i}`, link: `https://example.com/${i}`, picture: '', person: 1 + (i % 6), likes: 40, rising: i < 9 ? 30 - i : 0, bright: true, liked: false }))
  many.posts = []
  const now = Date.parse('2026-12-10T00:00:00Z')
  assert.deepEqual(castOf(many, undefined, now).made.map(({ heat }) => heat), [3, 3, 2, 2, 2, 2, 0, 0, 0, 0, 0, 0])
  // Three comments are worth six upvotes, for a week.
  const talked = verse()
  const replies = [1, 2].map((id) => ({ id, person: 1, text: 'Nice', at: '2026-12-09T10:00:00Z' }))
  talked.posts = [post(9, 5, { kind: 'update', project: 12, replies })]
  const boat = (when: string) => castOf(talked, undefined, Date.parse(when)).made.find(({ title }) => title === 'Boat')!
  assert.equal(boat('2026-12-10T00:00:00Z').heat, 1)
  assert.equal(boat('2026-12-30T00:00:00Z').heat, 0)
})

test('a subject gathers whoever has a question open on it, and the rest of its people stay near', () => {
  const cast = castOf(verse())
  const ai = groupsBy(cast, 'interests').find(({ key }) => key === 'AI')!
  for (const person of ai.people) assert.ok([2, 4, 5].includes(cast.people[person].id) || cast.people[person].making.length > 0)
  assert.ok((ai.round ?? []).every((person) => !ai.people.includes(person)))
})

test('what’s said about a project is counted with its answers', () => {
  const cast = castOf(verse())
  const boat = cast.made.find(({ title }) => title === 'Boat')!
  assert.deepEqual([talkOf(cast, cast.made[0]), talkOf(cast, boat)], [0, 1])
})

test('the newest projects come last on somebody’s card first', () => {
  const cast = castOf(verse())
  assert.deepEqual(newest(cast, 5).map(({ title }) => title), ['Boat', 'Plant'])
  assert.equal(newest(cast, 1).length, 1)
})

test('everyone into a subject comes to its place, whoever else they stood with, and stands once', () => {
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
