// What the sidebar lists. It's the same on every page: the pages of the hackathon you're on, or were
// last on, then the others you have a card for.

import type { HackathonHomeData, HomeData, HomeEvent } from '../../shared/home.ts'
import type { Application } from '../../shared/match.ts'
import { slugOf } from '../../shared/slug.ts'

interface Place {
  id: number
  name: string
}

export interface Places {
  /** The one whose pages are listed, and the night to plan it at. */
  open: (Place & { prep: HomeEvent | null }) | null
  others: Place[]
}

/** On a hackathon's own pages, that's the one that's open. */
export const placesAt = ({ hackathon, prep, mine }: Pick<HackathonHomeData, 'prep' | 'mine'> & { hackathon: Place }): Places => ({
  open: { id: hackathon.id, name: hackathon.name, prep },
  others: mine.filter((item) => item.id !== hackathon.id),
})

/** On the dashboard and your profile it's the last one you were on, or else your next one. */
export function placesFrom(hackathons: readonly { hackathon: Place; entry: { application?: Application } | null; prep: HomeEvent | null }[], last: string | null): Places {
  const mine = hackathons.filter((item) => item.entry)
  const open = hackathons.find((item) => slugOf(item.hackathon.name) === last) ?? mine.find((item) => item.entry?.application !== 'rejected') ?? mine[0]
  return {
    open: open ? { id: open.hackathon.id, name: open.hackathon.name, prep: open.prep } : null,
    others: mine.filter((item) => item !== open).map(({ hackathon }) => ({ id: hackathon.id, name: hackathon.name })),
  }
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
