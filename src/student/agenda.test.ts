// npm test: what the dashboard shows, and in what order (student/agenda.ts).

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { HomeEvent, HomeHackathon } from '../../shared/home.ts'
import { agenda, countdownTo, routeTo, timeLeft, type Thing } from './agenda.ts'

const day = (days: number) => {
  const now = new Date()
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + days)).toISOString().slice(0, 10)
}
type Over = { closed?: boolean; mine?: boolean; application?: string; team?: number; prep?: boolean }
const hackathon = (name: string, starts: number, { closed, mine, application = '', team = 0, prep }: Over = {}) =>
  ({
    hackathon: { name, starts: day(starts), ends: day(starts + 1), applyBy: day(closed ? -1 : starts - 1) },
    entry: mine ? { application } : null,
    team: team ? { members: Array.from({ length: team }, () => ({})), sizeGoal: 4 } : null,
    prep: prep ? {} : null,
  }) as unknown as HomeHackathon
const night = (title: string, date: number, going = false) => ({ title, date: day(date), going }) as unknown as HomeEvent
const names = (things: readonly Thing[]) => things.map((thing) => (thing.kind === 'night' ? thing.event.title : thing.item.hackathon.name))
const going = (event: HomeEvent) => event.going

test('it counts down to yours, soonest first, or to the next you could still apply to', () => {
  const list = [hackathon('Shut', 3, { closed: true }), hackathon('Open', 9), hackathon('Mine', 20, { mine: true }), hackathon('Later', 40, { mine: true })]
  assert.deepEqual(countdownTo(list).map((item) => item.hackathon.name), ['Mine', 'Later'])
  assert.deepEqual(countdownTo(list.slice(0, 2)).map((item) => item.hackathon.name), ['Open'])
  assert.deepEqual(countdownTo(list.slice(0, 1)), [])
})

test('the time left, to the second', () => {
  assert.deepEqual(timeLeft(((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000), { days: 2, hours: 3, minutes: 4, seconds: 5 })
  assert.deepEqual(timeLeft(1), { days: 0, hours: 0, minutes: 0, seconds: 1 })
  assert.equal(timeLeft(0), null)
})

test('the next three are what you’re going to, filled up with the soonest you could, in date order', () => {
  const list = [hackathon('Shut', 2, { closed: true }), hackathon('Open', 9), hackathon('Mine', 20, { mine: true }), hackathon('Later', 40, { mine: true })]
  const { next, rest } = agenda(list, [night('Soon', 1), night('Going', 30, true), night('Far', 50)], going)
  // Mine is what the page opens on.
  assert.deepEqual(names(next), ['Soon', 'Going', 'Later'])
  assert.deepEqual(names(rest), ['Open', 'Far', 'Shut'])
})

test('nothing that’s yours is pushed out by something sooner', () => {
  const { next } = agenda([], [night('a', 1), night('b', 2, true), night('c', 3, true), night('d', 4, true), night('e', 5, true)], going)
  assert.deepEqual(names(next), ['b', 'c', 'd'])
})

test('the way there: what’s done, then the first thing left', () => {
  const states = (item: HomeHackathon, prep = false) => routeTo(item, prep).map(({ state }) => state)
  assert.deepEqual(states(hackathon('x', 20)), ['here', 'ahead', 'ahead', 'ahead', 'ahead', 'ahead'])
  assert.deepEqual(states(hackathon('x', 20, { mine: true, prep: true })), ['done', 'here', 'ahead', 'ahead', 'ahead', 'ahead'])
  assert.deepEqual(states(hackathon('x', 20, { mine: true, application: 'sent', team: 2, prep: true })), ['done', 'done', 'here', 'done', 'ahead', 'ahead'])
  assert.deepEqual(states(hackathon('x', 20, { mine: true, application: 'accepted', team: 2, prep: true })), ['done', 'done', 'done', 'done', 'here', 'ahead'])
  assert.deepEqual(states(hackathon('x', 20, { mine: true, application: 'accepted', team: 2, prep: true }), true), ['done', 'done', 'done', 'done', 'done', 'here'])
  // Applications are over and the night isn't on the calendar, so neither is the thing to do, nor is an answer to come.
  assert.deepEqual(states(hackathon('x', 20, { mine: true, closed: true })), ['done', 'ahead', 'ahead', 'here', 'ahead', 'ahead'])
  assert.deepEqual(states(hackathon('x', 20, { mine: true, closed: true, team: 3 })), ['done', 'ahead', 'ahead', 'done', 'ahead', 'here'])
})

test('one that turned you down ends there, and the page moves on to the next', () => {
  const no = hackathon('No', 5, { mine: true, application: 'rejected', prep: true })
  assert.deepEqual(routeTo(no, false).map(({ state }) => state), ['done', 'done', 'no', 'ahead', 'ahead', 'ahead'])
  const list = [no, hackathon('Open', 9), hackathon('Mine', 20, { mine: true })]
  assert.deepEqual(countdownTo(list).map((item) => item.hackathon.name), ['Mine', 'No'])
  assert.deepEqual(countdownTo(list.slice(0, 2)).map((item) => item.hackathon.name), ['Open', 'No'])
  assert.deepEqual(names(agenda(list, [], going).next), ['Open'])
  assert.deepEqual(agenda(list, [], going).rest, [])
})
