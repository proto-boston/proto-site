// What the sidebar lists. It's the same on every page: every hackathon you're going to, each with all
// of its pages, and one you're only looking around if there is one.

import type { GoingTo, HackathonHomeData, HomeData, HomeEvent, HomeHackathon } from '../../shared/home.ts'
import { teamSpots, type Application } from '../../shared/match.ts'
import { slugOf } from '../../shared/slug.ts'
import { countdownTo } from './agenda.ts'

export interface Place {
  id: number
  name: string
  /** The night to plan it at. */
  prep: HomeEvent | null
  /** How full your team is; null without a card there. */
  team: GoingTo['team'] | null
}

export interface Places {
  /** The one you're on, or were last on, or else your next. */
  at: Pick<Place, 'id' | 'name'> | null
  list: Place[]
}

/** Yours, soonest first and any that turned you down last, then `other` if it isn't one of them. */
function listOf(mine: readonly (Place & { application: Application })[], other: Place | null): Place[] {
  const list = mine.toSorted((a, b) => Number(a.application === 'rejected') - Number(b.application === 'rejected')).map(({ id, name, prep, team }): Place => ({ id, name, prep, team }))
  return other && !list.some(({ id }) => id === other.id) ? [...list, other] : list
}

/** On a hackathon's own pages. */
export const placesAt = ({ hackathon: { id, name }, prep, mine }: Pick<HackathonHomeData, 'prep' | 'mine'> & { hackathon: Pick<Place, 'id' | 'name'> }): Places => ({
  at: { id, name },
  list: listOf(mine, { id, name, prep, team: null }),
})

const placeOf = ({ hackathon: { id, name }, prep, entry, team }: HomeHackathon): Place => ({
  id,
  name,
  prep,
  team: entry && teamSpots(team && { members: team.members.length, goal: team.sizeGoal }, entry.looking),
})

/** On the dashboard and the rest. `last` is the one you were last on. With none of yours, the next you could go to is listed. */
export function placesFrom(hackathons: readonly HomeHackathon[], last: string | null): Places {
  const mine = hackathons.flatMap((item) => (item.entry ? { ...placeOf(item), application: item.entry.application } : []))
  const seen = hackathons.find(({ hackathon }) => slugOf(hackathon.name) === last)
  const next = mine.length ? undefined : countdownTo(hackathons)[0]
  const other = seen ?? next
  const list = listOf(mine, other ? placeOf(other) : null)
  const at = seen?.hackathon ?? (mine.length ? list[0] : null)
  return { at: at && { id: at.id, name: at.name }, list }
}

const KEY = 'proto:home:hackathon'

// sessionStorage throws in some private modes; then it's just your next one.
export function rememberHackathon(name: string) {
  try {
    sessionStorage.setItem(KEY, slugOf(name))
  } catch {
    // Nothing to do.
  }
}

export function lastHackathon(): string | null {
  try {
    return sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

/** `asked` is the one an address names, if it does. */
export const placesHome = ({ hackathons }: HomeData, asked?: string | null): Places => placesFrom(hackathons, asked ?? lastHackathon())
