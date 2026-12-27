// What the dashboard shows and in what order: the hackathon it counts down to, the steps to being
// ready for it, the next three things on, and the rest.

import type { HomeEvent, HomeHackathon } from '../../shared/home.ts'
import { stepsDone } from '../../shared/match.ts'
import { standingOf } from '../lib/nextHackathons.ts'

/** Something on the calendar: a hackathon, or a night of Proto's. `mine` is one you're going to. */
export type Thing = { date: string; mine: boolean } & ({ kind: 'hackathon'; item: HomeHackathon } | { kind: 'night'; event: HomeEvent })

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

/** What's left of some milliseconds, for a countdown, or null when there's none. */
export function timeLeft(ms: number): { days: number; hours: number; minutes: number; seconds: number } | null {
  if (ms <= 0) return null
  // Rounded up, so it reads 0:01 until the moment it's over.
  const all = Math.ceil(ms / 1000)
  return { days: Math.floor(all / 86_400), hours: Math.floor(all / 3600) % 24, minutes: Math.floor(all / 60) % 60, seconds: all % 60 }
}

export const NEXT = 3

/**
 * The next three, by date: what you're going to, then, if that's fewer, the soonest you could. The
 * hackathon the page opens on isn't one of them, nor is one that turned you down. The rest follow, any
 * you can't apply to last.
 */
export function agenda(hackathons: readonly HomeHackathon[], events: readonly HomeEvent[], going: (event: HomeEvent) => boolean): { next: Thing[]; rest: Thing[] } {
  const first = countdownTo(hackathons)[0]
  const things: Thing[] = [
    ...hackathons.filter((item) => item !== first && !over(item)).map((item): Thing => ({ kind: 'hackathon', date: item.hackathon.starts, mine: Boolean(item.entry), item })),
    ...events.map((event): Thing => ({ kind: 'night', date: event.date, mine: going(event), event })),
  ].toSorted(byDate)
  const canGo = (thing: Thing) => thing.kind === 'night' || open(thing.item)
  const next = [...things.filter((thing) => thing.mine), ...things.filter((thing) => !thing.mine && canGo(thing))].slice(0, NEXT).toSorted(byDate)
  const rest = things.filter((thing) => !next.includes(thing))
  return { next, rest: rest.toSorted((a, b) => Number(b.mine || canGo(b)) - Number(a.mine || canGo(a))) }
}

export const STOPS = ['card', 'apply', 'decision', 'team', 'prep', 'weekend'] as const
export type Stop = (typeof STOPS)[number]

/** The way to one hackathon: which stops are behind you, and the one you're at. Turned down, it ends there. */
export function routeTo(item: HomeHackathon, goingToPrep: boolean): { stop: Stop; state: 'done' | 'here' | 'ahead' | 'no' }[] {
  const { hackathon, entry, team, prep } = item
  const steps = stepsDone({ hasCard: entry !== null, applied: Boolean(entry?.application), teamSize: team?.members.length ?? 0, confirmed: 0, prepOpen: !goingToPrep })
  const { to } = standingOf(hackathon)
  const { application = '' } = entry ?? {}
  // There's nothing to do at a night that isn't on the calendar, or for applications that are over.
  const skipped: Partial<Record<Stop, boolean>> = { apply: to === 'closed' || to === 'now', decision: !application, prep: prep === null }
  const done = (stop: Stop) => (stop === 'decision' ? application === 'accepted' : stop !== 'weekend' && steps[stop])
  const here = over(item) ? null : STOPS.find((stop) => !done(stop) && !skipped[stop])
  return STOPS.map((stop) => ({ stop, state: stop === 'decision' && over(item) ? 'no' : done(stop) ? 'done' : stop === here ? 'here' : 'ahead' }))
}
