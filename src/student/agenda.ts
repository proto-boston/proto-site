// What the dashboard shows and in what order: the hackathon it counts down to, the steps to being
// ready for it, the next three things on, and the rest.

import type { Announcement } from '../../shared/announcements.ts'
import type { HomeEvent, HomeHackathon } from '../../shared/home.ts'
import { standingOf } from '../lib/nextHackathons.ts'

/** Something on the calendar: a hackathon, or a night of Proto's. */
export type Thing = { date: string } & ({ kind: 'hackathon'; item: HomeHackathon } | { kind: 'night'; event: HomeEvent })

const byDate = (a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date)
/** Still worth pointing someone at: they can apply, or don't have to. */
const open = ({ hackathon }: HomeHackathon) => !['closed', 'now'].includes(standingOf(hackathon).to)

/** The hackathon turned them down, so it isn't one to get ready for. */
const over = ({ entry }: HomeHackathon) => entry?.application === 'rejected'

/**
 * The ones to count down to: every one you're going to, or without any the next you could. Soonest
 * first, then any that turned you down, so the page never opens on one of those by itself.
 */
export function countdownTo(hackathons: readonly HomeHackathon[]): HomeHackathon[] {
  const mine = hackathons.filter((item) => item.entry && !over(item))
  const next = hackathons.find((item) => !item.entry && open(item))
  return [...(mine.length ? mine : next ? [next] : []), ...hackathons.filter(over)]
}

/** How many the dashboard has to pick from. */
const PICKS = 3

/** The next few they've applied to, for the dashboard to pick from. Ones that turned them down come last, as above. */
export const appliedTo = (items: readonly HomeHackathon[]): HomeHackathon[] => items.filter(({ entry }) => entry?.application).slice(0, PICKS)

/** The one the dashboard opens on: the next they've applied to, or until they have, the first to count down to. */
export const opensOn = (items: readonly HomeHackathon[]): HomeHackathon | undefined => appliedTo(items).find((item) => !over(item)) ?? items[0]

/** How long until a day begins here, to the second, or that it's today or already on. */
export function timeLeft(starts: string, now: number): { days: number; hours: number; minutes: number; seconds: number } | 'today' | 'now' {
  const [year = 0, month = 1, day = 1] = starts.split('-').map(Number)
  const ms = new Date(year, month - 1, day).getTime() - now
  if (ms <= 0) return now < new Date(year, month - 1, day + 1).getTime() ? 'today' : 'now'
  // Rounded up, so it reads one second until the moment it's over.
  const all = Math.ceil(ms / 1000)
  return { days: Math.floor(all / 86_400), hours: Math.floor(all / 3600) % 24, minutes: Math.floor(all / 60) % 60, seconds: all % 60 }
}

/** The announcement to put over the page: only ever the newest, until it's read or its last day is over. */
export function bannerOf(news: readonly Announcement[], today: string): Announcement | null {
  const [newest] = news
  return newest && !newest.read && (!newest.ends || newest.ends >= today) ? newest : null
}

/** Everything coming up, in date order. */
export const calendar = (hackathons: readonly HomeHackathon[], events: readonly HomeEvent[]): Thing[] =>
  [
    ...hackathons.map((item): Thing => ({ kind: 'hackathon', date: item.hackathon.starts, item })),
    ...events.map((event): Thing => ({ kind: 'night', date: event.date, event })),
  ].toSorted(byDate)

/** Anything that isn't a weekly build night. */
const isMajor = (thing: Thing) => thing.kind === 'hackathon' || thing.event.kind !== 'Build night'

export const NEXT = 3
export const LATER = 5

/**
 * What's under the hackathon at the top of the page: the next three major events, whether or not
 * they're going, then everything after. The one at the top isn't said twice, nor one that turned them down.
 */
export function agenda(things: readonly Thing[], top: HomeHackathon | undefined): { major: Thing[]; later: Thing[] } {
  const rest = things.filter((thing) => thing.kind === 'night' || (thing.item !== top && !over(thing.item)))
  const major = rest.filter(isMajor).slice(0, NEXT)
  return { major, later: rest.filter((thing) => !major.includes(thing)) }
}

export const STOPS = ['apply', 'decision', 'team', 'prep', 'weekend'] as const
export type Stop = (typeof STOPS)[number]

/** The way to one hackathon: which stops are behind you, and the one you're at. Turned down, it ends there. */
export function routeTo(item: HomeHackathon, goingToPrep: boolean): { stop: Stop; state: 'done' | 'here' | 'ahead' | 'no' }[] {
  const { hackathon, entry, team, prep } = item
  const { to } = standingOf(hackathon)
  const { application = '' } = entry ?? {}
  // There's nothing to do at a night that isn't on the calendar, or for applications that are over.
  const skipped: Partial<Record<Stop, boolean>> = { apply: to === 'closed' || to === 'now', decision: !application, prep: prep === null }
  const steps: Record<Stop, boolean> = { apply: application !== '', decision: application === 'accepted', team: (team?.members.length ?? 0) > 1, prep: goingToPrep, weekend: false }
  const done = (stop: Stop) => steps[stop]
  const here = over(item) ? null : STOPS.find((stop) => !done(stop) && !skipped[stop])
  return STOPS.map((stop) => ({ stop, state: stop === 'decision' && over(item) ? 'no' : done(stop) ? 'done' : stop === here ? 'here' : 'ahead' }))
}
