// What a student says about themselves and a hackathon, and how two of them are matched. Plain
// values and functions, no zod, so the pages can use them; the Worker validates with shared/home.ts.

import { YEARS } from './constants.ts'

/** How hard someone goes at a hackathon: up for anything, or one of three, gentlest first. */
export const PACES = ['any', 'mild', 'medium', 'all-in'] as const
export type Pace = (typeof PACES)[number]

/** What people are into, for a profile and for the directory's filter. */
export const DOMAINS = ['AI', 'Data Science', 'Game Dev', 'Hardware', 'Design/UI', 'Marketing/Business', 'Education', 'Health', 'Climate', 'Finance', 'AR/VR', 'Security', 'Frontend', 'Backend'] as const

/** The ones that are a subject to build for rather than a job on the team. Two people sharing one fit better for it. */
const SUBJECTS: readonly string[] = ['Education', 'Health', 'Climate', 'Finance', 'AR/VR', 'Security'] satisfies (typeof DOMAINS)[number][]

/** Lines to finish, one of which someone can pick to go under their bio. The words are in the pages' copy. */
export const PROMPTS = ['night', 'proud', 'team', 'whiteboard'] as const
export type Prompt = (typeof PROMPTS)[number]

/** Skills in their own words, and picks from DOMAINS. */
export const MAX_SKILLS = 3
export const MAX_BRINGS = 5
/** Things they've made, on their card. */
export const MAX_PROJECTS = 3

/** How many are on their team and how many it's for; without a team it's them and whoever they're after. */
export const teamSpots = (team: { members: number; goal: number } | null, looking: number) => team ?? { members: 1, goal: looking + 1 }

/** The parts of a student's card that matching reads. */
export interface Seeker {
  pace: Pace
  /** What they're into, from DOMAINS. */
  brings: readonly string[]
}

/** Why two people fit, for the directory to say in words. */
export interface Match {
  /** 0 to 100. Only for ordering: people are shown the reasons, never the number. */
  score: number
  samePace: boolean
  /** SUBJECTS both picked. */
  shared: string[]
  /** Jobs on the team they can do and you can't. */
  theyBring: string[]
}

const both = (a: readonly string[], b: readonly string[]) => a.filter((item) => b.includes(item))

/** For one pace apart, two apart, and one of them being up for anything, which goes with everyone nearly as well as the same. */
const PACE_POINTS = { same: 45, any: 36, apart: [45, 17, 0] } as const
const pacePoints = (a: Pace, b: Pace) => {
  if (a === b) return PACE_POINTS.same
  return a === 'any' || b === 'any' ? PACE_POINTS.any : PACE_POINTS.apart[Math.abs(PACES.indexOf(a) - PACES.indexOf(b))]
}

/**
 * How well `them` fits `me`. The pace counts most, since a team split between Mild and All In is the
 * one that falls out at 3 AM. Then whether they can do a job
 * I can't, two being as good as more, then what we're both into. Two people who'd do the same job don't
 * fit better for it, so that isn't counted.
 */
export function matchOf(me: Seeker, them: Seeker): Match {
  const into = (seeker: Seeker) => both(seeker.brings, SUBJECTS)
  const shared = both(into(me), into(them))
  const theyBring = them.brings.filter((item) => !SUBJECTS.includes(item) && !me.brings.includes(item))
  const share = (found: readonly string[], of: number) => (of === 0 ? 0 : found.length / of)
  const score =
    pacePoints(me.pace, them.pace) +
    (35 * Math.min(2, theyBring.length)) / 2 +
    20 * share(shared, Math.min(into(me).length, into(them).length))
  return { score: Math.round(score), samePace: me.pace === them.pace, shared, theyBring }
}

/** What the filters read of someone in the directory. */
export interface Listed {
  name: string
  year: string
  major: string
  bio: string
  /** What they hope to get out of Proto, and who they're looking for. */
  hopes: string
  wants: string
  /** In their own words. */
  skills: readonly string[]
  pace: Pace
  brings: readonly string[]
  /** The people already on it. */
  teammates: readonly { name: string }[]
  /** How many more people they, or their team, have room for. */
  room: number
}

export interface Filters {
  q: string
  pace: string[]
  brings: string[]
  year: string[]
  major: string[]
  /** How many spots their team has left, as text: '1', '2'. */
  room: string[]
}

export const NO_FILTERS: Filters = { q: '', pace: [], brings: [], year: [], major: [], room: [] }
export type FilterKey = keyof Filters

const TESTS: Record<FilterKey, (person: Listed, filters: Filters) => boolean> = {
  q: (person, { q }) => {
    const text = [person.name, person.major, person.year, yearName(person.year), person.bio, person.hopes, person.wants, ...person.skills, ...person.brings, ...person.teammates.map(({ name }) => name)].join(' ').toLowerCase()
    return q.toLowerCase().split(/\s+/).every((word) => text.includes(word))
  },
  pace: (person, { pace }) => pace.length === 0 || pace.includes(person.pace),
  brings: (person, { brings }) => brings.length === 0 || brings.some((item) => person.brings.includes(item)),
  year: (person, { year }) => year.length === 0 || year.includes(person.year),
  major: (person, { major }) => major.length === 0 || major.includes(person.major),
  room: (person, { room }) => room.length === 0 || room.includes(String(person.room)),
}
const KEYS = Object.keys(TESTS) as FilterKey[]

export const isActive = (filters: Filters, key: FilterKey) => {
  const value = filters[key]
  return typeof value === 'string' ? value.trim() !== '' : value.length > 0
}

/** Everyone who passes every filter. Within one filter any pick will do: AI or Backend, not both. */
export const applyFilters = <T extends Listed>(people: readonly T[], filters: Filters, except?: FilterKey): T[] =>
  people.filter((person) => KEYS.every((key) => key === except || TESTS[key](person, filters)))

/**
 * When nobody passes, the one filter to drop that brings the most people back, and how many. Null
 * when no single one is enough (or nothing is set), and the answer is to clear them all.
 */
export function filterToDrop(people: readonly Listed[], filters: Filters): { key: FilterKey; count: number } | null {
  let best: { key: FilterKey; count: number } | null = null
  for (const key of KEYS) {
    if (!isActive(filters, key)) continue
    const count = applyFilters(people, filters, key).length
    if (count > (best?.count ?? 0)) best = { key, count }
  }
  return best
}

/** The most characters each answer takes. The forms count towards them and the server holds to them. */
export const LIMITS = { bio: 200, answer: 240, hopes: 200, skill: 50, wants: 200, title: 60, note: 240, report: 500 } as const

/** A long answer as it's kept and shown: its line breaks stay, with at most one blank line in a row. */
export const paragraphs = (text: string) =>
  text
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

/** The years as students say them. What's saved stays the site's own list (YEARS), which the join form,
    the grants and the portal share. */
const YEAR_NAMES: Partial<Record<string, string>> = {
  'First year': 'Freshman',
  'Second year': 'Sophomore',
  'Third year': 'Junior',
  'Fourth year': 'Senior',
} satisfies Partial<Record<(typeof YEARS)[number], string>>
export const yearName = (year: string) => YEAR_NAMES[year] ?? year

export const SORTS = ['match', 'year', 'major', 'name'] as const
export type Sort = (typeof SORTS)[number]

const yearRank = (year: string) => {
  const index = (YEARS as readonly string[]).indexOf(year)
  return index < 0 ? YEARS.length : index
}

/** The directory in order. People with room come first however it's sorted; ties go by name. */
export function sortPeople<T extends Listed & { match: Match | null }>(people: readonly T[], sort: Sort): T[] {
  const by: Record<Sort, (a: T, b: T) => number> = {
    match: (a, b) => (b.match?.score ?? 0) - (a.match?.score ?? 0),
    year: (a, b) => yearRank(a.year) - yearRank(b.year),
    major: (a, b) => Number(a.major === '') - Number(b.major === '') || a.major.localeCompare(b.major),
    name: () => 0,
  }
  return people.toSorted((a, b) => Number(b.room > 0) - Number(a.room > 0) || by[sort](a, b) || a.name.localeCompare(b.name))
}

/** The nights Proto runs just before a hackathon, and how long before it one still counts. */
const PREP_KINDS = ['Prep night', 'Build night']
const PREP_DAYS = 8

/**
 * The night to plan one hackathon at: a prep night that names it, or else the last prep or build
 * night in the week before it starts (the Thursday, as a rule).
 */
export function prepNightFor<T extends { kind: string; title: string; date: string }>(hackathon: { name: string; starts: string }, events: readonly T[]): T | null {
  const start = Date.parse(`${hackathon.starts}T00:00:00Z`)
  const before = events
    .filter((event) => PREP_KINDS.includes(event.kind) && event.date <= hackathon.starts)
    .toSorted((a, b) => b.date.localeCompare(a.date) || PREP_KINDS.indexOf(a.kind) - PREP_KINDS.indexOf(b.kind))
  const named = before.find((event) => event.kind === 'Prep night' && event.title.toLowerCase().includes(hackathon.name.toLowerCase()))
  return named ?? before.find((event) => start - Date.parse(`${event.date}T00:00:00Z`) <= PREP_DAYS * 86_400_000) ?? null
}

/** A sponsor's line from the portal, "Anthropic: Best use of Claude", as its name and what's on offer. */
export function sponsorOf(line: string): { name: string; offer: string } {
  const colon = line.indexOf(':')
  return colon < 0 ? { name: line.trim(), offer: '' } : { name: line.slice(0, colon).trim(), offer: line.slice(colon + 1).trim() }
}

/** Where someone's own application to a hackathon stands: not sent, sent, then what they heard back. */
export const APPLICATIONS = ['', 'sent', 'accepted', 'rejected'] as const
export type Application = (typeof APPLICATIONS)[number]

/** The steps of setting up an account, in order. */
export const SETUP_STEPS = ['profile', 'hackathons', 'social'] as const
export type SetupStep = (typeof SETUP_STEPS)[number]

/** How they finished the last one, if they have. */
export const SOCIALS = ['joined', 'already', 'skipped'] as const
export type Social = (typeof SOCIALS)[number]

/** What can be wrong with someone's card, for a report. */
export const REPORT_REASONS = ['fake', 'offensive', 'harassment', 'spam', 'other'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]

/** Where a profile stands: nothing saved, saved but only theirs to see, seen by others, or taken down by Proto. */
export type Stage = 'new' | 'draft' | 'published' | 'down'

/** What's left of setting up. */
export const setupLeft = (me: { stage: Stage; planned: boolean; social: Social | '' }): SetupStep[] =>
  SETUP_STEPS.filter((step) => !{ profile: me.stage === 'published', hackathons: me.planned, social: me.social !== '' }[step])
