// What the directory says about someone, in words.

import type { Person } from '../../shared/home'
import type { Match, Pace } from '../../shared/match'
import { FIT, PACE_COPY } from '../content/studentHome'
import { listed } from './data'

/** Why someone fits you, at the pace you go, most telling first. */
export function reasonsFor(person: Person, match: Match | null, pace: Pace): string[] {
  if (!match) return []
  return [
    match.samePace ? FIT.pace(PACE_COPY[pace].label) : [pace, person.pace].includes('any') && FIT.any,
    match.theyBring.length > 0 && FIT.theyBring(listed(match.theyBring)),
    match.shared.length > 0 && FIT.shared(listed(match.shared)),
  ].filter((reason) => reason !== false)
}
