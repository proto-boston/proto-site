// What the directory says about someone, in words.

import type { HackathonHomeData, Person } from '../../shared/home'
import type { Match, Pace } from '../../shared/match'
import { FIT, PACE_COPY, PERSON } from '../content/studentHome'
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

/** Why you can't ask this person right now, or null when you can. */
export function blockedBy(person: Pick<Person, 'standing' | 'teamSize' | 'room'>, { me, entry, team }: Pick<HackathonHomeData, 'me' | 'entry' | 'team'>): string | null {
  if (me.stage !== 'published') return PERSON.draft
  if (!entry) return PERSON.notGoing
  if (person.standing.state === 'declined') return PERSON.declined
  if (team && person.teamSize > 1) return PERSON.bothTeamed
  if (team && team.members.length >= team.sizeGoal) return PERSON.yourFull
  return person.room === 0 ? PERSON.full : null
}
