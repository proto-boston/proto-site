// npm test: what the dashboard shows, and in what order (student/agenda.ts).

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Announcement } from '../../shared/announcements.ts'
import type { HomeEvent, HomeHackathon } from '../../shared/home.ts'
import { agenda, appliedTo, bannerOf, calendar, countdownTo, opensOn, routeTo, timeLeft, type Thing } from './agenda.ts'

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
const night = (title: string, date: number, kind = 'Workshop') => ({ title, date: day(date), kind }) as unknown as HomeEvent
const names = (things: readonly Thing[]) => things.map((thing) => (thing.kind === 'night' ? thing.event.title : thing.item.hackathon.name))

test('it counts down to yours, soonest first, or to the next you could still apply to', () => {
  const list = [hackathon('Shut', 3, { closed: true }), hackathon('Open', 9), hackathon('Mine', 20, { mine: true }), hackathon('Later', 40, { mine: true })]
  assert.deepEqual(countdownTo(list).map((item) => item.hackathon.name), ['Mine', 'Later'])
  assert.deepEqual(countdownTo(list.slice(0, 2)).map((item) => item.hackathon.name), ['Open'])
  assert.deepEqual(countdownTo(list.slice(0, 1)), [])
})

test('it opens on the next one applied to, and picks from the next three', () => {
  const mine = (name: string, starts: number, application = '') => hackathon(name, starts, { mine: true, application })
  const items = countdownTo([mine('No', 2, 'rejected'), mine('Unsent', 5), mine('A', 9, 'sent'), mine('B', 12, 'accepted'), mine('C', 15, 'sent'), mine('D', 20, 'sent')])
  assert.deepEqual(appliedTo(items).map((item) => item.hackathon.name), ['A', 'B', 'C'])
  assert.equal(opensOn(items)?.hackathon.name, 'A')
  // Nothing sent yet, or only a no: the next one you're going to, so there's somewhere to start.
  assert.equal(opensOn(countdownTo([mine('No', 2, 'rejected'), mine('Unsent', 5)]))?.hackathon.name, 'Unsent')
  assert.equal(opensOn([]), undefined)
})

test('the time left: days, then hours the day before, then today', () => {
  const at = (hours: number) => new Date(2027, 1, 18, hours).getTime()
  assert.deepEqual(timeLeft('2027-02-20', at(23)), { days: 1, hours: 1, minutes: 0, seconds: 0 })
  assert.deepEqual(timeLeft('2027-02-19', at(17) + 1500), { days: 0, hours: 6, minutes: 59, seconds: 59 })
  assert.equal(timeLeft('2027-02-18', at(9)), 'today')
  assert.equal(timeLeft('2027-02-17', at(9)), 'now')
})

test('the next three are the soonest major ones, going or not, and never the one at the top', () => {
  const list = [hackathon('Shut', 2, { closed: true }), hackathon('Open', 9), hackathon('Mine', 20, { mine: true }), hackathon('Later', 40, { mine: true })]
  const things = calendar(list, [night('Weekly', 1, 'Build night'), night('Talk', 3), night('Demo', 30, 'Demo night')])
  const { major, later } = agenda(things, list[2])
  assert.deepEqual(names(major), ['Shut', 'Talk', 'Open'])
  // A build night isn't a major one, but it's on the calendar all the same.
  assert.deepEqual(names(later), ['Weekly', 'Demo', 'Later'])
})

test('the way there: what’s done, then the first thing left', () => {
  const states = (item: HomeHackathon, prep = false) => routeTo(item, prep).map(({ state }) => state)
  assert.deepEqual(states(hackathon('x', 20)), ['here', 'ahead', 'ahead', 'ahead', 'ahead'])
  assert.deepEqual(states(hackathon('x', 20, { mine: true, prep: true })), ['here', 'ahead', 'ahead', 'ahead', 'ahead'])
  assert.deepEqual(states(hackathon('x', 20, { mine: true, application: 'sent', team: 2, prep: true })), ['done', 'here', 'done', 'ahead', 'ahead'])
  assert.deepEqual(states(hackathon('x', 20, { mine: true, application: 'accepted', team: 2, prep: true })), ['done', 'done', 'done', 'here', 'ahead'])
  assert.deepEqual(states(hackathon('x', 20, { mine: true, application: 'accepted', team: 2, prep: true }), true), ['done', 'done', 'done', 'done', 'here'])
  // Applications are over and the night isn't on the calendar, so neither is the thing to do, nor is an answer to come.
  assert.deepEqual(states(hackathon('x', 20, { mine: true, closed: true })), ['ahead', 'ahead', 'here', 'ahead', 'ahead'])
  assert.deepEqual(states(hackathon('x', 20, { mine: true, closed: true, team: 3 })), ['ahead', 'ahead', 'done', 'ahead', 'here'])
})

test('one that turned you down ends there, and the page moves on to the next', () => {
  const no = hackathon('No', 5, { mine: true, application: 'rejected', prep: true })
  assert.deepEqual(routeTo(no, false).map(({ state }) => state), ['done', 'no', 'ahead', 'ahead', 'ahead'])
  const list = [no, hackathon('Open', 9), hackathon('Mine', 20, { mine: true })]
  assert.deepEqual(countdownTo(list).map((item) => item.hackathon.name), ['Mine', 'No'])
  assert.deepEqual(countdownTo(list.slice(0, 2)).map((item) => item.hackathon.name), ['Open', 'No'])
  assert.deepEqual(names(agenda(calendar(list, []), list[2]).major), ['Open'])
})

test('the banner is only ever the newest announcement, until it’s read or over', () => {
  const news = (id: number, over = {}) => ({ id, read: false, ends: '', ...over }) as Announcement
  const banner = (...list: Announcement[]) => bannerOf(list, '2027-01-10')?.id ?? null
  assert.equal(banner(), null)
  assert.equal(banner(news(2), news(1)), 2)
  // An older one that was never read doesn't come back.
  assert.equal(banner(news(2, { read: true }), news(1)), null)
  assert.equal(banner(news(2, { ends: '2027-01-10' })), 2)
  assert.equal(banner(news(2, { ends: '2027-01-09' })), null)
})
