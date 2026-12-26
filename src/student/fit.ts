// What the directory says about someone, in words.

import type { Person } from '../../shared/home'
import type { Match } from '../../shared/match'
import { FIT } from '../content/studentHome'
import { listed } from './data'

/** Why someone fits you, most telling first. */
export function reasonsFor(person: Person, match: Match | null): string[] {
  if (!match) return []
  return [
    match.sameGoal && FIT.goal[person.goal],
    match.theyBring.length > 0 && FIT.theyBring(listed(match.theyBring)),
    match.youBring.length > 0 && FIT.youBring(listed(match.youBring)),
    match.shared.length > 0 && FIT.shared(listed(match.shared)),
  ].filter((reason) => reason !== false)
}
