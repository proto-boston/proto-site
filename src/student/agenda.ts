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

/** The ones to count down to: every one you're going to, or without any the next you could. Soonest first. */
export function countdownTo(hackathons: readonly HomeHackathon[]): HomeHackathon[] {
  const mine = hackathons.filter((item) => item.entry)
  const next = hackathons.find(open)
  return mine.length ? mine : next ? [next] : []
}

export const NEXT = 3

/**
 * The next three, by date: what you're going to, then, if that's fewer, the soonest you could. The
 * hackathon the page opens on isn't one of them. The rest follow, any you can't apply to last.
 */
export function agenda(hackathons: readonly HomeHackathon[], events: readonly HomeEvent[], going: (event: HomeEvent) => boolean): { next: Thing[]; rest: Thing[] } {
  const first = countdownTo(hackathons)[0]
  const things: Thing[] = [
    ...hackathons.filter((item) => item !== first).map((item): Thing => ({ kind: 'hackathon', date: item.hackathon.starts, mine: Boolean(item.entry), item })),
    ...events.map((event): Thing => ({ kind: 'night', date: event.date, mine: going(event), event })),
  ].toSorted(byDate)
  const canGo = (thing: Thing) => thing.kind === 'night' || open(thing.item)
  const next = [...things.filter((thing) => thing.mine), ...things.filter((thing) => !thing.mine && canGo(thing))].slice(0, NEXT).toSorted(byDate)
  const rest = things.filter((thing) => !next.includes(thing))
  return { next, rest: rest.toSorted((a, b) => Number(b.mine || canGo(b)) - Number(a.mine || canGo(a))) }
}

export const STOPS = ['card', 'apply', 'team', 'prep', 'weekend'] as const
export type Stop = (typeof STOPS)[number]

/** The way to one hackathon: which stops are behind you, and the one you're at. */
export function routeTo({ hackathon, entry, team, prep }: HomeHackathon, goingToPrep: boolean): { stop: Stop; state: 'done' | 'here' | 'ahead' }[] {
  const steps = stepsDone({ hasCard: entry !== null, applied: entry?.applied ?? false, teamSize: team?.members.length ?? 0, confirmed: 0, prepOpen: !goingToPrep })
  const { to } = standingOf(hackathon)
  // There's nothing to do at a night that isn't on the calendar, or for applications that are over.
  const skipped: Partial<Record<Stop, boolean>> = { apply: to === 'closed' || to === 'now', prep: prep === null }
  const done = (stop: Stop) => stop !== 'weekend' && steps[stop]
  const here = STOPS.find((stop) => !done(stop) && !skipped[stop])
  return STOPS.map((stop) => ({ stop, state: done(stop) ? 'done' : stop === here ? 'here' : 'ahead' }))
}
