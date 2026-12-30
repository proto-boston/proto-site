// What the board works out before it draws anything: when things were, where Back goes, who to ask
// first, and what belongs to an island or a project. cast.ts decides who stands where; this only
// arranges it for reading.

import type { VersePost, VerseTeam } from '../../../shared/protoverse.ts'
import { type By, type Cast, forYou, type Made, OPEN, type Step, stepOn } from '../cast.ts'
import type { View } from '../view.ts'

/** Limits in shared/protoverse.ts, kept here too so the server's checking stays out of the page. */
export const POST_MAX = 280
export const REPLY_MAX = 280
export const TOPICS_MAX = 3

// ---- When ----------------------------------------------------------------------------------------

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
const day = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric' })
const dated = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
const exact = new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeStyle: 'short' })
const MINUTE = 60_000

/** "3 hours ago", and the day itself once that's easier to place. */
export function whenOf(iso: string, now: number): string {
  const at = Date.parse(iso)
  if (Number.isNaN(at)) return ''
  const minutes = Math.round((now - at) / MINUTE)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return relative.format(-minutes, 'minute')
  if (minutes < 60 * 24) return relative.format(-Math.round(minutes / 60), 'hour')
  const days = Math.round(minutes / 60 / 24)
  if (days < 14) return relative.format(-days, 'day')
  return (new Date(at).getFullYear() === new Date(now).getFullYear() ? day : dated).format(at)
}
export const exactly = (iso: string) => (Number.isNaN(Date.parse(iso)) ? '' : exact.format(Date.parse(iso)))

const month = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' })
/** "April 9 to 11", or "February 28 to March 1". The days are plain ones, so they're read as UTC. */
export function daysOf(starts: string, ends: string): string {
  const [from, to] = [starts, ends].map((iso) => new Date(`${iso}T00:00:00Z`))
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return ''
  const first = `${month.format(from)} ${from.getUTCDate()}`
  if (starts === ends) return first
  return `${first} to ${month.format(to) === month.format(from) ? '' : `${month.format(to)} `}${to.getUTCDate()}`
}

// ---- Where Back goes -----------------------------------------------------------------------------

export const keyOf = (view: View) => (view.on === 'post' || view.on === 'person' ? `${view.on}:${view.id}` : view.on === 'project' ? `project:${view.key}` : view.on === 'island' ? `${view.by}:${view.key}` : view.on)

/** The boards opened to get to this one, the newest last. Coming to one again goes back to it, and the composer is never something to go back to. */
export function follow(trail: readonly View[], view: View): View[] {
  if (view.on === 'world') return []
  const before = trail.findIndex((one) => keyOf(one) === keyOf(view))
  if (before >= 0) return trail.slice(0, before + 1)
  return [...trail.filter(({ on }) => on !== 'write'), view].slice(-12)
}

// ---- People and teams ----------------------------------------------------------------------------

export interface Fit {
  person: number
  /** What they're into that nobody on your side is, and what you share. */
  brings: string[]
  shares: string[]
}

/** You at a hackathon: your team there, or null when you're not going. */
export function sideOf(cast: Cast, hackathon: number): { team: VerseTeam | null } | null {
  const going = cast.people[cast.mine]?.going.find((one) => one.hackathon === hackathon)
  return going ? { team: cast.teams.find(({ id }) => id === going.team) ?? null } : null
}

/** Whether you could ask someone to team up at a hackathon. */
export function canAsk(cast: Cast, person: number, hackathon: number): boolean {
  const side = sideOf(cast, hackathon)
  const theirs = cast.people[person]?.going.find((one) => one.hackathon === hackathon)
  if (!side || !theirs?.open || person === cast.mine) return false
  // Two teams can't join.
  return !side.team || (side.team.room > 0 && theirs.team === null)
}

/** Everyone you could ask, whoever adds the most to your side first. The first is cast.ts's own pick (teammateFor). */
export function fitsFor(cast: Cast, hackathon: number): Fit[] {
  const { people, at, mine } = cast
  const side = sideOf(cast, hackathon)
  if (!side) return []
  const have = new Set([people[mine], ...(side.team?.people ?? []).flatMap((id) => people[at.get(id) ?? -1] ?? [])].flatMap(({ interests }) => interests))
  return people
    .flatMap(({ interests }, person): Fit[] => (canAsk(cast, person, hackathon) ? [{ person, brings: interests.filter((one) => !have.has(one)), shares: interests.filter((one) => have.has(one)) }] : []))
    .toSorted((a, b) => b.brings.length + (b.shares.length ? 0.5 : 0) - (a.brings.length + (a.shares.length ? 0.5 : 0)))
}

/** Someone you've already asked, so nothing suggests them again. */
export const askedKey = (hackathon: number, person: number) => `${hackathon}:${person}`

/** The next person worth asking who hasn't been, in place of the one a step names. */
function unasked(cast: Cast, step: Step, asked: ReadonlySet<string>): Step | null {
  if (step.kind !== 'team') return step
  const next = fitsFor(cast, step.hackathon).find(({ person }) => !asked.has(askedKey(step.hackathon, cast.people[person].id)))
  return next ? { ...step, person: next.person, brings: next.brings } : null
}

/** Your questions somebody else has answered and you haven't called solved, whichever of them you asked last. */
const answered = (cast: Cast, topic?: string): Step[] =>
  cast.posts.filter((post) => post.kind === 'help' && !post.solved && post.person === cast.people[cast.mine]?.id && helpersOf(post).length > 0 && (topic === undefined || post.topics.includes(topic))).map((post) => ({ kind: 'answers', post }))

/** At most five, the ones waiting on you first. */
export const stepsFor = (cast: Cast, asked: ReadonlySet<string>): Step[] => [...answered(cast), ...forYou(cast).filter(({ kind }) => kind !== 'answers').flatMap((step) => unasked(cast, step, asked) ?? [])].slice(0, 5)

/** The one thing to do on an island, or null when it has nothing in particular to suggest. */
export function stepAt(cast: Cast, by: By, key: string, asked: ReadonlySet<string>): Step | null {
  if (key === OPEN) return by === 'hackathons' || cast.mine < 0 ? null : { kind: 'ask', topic: null }
  const step = (by === 'interests' ? answered(cast, key)[0] : undefined) ?? stepOn(cast, { by, key })
  return step && unasked(cast, step, asked)
}

/** A hackathon's teams: yours, then the ones with room, then by name. */
export const teamsAt = (cast: Cast, hackathon: number): VerseTeam[] => {
  const mine = sideOf(cast, hackathon)?.team?.id
  return cast.teams.filter((team) => team.hackathon === hackathon && team.people.some((id) => cast.at.has(id))).toSorted((a, b) => Number(b.id === mine) - Number(a.id === mine) || Number(b.room > 0) - Number(a.room > 0) || a.name.localeCompare(b.name))
}

/** Who's on an island: into it, going to it, or in the group that fits nowhere else. */
export function peopleAt(cast: Cast, by: By, key: string): number[] {
  const fits = (person: Cast['people'][number]) => {
    if (key === OPEN) return (by === 'projects' ? person.making : by === 'interests' ? person.interests : person.going).length === 0
    return by === 'interests' ? person.interests.includes(key) : by === 'hackathons' ? person.going.some(({ hackathon }) => String(hackathon) === key) : person.making.some((place) => cast.made[place].key === key)
  }
  return cast.people.flatMap((person, at) => (fits(person) ? [at] : []))
}

// ---- Posts ---------------------------------------------------------------------------------------

/** Everything said about a project, the newest first. */
export const postsAbout = (cast: Cast, made: Made): VersePost[] => cast.posts.filter(({ project }) => project !== null && made.ids.includes(project))

/** What feedback on a project answers: its newest update from the people making it, or null when they haven't posted one. */
export const newestUpdate = (cast: Cast, made: Made): VersePost | null => postsAbout(cast, made).find(({ kind, person }) => kind === 'update' && made.people.includes(cast.at.get(person) ?? -1)) ?? null

/** Recent posts that belong to an island and aren't already there as a question waiting. */
export function recentAt(cast: Cast, by: By, key: string): VersePost[] {
  const here = new Set(peopleAt(cast, by, key).map((person) => cast.people[person].id))
  return cast.posts.filter((post) => {
    if (post.kind === 'help' && !post.solved) return by !== 'interests' && here.has(post.person)
    return by === 'interests' && key !== OPEN && post.topics.length ? post.topics.includes(key) : here.has(post.person)
  })
}

/** The last person to answer a post who isn't its author, for saying whose answer to read. */
export const lastAnswer = (post: VersePost): number | null => post.replies.findLast(({ person }) => person !== post.person)?.person ?? null

/** Everyone but its author who's replied, once each, in the order they did: who could have solved it. */
export const helpersOf = (post: VersePost): number[] => [...new Set(post.replies.map(({ person }) => person))].filter((person) => person !== post.person)
