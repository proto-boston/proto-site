// What's on the calendar, in words the pages can show alike: a hackathon and a night side by side.

import { KIND_HUE } from '../content/events'
import { formatDay, formatRange } from '../lib/dates'
import { eventPath } from '../lib/paths'
import type { Thing } from './agenda'
import type { CoverKind } from './covers'
import { goingTo, hackathonPath } from './data'

export const KINDS = ['all', 'hackathon', 'night'] as const
export type Kind = (typeof KINDS)[number]

/** Only the hackathons, only Proto's own nights, or both. */
export const ofKind = (things: readonly Thing[], kind: Kind) => things.filter((thing) => kind === 'all' || thing.kind === kind)

/** What a thing on the calendar says of itself, whichever kind it is. */
export function said(thing: Thing) {
  if (thing.kind === 'night') {
    const { id, kind, title, date, time, place, photo, text, placeholder } = thing.event
    return { key: `night-${id}`, kind: kind as CoverKind, of: `${title} ${date}`, name: title, to: eventPath(thing.event), hue: KIND_HUE[kind], photo, logo: null, dates: formatDay(date), time, place, text, sample: placeholder, mine: goingTo(thing.event) }
  }
  const { id, name, starts, ends, location, photo, logo, description, placeholder } = thing.item.hackathon
  // One of the big ones, so it has the colour of a demo night (DESIGN.md).
  return { key: `hackathon-${id}`, kind: 'Hackathon' as CoverKind, of: name, name, to: hackathonPath(thing.item.hackathon), hue: 'rose' as const, photo, logo, dates: formatRange(starts, ends), time: '', place: location, text: description, sample: placeholder, mine: thing.item.entry !== null }
}
