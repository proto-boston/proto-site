// The student home's API (/api/home/*): what each request takes and answers with. The pages under
// /home read it with types only, so zod stays out of the public bundle.

import { z } from 'zod'
import type { Hackathon, ProtoEvent } from './api.ts'
import { YEARS } from './constants.ts'
import { MAJORS } from './majors.ts'
import { APPLICATIONS, GOALS, LIMITS, DOMAINS, MAX_BRINGS, MAX_SKILLS, paragraphs, PROMPTS, type Application, type Goal, type Prompt } from './match.ts'

const line = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`)
const prose = (max: number) => z.string().transform(paragraphs).pipe(line(max))
const required = (max: number) => line(max).min(1, 'Required')
const unique = <T extends string>(values: T[]) => [...new Set(values)]

/** A link to one site, typed with or without https://, or empty. Only that site's addresses pass. */
const linkTo = (host: string, message: string) =>
  line(200).transform((value, ctx) => {
    if (!value) return ''
    try {
      const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`)
      const name = url.hostname.toLowerCase()
      if ((name === host || name.endsWith(`.${host}`)) && url.pathname.length > 1) return `https://${name}${url.pathname}`
    } catch {
      // Falls through to the message.
    }
    ctx.addIssue({ code: 'custom', message })
    return z.NEVER
  })

export const studentProfileInput = z.object({
  name: required(60),
  year: z.enum(YEARS, 'Pick one from the list.'),
  major: z.string().refine((major) => MAJORS.includes(major), 'Pick one from the list.'),
  pronouns: line(30),
  bio: prose(LIMITS.bio),
  icebreaker: z.enum(['', ...PROMPTS], 'Pick one from the list.'),
  answer: prose(LIMITS.answer),
  skills: z
    .array(line(LIMITS.skill))
    .max(MAX_SKILLS, `Up to ${MAX_SKILLS}`)
    .transform((skills) => unique(skills.filter(Boolean))),
  brings: z.array(z.enum(DOMAINS)).min(1, 'Pick at least one').max(MAX_BRINGS, `Pick up to ${MAX_BRINGS}`).transform(unique),
  discord: line(40),
  linkedin: linkTo('linkedin.com', 'Not a LinkedIn link'),
  github: linkTo('github.com', 'Not a GitHub link'),
  showPhoto: z.boolean(),
})
export type StudentProfileInput = z.input<typeof studentProfileInput>

export const entryInput = z.object({
  goal: z.enum(GOALS, 'Pick one'),
  building: prose(LIMITS.building),
  why: prose(LIMITS.why),
  wants: prose(LIMITS.wants),
  looking: z.number().int().min(0).max(9),
  visible: z.boolean(),
})
export type EntryInput = z.input<typeof entryInput>

export const applicationInput = z.object({ application: z.enum(APPLICATIONS) })
export const requestInput = z.object({ to: z.number().int().positive(), note: prose(LIMITS.note) })
export const planInput = z.object({
  name: line(60),
  idea: line(1200),
  prizes: z.array(line(80)).max(12).transform(unique),
  sizeGoal: z.number().int().min(2).max(10),
})
export type PlanInput = z.input<typeof planInput>
export const partInput = z.object({ part: line(80) })
export const confirmInput = z.object({ confirmed: z.boolean() })
export const removeInput = z.object({ student: z.number().int().positive() })
export const taskInput = z.object({ text: required(140), owner: z.number().int().positive().nullable() })
export const taskPatch = z.object({ done: z.boolean(), owner: z.number().int().positive().nullable() }).partial()

/** The signed-in student. Only they see their own email here. */
export interface Student {
  id: number
  email: string
  name: string
  /** The photo they uploaded, else their Google one, whether or not they show it. */
  avatarUrl: string | null
  /** It's one they uploaded. */
  uploadedPhoto: boolean
  showPhoto: boolean
  year: string
  major: string
  pronouns: string
  bio: string
  /** The line they picked to finish, if they did, and how they finished it. */
  icebreaker: Prompt | ''
  answer: string
  /** Up to three, in their own words. */
  skills: string[]
  /** What they have experience in, from DOMAINS (shared/match.ts). */
  brings: string[]
  discord: string
  linkedin: string
  github: string
  /** They've filled in what a card needs: year, major and some experience. */
  ready: boolean
}

export interface Entry {
  goal: Goal
  building: string
  /** Why they're going, and who they'd like to go with, in their own words. */
  why: string
  wants: string
  looking: number
  visible: boolean
  application: Application
}

/** Where you stand with someone in the directory. */
export type Standing =
  | { state: 'none' }
  | { state: 'teammate' }
  /** You asked them. */
  | { state: 'sent'; requestId: number }
  /** They asked you. */
  | { state: 'received'; requestId: number; note: string }
  /** You asked and they said not this time. */
  | { state: 'declined' }

/** Someone in a hackathon's directory. Never carries an email: only teammates see that. */
export interface Person {
  id: number
  name: string
  photo: string | null
  year: string
  major: string
  pronouns: string
  bio: string
  icebreaker: Prompt | ''
  answer: string
  skills: string[]
  brings: string[]
  discord: string
  linkedin: string
  github: string
  goal: Goal
  building: string
  why: string
  wants: string
  /** People on their team, them included; 1 without one. */
  teamSize: number
  /** The others on it by name, leaving out anyone whose card is hidden. */
  teammates: string[]
  /** How many more they, or their team, have room for. */
  room: number
  standing: Standing
}

export interface Teammate {
  id: number
  name: string
  photo: string | null
  email: string
  discord: string
  brings: string[]
  part: string
  confirmed: boolean
}

export interface TeamTask {
  id: number
  text: string
  owner: number | null
  done: boolean
}

export interface Team {
  id: number
  name: string
  idea: string
  prizes: string[]
  sizeGoal: number
  members: Teammate[]
  tasks: TeamTask[]
}

/** An event on the student home, with whether they've RSVP'd on the site. */
export type HomeEvent = Pick<ProtoEvent, 'id' | 'kind' | 'title' | 'date' | 'time' | 'place' | 'text' | 'registerUrl' | 'photo' | 'agenda' | 'placeholder'> & { going: boolean }

/** One hackathon on the student home's list. */
export interface HomeHackathon {
  hackathon: Hackathon
  /** People in its directory, and how many of them still have room. */
  people: number
  looking: number
  entry: Entry | null
  team: { name: string; members: Pick<Teammate, 'id' | 'name' | 'photo' | 'brings'>[]; confirmed: number; sizeGoal: number } | null
  prep: HomeEvent | null
}

export interface IncomingRequest {
  id: number
  hackathon: Pick<Hackathon, 'id' | 'name'>
  from: { id: number; name: string; photo: string | null; year: string; major: string; goal: Goal | null }
  note: string
}

/** GET /api/home */
export interface HomeData {
  me: Student
  requests: IncomingRequest[]
  hackathons: HomeHackathon[]
  events: HomeEvent[]
}

/** A hackathon they have a card for, as the sidebar lists it on every page. */
export interface GoingTo {
  id: number
  name: string
  application: Application
  prep: HomeEvent | null
  team: { members: number; goal: number }
}

/** GET /api/home/hackathons/:slug */
export interface HackathonHomeData {
  me: Student
  hackathon: Hackathon
  prep: HomeEvent | null
  /** The hackathons they have a card for, soonest first, for the sidebar. */
  mine: GoingTo[]
  entry: Entry | null
  team: Team | null
  /** Everyone in the directory but you. */
  people: Person[]
}
