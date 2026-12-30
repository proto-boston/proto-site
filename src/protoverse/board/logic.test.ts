// npm test: what the board says about when, where from, and who to ask.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as shared from '../../../shared/protoverse.ts'
import type { Verse, VersePost } from '../../../shared/protoverse.ts'
import { castOf, teammateFor } from '../cast.ts'
import type { View } from '../view.ts'
import { askedKey, canAsk, daysOf, fitsFor, follow, helpersOf, keyOf, lastAnswer, newestUpdate, peopleAt, POST_MAX, postsAbout, recentAt, REPLY_MAX, stepAt, stepsFor, teamsAt, whenOf } from './logic.ts'

const person = (id: number, interests: string[], going: Verse['people'][number]['going'] = []) => ({ id, name: `P${id}`, look: null, interests, going, skills: [] })
const post = (id: number, who: number, more: Partial<VersePost> = {}): VersePost => ({ id, person: who, kind: 'talk', text: `post ${id}`, topics: [], project: null, drawing: null, at: '2026-12-01T10:00:00Z', replies: [], solved: false, helper: null, ...more })
const at = (team: number | null, open: boolean) => [{ hackathon: 1, team, open }]
const reply = (id: number, who: number) => ({ id, person: who, text: '', at: '' })
const verse = (): Verse => ({
  me: { id: 1, can: true, stopped: false, public: true, asked: [] },
  people: [person(1, ['AI', 'Frontend'], at(null, true)), person(2, ['AI'], at(7, true)), person(3, ['Hardware', 'Health'], at(7, true)), person(4, ['AI', 'Hardware'], at(null, true)), person(5, []), person(6, ['AI'], at(8, false))],
  projects: [{ id: 10, title: 'Plant', link: 'https://example.com/plant', picture: '', person: 2, likes: 0, rising: 0, bright: false, liked: false }],
  posts: [post(6, 5, { project: 10 }), post(5, 2, { kind: 'update', project: 10 }), post(4, 2, { kind: 'help', topics: ['AI'] }), post(3, 4, { kind: 'help', topics: ['AI'], solved: true })],
  departure: null,
  hackathons: [{ id: 1, name: 'MakeMIT', starts: '', ends: '' }],
  teams: [{ id: 8, hackathon: 1, name: 'Full House', people: [6], room: 0 }, { id: 7, hackathon: 1, name: 'Lobsters', people: [2, 3], room: 1 }],
})

test('the limits are the server’s', () => assert.deepEqual([POST_MAX, REPLY_MAX], [shared.POST_MAX, shared.REPLY_MAX]))

test('when is said the way someone would', () => {
  const now = Date.parse('2026-12-30T12:00:00Z')
  const said = (iso: string) => whenOf(iso, now)
  assert.equal(said('2026-12-30T11:59:50Z'), 'just now')
  assert.equal(said('2026-12-30T12:05:00Z'), 'just now')
  assert.equal(said('2026-12-30T11:18:00Z'), '42 minutes ago')
  assert.equal(said('2026-12-30T09:00:00Z'), '3 hours ago')
  assert.equal(said('2026-12-29T09:00:00Z'), 'yesterday')
  assert.equal(said('2026-12-21T12:00:00Z'), '9 days ago')
  assert.equal(said('2026-12-10T12:00:00Z'), 'December 10')
  assert.equal(said('2025-12-10T12:00:00Z'), 'December 10, 2025')
  assert.equal(said(''), '')
})

test('a hackathon’s days are said in words', () => {
  assert.equal(daysOf('2027-04-09', '2027-04-11'), 'April 9 to 11')
  assert.equal(daysOf('2027-02-28', '2027-03-01'), 'February 28 to March 1')
  assert.equal(daysOf('2027-02-28', '2027-02-28'), 'February 28')
  assert.equal(daysOf('', ''), '')
})

test('answers to an older question still wait for you after you ask another, and your own replies aren’t answers', () => {
  const asked = verse()
  asked.posts = [post(12, 1, { kind: 'help', topics: ['AI'] }), post(11, 1, { kind: 'help', topics: ['AI'], replies: [reply(1, 1)] }), post(10, 1, { kind: 'help', topics: ['Health'], replies: [reply(2, 2)] })]
  const steps = stepsFor(castOf(asked), new Set())
  assert.deepEqual(steps.flatMap((step) => (step.kind === 'answers' ? [step.post.id] : [])), [10])
  assert.equal(stepAt(castOf(asked), 'interests', 'Health', new Set())?.kind, 'answers')
})

test('Back goes to what was open before, never round in circles or to the composer', () => {
  const views: View[] = [{ on: 'forum' }, { on: 'post', id: 3 }, { on: 'person', id: 9 }]
  const walked = views.reduce<View[]>(follow, [])
  assert.deepEqual(walked.map(keyOf), ['forum', 'post:3', 'person:9'])
  assert.deepEqual(follow(walked, { on: 'post', id: 3 }).map(keyOf), ['forum', 'post:3'])
  assert.deepEqual(follow([{ on: 'forum' }, { on: 'write' }], { on: 'post', id: 4 }).map(keyOf), ['forum', 'post:4'])
  assert.deepEqual(follow(walked, { on: 'world' }), [])
})

test('people are ranked by what they’d add, starting with the one the world suggests', () => {
  const cast = castOf(verse())
  assert.deepEqual(fitsFor(cast, 1).map((fit) => cast.people[fit.person].id), [3, 4, 2])
  assert.equal(fitsFor(cast, 1)[0].person, teammateFor(cast, 1)!.person)
  assert.deepEqual(fitsFor(cast, 1)[1], { person: 3, brings: ['Hardware'], shares: ['AI'] })
  assert.equal(canAsk(cast, 5, 1), false)
  assert.equal(canAsk(cast, 0, 1), false)
  assert.deepEqual(fitsFor(castOf({ ...verse(), me: null }), 1), [])
})

test('someone you’ve asked isn’t suggested again, and the next best is', () => {
  const cast = castOf(verse())
  const asked = new Set([askedKey(1, 3)])
  const step = stepAt(cast, 'hackathons', '1', asked)
  assert.ok(step?.kind === 'team' && cast.people[step.person].id === 4)
  assert.ok(stepsFor(cast, new Set([2, 3, 4].map((id) => askedKey(1, id)))).every(({ kind }) => kind !== 'team'))
  assert.equal(stepAt(cast, 'hackathons', 'open', new Set()), null)
  assert.deepEqual(stepAt(cast, 'projects', 'open', new Set()), { kind: 'ask', topic: null })
})

test('teams with room come before full ones, and yours before either', () => {
  assert.deepEqual(teamsAt(castOf(verse()), 1).map(({ id }) => id), [7, 8])
  const mine = verse()
  mine.people[0].going = at(8, false)
  assert.deepEqual(teamsAt(castOf(mine), 1).map(({ id }) => id), [8, 7])
})

test('a place has its own people and posts, and the ones who fit nowhere have theirs', () => {
  const cast = castOf(verse())
  assert.deepEqual(peopleAt(cast, 'interests', 'AI'), [0, 1, 3, 5])
  assert.deepEqual(peopleAt(cast, 'interests', 'open'), [4])
  assert.deepEqual(peopleAt(cast, 'hackathons', 'open'), [4])
  // Its open question is listed by itself, so only the solved one and what its people said are here.
  assert.deepEqual(recentAt(cast, 'interests', 'AI').map(({ id }) => id), [5, 3])
  assert.deepEqual(recentAt(cast, 'hackathons', '1').map(({ id }) => id), [5, 4, 3])
})

test('feedback answers the makers’ newest update, not somebody else’s post about it', () => {
  const cast = castOf(verse())
  assert.deepEqual(postsAbout(cast, cast.made[0]).map(({ id }) => id), [6, 5])
  assert.equal(newestUpdate(cast, cast.made[0])?.id, 5)
  const quiet = verse()
  quiet.posts = [post(6, 5, { project: 10 })]
  assert.equal(newestUpdate(castOf(quiet), castOf(quiet).made[0]), null)
})

test('only other people can have helped', () => {
  const asked = post(1, 1, { replies: [reply(1, 2), reply(2, 1), reply(3, 2), reply(4, 3), reply(5, 1)] })
  assert.deepEqual(helpersOf(asked), [2, 3])
  assert.equal(lastAnswer(asked), 3)
  assert.equal(lastAnswer(post(1, 1, { replies: [reply(1, 1)] })), null)
})
