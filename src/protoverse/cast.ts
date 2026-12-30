// Who's in the Protoverse and how they can stand together. The server sends students, projects and
// posts by their ids; the crowd knows people by their place in a list. This turns one into the
// other, and works out what each place is for: who comes when you step onto it, how they sort
// themselves, and what you could usefully do there (.plans/protoverse-spec.md, section 4).

import { projectKey } from '../../shared/live.ts'
import type { Verse, VersePerson, VersePost, VerseTeam } from '../../shared/protoverse.ts'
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
  /** How many people have upvoted it, and how many of them this week. */
  likes: number
  rising: number
  /** How much is going on round it this week, from 0 to 3, which is how much of a show the place puts on for it. */
  heat: Heat
  bright: boolean
  liked: boolean
  /** What its people are into, the one most of them share first. */
  topics: string[]
}

export type Heat = 0 | 1 | 2 | 3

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
/** A place you can step onto, or what someone searched for. */
export type Place = { by: By; key: string } | { by: 'search'; key: string }

export type Role = 'project' | 'question' | 'building' | 'open' | 'team' | 'looking' | 'found' | 'rest'
export interface RoomGroup extends Group {
  role: Role
  /** The question it stands round, or the team it is. */
  about?: number
}

export const OPEN = 'open'
/** Questions with a place of their own at once. More than this and nobody would read them. */
const QUESTIONS = 6
/** The most people who stand in one circle. The rest of them walk about near it. */
const GATHERED = 8
/** How many somebody searched for stand together. More than this and they'd only be a crowd. */
const FOUND = 12

/** This week's upvotes and twice its comments, which take more doing, for each step of heat. */
const HEATS = [5, 10, 20]
/** The most projects that are hot at once, and the most that are as hot as it gets. More, and it would mean nothing. */
const HOT = 6
const HOTTEST = 2
const WEEK = 7 * 24 * 60 * 60 * 1000

const byCount = (items: readonly string[]) => {
  const counts = new Map<string, number>()
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1)
  return [...counts].toSorted((a, b) => b[1] - a[1]).map(([item]) => item)
}

/** `order` keeps everyone where they were in the list when new posts are read. Someone new goes at the end, and the crowd takes them in when it's next made. */
export function castOf(verse: Verse, order?: readonly number[], now = Date.now()): Cast {
  const known = new Map(verse.people.map((person) => [person.id, person]))
  const listed = order ? order.flatMap((id) => known.get(id) ?? []) : verse.people
  const at = new Map(listed.map((person, index) => [person.id, index]))
  const posts = verse.posts.filter((post) => at.has(post.person))
  const made = new Map<string, Made>()
  for (const project of verse.projects) {
    const person = at.get(project.person)
    if (person === undefined) continue
    const key = projectKey(project)
    const one = made.get(key) ?? { key, title: project.title, link: project.link, picture: '', ids: [], people: [], likes: 0, rising: 0, heat: 0, bright: false, liked: false, topics: [] }
    made.set(key, one)
    one.picture ||= project.picture
    one.ids.push(project.id)
    if (!one.people.includes(person)) one.people.push(person)
    // On two teammates' cards, an upvote is on both.
    one.likes = Math.max(one.likes, project.likes)
    one.rising = Math.max(one.rising, project.rising)
    one.bright ||= project.bright
    one.liked ||= project.liked
  }
  const all = [...made.values()]
  for (const one of all) one.topics = byCount(one.people.flatMap((person) => listed[person].interests))
  // What's gaining, and not what gained long ago: everyone's work gets its turn.
  const recent = ({ at: when }: { at: string }) => now - Date.parse(when) < WEEK
  const said = (one: Made) => posts.reduce((sum, post) => sum + (post.project !== null && one.ids.includes(post.project) ? Number(recent(post)) + post.replies.filter(recent).length : 0), 0)
  const scores = all.map((one) => ({ one, score: one.rising + said(one) * 2 })).toSorted((a, b) => b.score - a.score)
  for (const [rank, { one, score }] of scores.slice(0, HOT).entries()) one.heat = Math.min(HEATS.filter((least) => score >= least).length, rank < HOTTEST ? 3 : 2) as Heat
  const people = listed.map((person, index): Member => {
    const theirs = posts.filter((post) => post.person === person.id)
    return { ...person, said: theirs[0] ?? null, asking: theirs.find((post) => post.kind === 'help' && !post.solved) ?? null, making: all.flatMap((one, place) => (one.people.includes(index) ? [place] : [])) }
  })
  return { people, made: all, posts, hackathons: verse.hackathons, teams: verse.teams, at, mine: verse.me?.can ? (at.get(verse.me.id) ?? -1) : -1 }
}

/** How much has been said about a project: every post and every answer to one. */
export function talkOf(cast: Cast, made: Made): number {
  return cast.posts.reduce((sum, post) => sum + (post.project !== null && made.ids.includes(post.project) ? 1 + post.replies.length : 0), 0)
}

/** The next hackathon that anyone here is going to, or the next there is. */
export function readyFor({ hackathons, people }: Cast, now: number): Cast['hackathons'][number] | undefined {
  const day = new Date(now)
  const today = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
  const ahead = hackathons.filter(({ starts }) => starts >= today).toSorted((a, b) => a.starts.localeCompare(b.starts))
  return ahead.find(({ id }) => people.some(({ going }) => going.some(({ hackathon }) => hackathon === id))) ?? ahead[0]
}

/** Whether a project brings people together: more than one of them makes it, or plenty like it or are talking about it. Anyone else carries theirs about with them. */
export const gathers = (made: Made) => made.people.length > 1 || made.bright || made.heat > 0

/**
 * Everyone, one way or another. People stand together only for a reason: they make the same project,
 * or one that plenty of people like; they've asked or answered something about the same subject; they
 * go to a hackathon as a team. The rest walk about, near what they belong to when there is one.
 */
export function groupsBy(cast: Cast, by: By): RoomGroup[] {
  const { people, made, hackathons, posts, at } = cast
  const role: Role = by === 'projects' ? 'project' : by === 'interests' ? 'building' : 'looking'
  /** Who has a hand in an open question on each subject. */
  const asked = new Map<string, Set<number>>()
  if (by === 'interests') {
    for (const post of posts) {
      if (post.kind !== 'help' || post.solved) continue
      for (const topic of post.topics) asked.set(topic, new Set([...(asked.get(topic) ?? []), ...[post.person, ...post.replies.map((reply) => reply.person)].flatMap((id) => at.get(id) ?? [])]))
    }
  }
  const stands = (person: number, key: string) =>
    by === 'projects' || (by === 'hackathons' ? people[person].going.some(({ hackathon, team }) => String(hackathon) === key && team !== null) : (asked.get(key)?.has(person) ?? false) || people[person].making.some((place) => gathers(made[place]) && made[place].topics[0] === key))
  const keysOf = {
    // Someone with several stands with the one the most people share, then their first.
    projects: (person: Member) => person.making.filter((place) => gathers(made[place])).toSorted((a, b) => made[b].people.length - made[a].people.length).slice(0, 1).map((place) => made[place].key),
    interests: (person: Member) => person.interests,
    hackathons: (person: Member) => person.going.map(({ hackathon }) => String(hackathon)),
  }[by]
  const labelOf = (key: string) => (by === 'projects' ? made.find((one) => one.key === key)?.title : by === 'hackathons' ? hackathons.find(({ id }) => String(id) === key)?.name : key) ?? ''
  return share(people.length, (person) => keysOf(people[person]), OPEN).map((group): RoomGroup => {
    if (group.key === OPEN) return { ...group, label: '', role: 'open', loose: true }
    const standing = group.people.filter((person) => stands(person, group.key)).slice(0, GATHERED)
    return { ...group, people: standing, round: group.people.filter((person) => !standing.includes(person)), label: labelOf(group.key), role, heat: by === 'projects' ? made.find((one) => one.key === group.key)?.heat : 0 }
  })
}

/** The projects that came last, the newest first. */
export const newest = (cast: Cast, count: number): Made[] => cast.made.toSorted((a, b) => Math.max(...b.ids) - Math.max(...a.ids)).slice(0, count)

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
  gave: string
  /** A team that hasn't picked a name, by the first name of someone on it. */
  team: (name: string) => string
}

/** Who comes when you ask about one thing, and how they sort themselves. Those it's about walk in the middle of the field, and everyone else further out, dimmed. */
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
    // Those with the most to show for it stand together, and the others who are into it walk about near them.
    add({ key: 'building', label: names.building, role: 'building' }, here.filter((person) => people[person].making.length > 0).toSorted((a, b) => Number(people[b].making.some((one) => gathers(made[one]))) - Number(people[a].making.some((one) => gathers(made[one])))).slice(0, GATHERED))
    add({ key: OPEN, label: '', role: 'open', loose: true }, here)
  } else if (place.by === 'hackathons') {
    const id = Number(place.key)
    const here = everyone.filter((person) => people[person].going.some(({ hackathon }) => hackathon === id))
    // Teams with room first: they're the ones there's something to do about.
    for (const team of teams.filter(({ hackathon }) => hackathon === id).toSorted((a, b) => Number(b.room > 0) - Number(a.room > 0))) {
      add({ key: `team-${team.id}`, label: team.name || names.team(people[at.get(team.people[0]) ?? -1]?.name.split(' ')[0] ?? ''), role: 'team', about: team.id, spots: Math.max(0, team.room) }, team.people.flatMap((person) => at.get(person) ?? []))
    }
    add({ key: 'looking', label: '', role: 'looking', loose: true }, here)
  } else if (place.by === 'projects') {
    const one = made.findIndex(({ key }) => key === place.key)
    if (one >= 0) {
      const ids = new Set(made[one].ids)
      add({ key: made[one].key, label: made[one].title, role: 'project' }, made[one].people)
      add({ key: 'gave', label: names.gave, role: 'open' }, posts.filter((post) => post.project !== null && ids.has(post.project)).flatMap((post) => post.replies.flatMap((reply) => at.get(reply.person) ?? [])))
    } else add({ key: OPEN, label: '', role: 'open', loose: true }, everyone.filter((person) => people[person].making.length === 0))
  } else {
    const found = everyone.filter((person) => matches(cast, person, place.key))
    add({ key: 'found', label: place.key, role: 'found' }, found.slice(0, FOUND))
    add({ key: OPEN, label: '', role: 'open', loose: true }, found)
  }
  add({ key: 'rest', label: '', role: 'rest', loose: true, dim: true }, everyone)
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

/** The one thing a place suggests, or null when you're only looking. */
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
