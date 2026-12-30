// Who's in the Protoverse and how they can stand together. The server sends students, projects and
// posts by their ids; the crowd knows people by their place in a list. This turns one into the
// other, and works out what each island is for: who comes when you step onto it, how they sort
// themselves, and what you could usefully do there (.plans/protoverse-spec.md, section 4).

import type { Verse, VersePerson, VersePost, VerseProject, VerseTeam } from '../../shared/protoverse.ts'
import { type Group, share } from './groups.ts'

export interface Member extends VersePerson {
  /** Their newest post, or null. */
  said: VersePost | null
  /** Their question that nobody has solved yet, or null. */
  asking: VersePost | null
  /** Places in `made`. */
  making: number[]
}

/** A project, with everyone who has it on their card. */
export interface Made {
  key: string
  title: string
  link: string
  picture: string
  /** The same thing on each teammate's card. A like goes on them all. */
  ids: number[]
  people: number[]
  bright: boolean
  liked: boolean
  /** What its people are into, the one most of them share first. */
  topics: string[]
}

export interface Cast {
  people: Member[]
  made: Made[]
  /** Newest first. */
  posts: VersePost[]
  hackathons: Verse['hackathons']
  teams: VerseTeam[]
  /** A student's place in `people`, by their id. */
  at: Map<number, number>
  /** You, or -1 when you're only looking. */
  mine: number
}

export type By = 'projects' | 'interests' | 'hackathons'
/** An island you can step onto, or what someone searched for. */
export type Place = { by: By; key: string } | { by: 'search'; key: string }

export type Role = 'project' | 'question' | 'building' | 'open' | 'team' | 'looking' | 'found' | 'rest'
export interface RoomGroup extends Group {
  role: Role
  /** The question it stands round, or the team it is. */
  about?: number
}

export const OPEN = 'open'
/** Questions with an island of their own at once. More than this and nobody would read them. */
const QUESTIONS = 6
const BACK = 5

/** The same link typed two ways is one project. */
const keyOf = (project: VerseProject) => {
  try {
    const url = new URL(project.link)
    return `${url.hostname.replace(/^www\./, '')}${url.pathname.replace(/\/+$/, '')}`.toLowerCase()
  } catch {
    return `project-${project.id}`
  }
}

const byCount = (items: readonly string[]) => {
  const counts = new Map<string, number>()
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1)
  return [...counts].toSorted((a, b) => b[1] - a[1]).map(([item]) => item)
}

/** `order` keeps everyone where they were in the list when new posts are read. Someone new goes at the end, and the crowd takes them in when it's next made. */
export function castOf(verse: Verse, order?: readonly number[]): Cast {
  const known = new Map(verse.people.map((person) => [person.id, person]))
  const listed = order ? order.flatMap((id) => known.get(id) ?? []) : verse.people
  const at = new Map(listed.map((person, index) => [person.id, index]))
  const posts = verse.posts.filter((post) => at.has(post.person))
  const made = new Map<string, Made>()
  for (const project of verse.projects) {
    const person = at.get(project.person)
    if (person === undefined) continue
    const key = keyOf(project)
    const one = made.get(key) ?? { key, title: project.title, link: project.link, picture: '', ids: [], people: [], bright: false, liked: false, topics: [] }
    made.set(key, one)
    one.picture ||= project.picture
    one.ids.push(project.id)
    if (!one.people.includes(person)) one.people.push(person)
    one.bright ||= project.bright
    one.liked ||= project.liked
  }
  const all = [...made.values()]
  for (const one of all) one.topics = byCount(one.people.flatMap((person) => listed[person].interests))
  const people = listed.map((person, index): Member => {
    const theirs = posts.filter((post) => post.person === person.id)
    return { ...person, said: theirs[0] ?? null, asking: theirs.find((post) => post.kind === 'help' && !post.solved) ?? null, making: all.flatMap((one, place) => (one.people.includes(index) ? [place] : [])) }
  })
  return { people, made: all, posts, hackathons: verse.hackathons, teams: verse.teams, at, mine: verse.me?.can ? (at.get(verse.me.id) ?? -1) : -1 }
}

/**
 * How tall the tower behind some projects stands: a storey for being there, one for each time somebody
 * posted about them, and two when plenty of people like one. Many projects together grow more slowly,
 * so a crowded place is tall but doesn't dwarf the rest.
 */
export function grownBy(cast: Cast, projects: readonly number[]): number {
  if (!projects.length) return 0
  const ids = new Set(projects.flatMap((place) => cast.made[place].ids))
  const said = cast.posts.filter((post) => post.project !== null && ids.has(post.project)).length
  const storeys = projects.length + said + projects.filter((place) => cast.made[place].bright).length * 2
  return projects.length === 1 ? storeys : Math.ceil(Math.log2(1 + storeys))
}

/** Everyone, one way or another. `other` is for people who fit nowhere. */
export function groupsBy(cast: Cast, by: By, other: string): RoomGroup[] {
  const { people, made, hackathons } = cast
  const role: Role = by === 'projects' ? 'project' : by === 'interests' ? 'building' : 'looking'
  const keysOf = {
    // Someone with several stands with the one the most people share, then their first.
    projects: (person: Member) => person.making.toSorted((a, b) => made[b].people.length - made[a].people.length).slice(0, 1).map((place) => made[place].key),
    interests: (person: Member) => person.interests,
    hackathons: (person: Member) => person.going.map(({ hackathon }) => String(hackathon)),
  }[by]
  const labelOf = (key: string) => (by === 'projects' ? made.find((one) => one.key === key)?.title : by === 'hackathons' ? hackathons.find(({ id }) => String(id) === key)?.name : key) ?? other
  return share(people.length, (person) => keysOf(people[person]), OPEN).map((group) => ({ ...group, label: group.key === OPEN ? other : labelOf(group.key), role: group.key === OPEN ? 'open' : role, last: group.key === OPEN, grown: group.key === OPEN ? 0 : grownBy(cast, by === 'projects' ? [made.findIndex((one) => one.key === group.key)] : [...new Set(group.people.flatMap((person) => people[person].making))]) }))
}

/** Whether everything they typed is somewhere in what this person is about. */
export function matches(cast: Cast, person: number, words: string): boolean {
  const them = cast.people[person]
  const about = [
    them.name,
    ...them.interests,
    ...them.skills,
    ...them.making.map((place) => cast.made[place].title),
    ...them.going.map(({ hackathon }) => cast.hackathons.find(({ id }) => id === hackathon)?.name),
    ...cast.posts.filter((post) => post.person === them.id).flatMap((post) => [post.text, ...post.topics]),
  ]
    .join(' ')
    .toLowerCase()
  const asked = words.toLowerCase().split(/\s+/).filter(Boolean)
  return asked.length > 0 && asked.every((word) => about.includes(word))
}

export interface RoomNames {
  building: string
  open: string
  looking: string
  gave: string
  /** A team that hasn't picked a name, by the first name of someone on it. */
  team: (name: string) => string
}

/** Who comes to an island when you step onto it, and how they sort themselves there. Everyone else stands back. */
export function roomOf(cast: Cast, place: Place, names: RoomNames): RoomGroup[] {
  const { people, posts, at, made, teams } = cast
  const everyone = people.map((_, index) => index)
  const taken = new Set<number>()
  const groups: RoomGroup[] = []
  /** Each person stands in one place, the first that asks for them. */
  const add = (group: Omit<RoomGroup, 'people'>, wanted: readonly number[]) => {
    const free = [...new Set(wanted)].filter((person) => !taken.has(person))
    if (!free.length) return
    for (const person of free) taken.add(person)
    groups.push({ ...group, people: free })
  }
  if (place.by === 'interests') {
    const here = everyone.filter((person) => people[person].interests.includes(place.key))
    for (const post of questionsOn(cast, place.key).slice(0, QUESTIONS)) {
      add({ key: `post-${post.id}`, label: post.text, role: 'question', about: post.id }, [at.get(post.person)!, ...post.replies.flatMap((reply) => at.get(reply.person) ?? [])])
    }
    add({ key: 'building', label: names.building, role: 'building' }, here.filter((person) => people[person].making.length > 0))
    add({ key: OPEN, label: names.open, role: 'open' }, here)
  } else if (place.by === 'hackathons') {
    const id = Number(place.key)
    const here = everyone.filter((person) => people[person].going.some(({ hackathon }) => hackathon === id))
    // Teams with room first: they're the ones there's something to do about.
    for (const team of teams.filter(({ hackathon }) => hackathon === id).toSorted((a, b) => Number(b.room > 0) - Number(a.room > 0))) {
      add({ key: `team-${team.id}`, label: team.name || names.team(people[at.get(team.people[0]) ?? -1]?.name.split(' ')[0] ?? ''), role: 'team', about: team.id, spots: Math.max(0, team.room) }, team.people.flatMap((person) => at.get(person) ?? []))
    }
    add({ key: 'looking', label: names.looking, role: 'looking' }, here)
  } else if (place.by === 'projects') {
    const one = made.findIndex(({ key }) => key === place.key)
    if (one >= 0) {
      const ids = new Set(made[one].ids)
      add({ key: made[one].key, label: made[one].title, role: 'project' }, made[one].people)
      add({ key: 'gave', label: names.gave, role: 'open' }, posts.filter((post) => post.project !== null && ids.has(post.project)).flatMap((post) => post.replies.flatMap((reply) => at.get(reply.person) ?? [])))
    } else add({ key: OPEN, label: names.open, role: 'open' }, everyone.filter((person) => people[person].making.length === 0))
  } else add({ key: 'found', label: place.key, role: 'found' }, everyone.filter((person) => matches(cast, person, place.key)))
  // The rest stand back in a few smaller groups, so what you asked for is plainly the middle of it.
  const rest = everyone.filter((person) => !taken.has(person))
  const parts = Math.min(BACK, Math.ceil(rest.length / 6))
  for (let part = 0; part < parts; part++) groups.push({ key: `rest-${part}`, label: '', role: 'rest', dim: true, people: rest.filter((_, index) => index % parts === part) })
  return groups
}

/** Open questions about a topic: the ones nobody has answered first, then the newest. */
export const questionsOn = (cast: Cast, topic?: string) =>
  cast.posts.filter((post) => post.kind === 'help' && !post.solved && (topic === undefined || post.topics.includes(topic))).toSorted((a, b) => Math.min(1, a.replies.length) - Math.min(1, b.replies.length) || b.at.localeCompare(a.at))

/** The people who'd know: into any of a question's topics, those into the most of them first. */
export const knowing = (cast: Cast, topics: readonly string[]) =>
  cast.people
    .map((person, index) => ({ index, both: person.interests.filter((interest) => topics.includes(interest)).length }))
    .filter(({ index, both }) => both > 0 && index !== cast.mine)
    .toSorted((a, b) => b.both - a.both)
    .map(({ index }) => index)

/** Something you could do next. */
export type Step =
  | { kind: 'answers'; post: VersePost }
  | { kind: 'answer'; post: VersePost }
  | { kind: 'ask'; topic: string | null }
  | { kind: 'go'; hackathon: number }
  | { kind: 'team'; hackathon: number; person: number; brings: string[] }
  | { kind: 'teamed'; hackathon: number }
  | { kind: 'first' }

/** The person who'd add the most to your side at a hackathon, or null when there's nobody to ask. */
export function teammateFor(cast: Cast, hackathon: number): { person: number; brings: string[] } | null {
  const { people, teams, at, mine } = cast
  const me = people[mine]
  const going = me?.going.find((one) => one.hackathon === hackathon)
  if (!going) return null
  const mineTeam = teams.find((team) => team.id === going.team)
  if (mineTeam && mineTeam.room <= 0) return null
  const side = new Set([me, ...(mineTeam?.people ?? []).flatMap((id) => people[at.get(id) ?? -1] ?? [])].flatMap((person) => person.interests))
  let best: { person: number; brings: string[]; score: number } | null = null
  for (const [person, them] of people.entries()) {
    const theirs = them.going.find((one) => one.hackathon === hackathon)
    // Two teams can't join: with one of your own, only someone without one can.
    if (person === mine || !theirs?.open || (mineTeam && theirs.team !== null) || mineTeam?.people.includes(them.id)) continue
    const brings = them.interests.filter((interest) => !side.has(interest))
    const score = brings.length + (them.interests.some((interest) => side.has(interest)) ? 0.5 : 0)
    if (!best || score > best.score) best = { person, brings, score }
  }
  return best && { person: best.person, brings: best.brings }
}

const canAnswer = (cast: Cast, post: VersePost) => {
  const me = cast.people[cast.mine]
  return post.person !== me.id && !post.replies.some((reply) => reply.person === me.id)
}

/** The one thing an island suggests, or null when you're only looking. */
export function stepOn(cast: Cast, place: Place): Step | null {
  const me = cast.people[cast.mine]
  if (!me) return null
  if (place.by === 'interests') {
    if (me.asking?.replies.length && me.asking.topics.includes(place.key)) return { kind: 'answers', post: me.asking }
    const waiting = questionsOn(cast, place.key).find((post) => canAnswer(cast, post))
    return waiting && !waiting.replies.length ? { kind: 'answer', post: waiting } : { kind: 'ask', topic: place.key }
  }
  if (place.by === 'hackathons') {
    const hackathon = Number(place.key)
    const going = me.going.find((one) => one.hackathon === hackathon)
    if (!going) return { kind: 'go', hackathon }
    const teammate = teammateFor(cast, hackathon)
    return teammate ? { kind: 'team', hackathon, ...teammate } : going.team !== null ? { kind: 'teamed', hackathon } : null
  }
  return place.by === 'search' ? { kind: 'ask', topic: null } : null
}

/** What's worth your time right now, at most five things, the ones waiting on you first. */
export function forYou(cast: Cast): Step[] {
  const me = cast.people[cast.mine]
  if (!me) return []
  const steps: Step[] = []
  if (me.asking?.replies.length) steps.push({ kind: 'answers', post: me.asking })
  const mine = questionsOn(cast).filter((post) => canAnswer(cast, post) && post.topics.some((topic) => me.interests.includes(topic)))
  steps.push(...mine.slice(0, 2).map((post): Step => ({ kind: 'answer', post })))
  for (const { hackathon } of me.going) {
    const teammate = teammateFor(cast, hackathon)
    if (teammate) steps.push({ kind: 'team', hackathon, ...teammate })
  }
  if (!me.said) steps.push({ kind: 'first' })
  return steps.slice(0, 5)
}
