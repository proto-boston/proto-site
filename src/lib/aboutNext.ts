// When the next one is, for the about page's list of everything we run (pages/About).
// Each part says how often it happens; three of them are kinds of night on the calendar (build
// nights, firesides and demo night), so for those the page can also say when the next one is,
// from the events themselves. The rest (the Founders Circle, the playbooks…) have no night to
// name, and get nothing.

import type { ProtoEvent } from '../../shared/api.ts'
import { PROGRAMS } from '../content/about.ts'
import { NEXT_EVENT } from '../content/events.ts'
import { dateParts, daysUntil, startsAt } from './dates.ts'

type Match = (event: ProtoEvent) => boolean

/** A fireside: filed as one, or a panel from before the kind existed, named so in its title (as components/Firesides counts them). */
const isFireside: Match = (event) => event.kind === 'Fireside' || (event.kind === 'Panel' && /fireside/i.test(event.title))

/**
 * Which events are a night of which program, by the program's name in lower case without its
 * plural: "Build nights" and "Build night" are both "build night". Only the parts of Proto that
 * are a kind of event are here.
 */
const NIGHTS_OF: Readonly<Record<string, Match>> = {
  'build night': (event) => event.kind === 'Build night',
  fireside: isFireside,
  'demo night': (event) => event.kind === 'Demo night',
}

/** A program's name as NIGHTS_OF keys it: "Firesides" is "fireside". */
const keyOf = (programName: string) => programName.trim().toLowerCase().replace(/s$/, '')

/** Soonest first: by day, then by when it starts that day, then in the order they were added. */
const bySoonest = (a: ProtoEvent, b: ProtoEvent) =>
  a.date.localeCompare(b.date) || startsAt(a.date, a.time) - startsAt(b.date, b.time) || a.id - b.id

/**
 * The next night of a program that anyone can come to: today's still counts, invite-only nights
 * don't (they stay on the calendar), and neither do sample rows, since a line of words can't carry
 * the "sample" tag and a made-up date would read as a real one. Undefined when the program isn't
 * a kind of night, or when none is on the calendar yet. `events` are the published ones the page
 * was loaded with.
 */
export function nextFor(programName: string, events: readonly ProtoEvent[]): ProtoEvent | undefined {
  const isNight = NIGHTS_OF[keyOf(programName)]
  if (!isNight) return undefined
  return events.filter((event) => isNight(event) && daysUntil(event.date) >= 0 && !event.inviteOnly && !event.placeholder).sort(bySoonest)[0]
}

/**
 * Every night of a program on the calendar anyone can see, soonest first: no sample rows (their
 * dates are made up). Empty when the program isn't a kind of night.
 */
export function nightsOf(programName: string, events: readonly ProtoEvent[]): ProtoEvent[] {
  const isNight = NIGHTS_OF[keyOf(programName)]
  if (!isNight) return []
  return events.filter((event) => isNight(event) && !event.placeholder).sort(bySoonest)
}

/**
 * A photo from a night of this program that has happened: the first in the gallery of the latest
 * one that has any. Only the gallery: an event's cover is usually its flyer, not the night itself.
 */
export function photoFor(programName: string, events: readonly ProtoEvent[]): { src: string; event: ProtoEvent } | undefined {
  const past = nightsOf(programName, events).filter((event) => daysUntil(event.date) < 0 && event.gallery.length > 0)
  const event = past.at(-1)
  return event ? { src: event.gallery[0]!, event } : undefined
}

/** A night's title without the hosts before it or the place after it: "Rionium x BU Proto: Fireside with Eric Silver @ BU" is "Fireside with Eric Silver". */
export const shortTitle = (title: string) => title.replace(/^[^:]*:\s*/, '').replace(/\s*@.*$/, '').trim() || title

/**
 * When a night is, on one line, after the landing's own words for the next one: "Next up:
 * Thursday, January 21 · 6:00–8:00 PM". Today and tomorrow are said as that, not as a date. The
 * time is left off for a night that hasn't got one yet.
 */
export function nextLine(event: ProtoEvent): string {
  return `${PROGRAMS.nextUp}: ${nextWhen(event)}`
}

/** When a night is, without the words before it: "Thursday, January 21 · 6:00–8:00 PM". */
export function nextWhen(event: ProtoEvent): string {
  const days = daysUntil(event.date)
  const { weekdayLong, monthLong, day } = dateParts(event.date)
  const date = days === 0 || days === 1 ? NEXT_EVENT.when(days) : `${weekdayLong}, ${monthLong} ${day}`
  const time = event.time.trim()
  return time ? `${date} · ${time}` : date
}
