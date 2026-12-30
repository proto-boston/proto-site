// The student home's API (/api/home/*): what each request takes and answers with. The pages under
// /home read it with types only, so zod stays out of the public bundle.

import { z } from 'zod'
import type { Announcement } from './announcements.ts'
import type { Hackathon, ProtoEvent } from './api.ts'
import { YEARS } from './constants.ts'
import { MAJORS } from './majors.ts'
import { APPLICATIONS, LIMITS, DOMAINS, MAX_BRINGS, MAX_SKILLS, PACES, paragraphs, SOCIALS, type Application, type Pace, type Social, type Stage } from './match.ts'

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

/** A name on one site, typed with an @, as a link, or by itself, or empty. */
const handleOn = (hosts: readonly string[], message: string) =>
  line(200).transform((value, ctx) => {
    const link = /^(?:https?:\/\/)?(?:www\.|mobile\.)?([^/\s]+\.[a-z]+)\/([^/?#\s]+)/i.exec(value)
    const name = (link && hosts.includes(link[1].toLowerCase()) ? link[2] : value).replace(/^@/, '')
    if (/^[\w.]{0,30}$/.test(name)) return name
    ctx.addIssue({ code: 'custom', message })
    return z.NEVER
  })

/** What a draft may hold: any of it can be empty, and none of it too long or made up. */
const draftFields = {
  name: line(60),
  year: z.enum(['', ...YEARS], 'Pick one from the list.'),
  major: z.string().refine((major) => major === '' || MAJORS.includes(major), 'Pick one from the list.'),
  pronouns: line(30),
  bio: prose(LIMITS.bio),
  skills: z
    .array(line(LIMITS.skill))
    .max(MAX_SKILLS, `Up to ${MAX_SKILLS}`)
    .transform((skills) => unique(skills.filter(Boolean))),
  brings: z.array(z.enum(DOMAINS)).max(MAX_BRINGS, `Pick up to ${MAX_BRINGS}`).transform(unique),
  hopes: prose(LIMITS.hopes),
  discord: line(40),
  instagram: handleOn(['instagram.com'], 'Not an Instagram username'),
  x: handleOn(['x.com', 'twitter.com'], 'Not an X username'),
  linkedin: linkTo('linkedin.com', 'Not a LinkedIn link'),
  github: linkTo('github.com', 'Not a GitHub link'),
}
export const studentDraftInput = z.object(draftFields)

/** What a profile needs before others see it, on top of a headshot, which is saved by itself (worker/routes/home.ts). */
export const studentProfileInput = z.object({
  ...draftFields,
  name: required(60),
  year: z.enum(YEARS, 'Pick one from the list.'),
  major: z.string().refine((major) => MAJORS.includes(major), 'Pick one from the list.'),
  bio: draftFields.bio.pipe(z.string().min(1, 'Say a little about yourself')),
  skills: draftFields.skills.pipe(z.array(z.string()).min(1, 'Name at least one')),
  brings: draftFields.brings.pipe(z.array(z.enum(DOMAINS)).min(1, 'Pick at least one')),
})
export type StudentProfileInput = z.input<typeof studentProfileInput>
/** Whether to put it up for others too. One that's up already is always held to what that needs. */
export const publishInput = z.object({ publish: z.boolean() })

/** Something they've made, and where to see it. Its picture goes with it, if there is one. */
export const projectInput = z.object({
  title: required(LIMITS.title),
  link: required(300).transform((value, ctx) => {
    try {
      const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`)
      if (['https:', 'http:'].includes(url.protocol) && url.hostname.includes('.')) return url.href
    } catch {
      // Falls through to the message.
    }
    ctx.addIssue({ code: 'custom', message: 'Not a link' })
    return z.NEVER
  }),
})

/** Their Devpost profile, however it's typed. Empty disconnects it. */
export const devpostInput = z.object({ devpost: line(200) })
export const featureInput = z.object({ url: line(300) })
/** A win they add themselves. */
export const awardInput = z.object({ hackathon: required(100), prize: required(80), project: line(LIMITS.title) })
export type AwardInput = z.input<typeof awardInput>
/** How a hackathon went: what they won, a prize to a line, or nothing. */
export const resultInput = z.object({
  prizes: z
    .string()
    .transform((text) => unique(text.split('\n').map((prize) => prize.trim()).filter(Boolean)))
    .pipe(z.array(line(80)).max(5, 'Up to 5')),
  project: line(LIMITS.title),
})

/** How they go at any hackathon. Which ones is said on each (entryInput). */
export const paceInput = z.object({
  pace: z.enum(PACES, 'Pick one'),
  looking: z.number().int().min(0).max(9),
  wants: prose(LIMITS.wants),
})
export type PaceInput = z.input<typeof paceInput>
export const socialInput = z.object({ social: z.enum(SOCIALS) })

/** Going to one hackathon. `looking` null goes by the number on their profile. */
export const entryInput = z.object({ looking: z.number().int().min(0).max(9).nullable(), visible: z.boolean() })
export type EntryInput = z.input<typeof entryInput>

export const applicationInput = z.object({ application: z.enum(APPLICATIONS) })
/** Inviting everyone from an old team who can be: which hackathon that was. */
export const againInput = z.object({ hackathon: z.number().int().positive() })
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

/** Something they've made, on their card. */
export interface Project {
  id: number
  title: string
  /** Empty only for one from before a link was needed. */
  link: string
  /** One they uploaded, or its cover on Devpost. Empty without either. */
  picture: string
  /** Only on your own: Proto hid its picture, so nobody else sees it until it has a new one. */
  hidden?: true
}

/** A prize they won. */
export interface Award {
  id: number
  hackathon: string
  prize: string
  /** The hackathon's icon, or empty. */
  icon: string
  project: string
  /** Where it can be checked: the project on Devpost, or its page here. Empty for one they typed. */
  link: string
  /** yyyy-mm-dd, or empty. */
  day: string
}

/** A hackathon on Devpost, to say where a win was. */
export interface DevpostHackathon {
  name: string
  url: string
  icon: string
  day: string
}

/** What someone says about themselves, the same at every hackathon. */
export interface Profile {
  name: string
  photo: string | null
  year: string
  major: string
  pronouns: string
  bio: string
  /** Up to three, strongest first, in their own words. */
  skills: string[]
  /** What they're into, from DOMAINS (shared/match.ts). */
  brings: string[]
  /** What they hope to get out of Proto. */
  hopes: string
  projects: Project[]
  awards: Award[]
  /** Their Devpost profile's address, or empty. */
  devpost: string
  discord: string
  instagram: string
  x: string
  linkedin: string
  github: string
  pace: Pace
  /** Who they'd like to go with. */
  wants: string
}

/** The signed-in student. Only they see their own email here. */
export interface Student extends Profile {
  id: number
  email: string
  /** How many teammates they want, unless a hackathon has its own number. */
  looking: number
  stage: Stage
  /** Proto hid their headshot. A new one is seen again. */
  photoHidden: boolean
  /** They've been through the second step, and how they finished the third. */
  planned: boolean
  social: Social | ''
  /** Devpost has let us read theirs at least once. */
  devpostRead: boolean
  /** What's on it, to pick from. */
  devpostProjects: { url: string; title: string; picture: string }[]
}

export interface Entry {
  /** How many teammates they want here, and whether that's this hackathon's own number. */
  looking: number
  ownLooking: boolean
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
export interface Person extends Profile {
  id: number
  /** People on their team, them included; 1 without one. */
  teamSize: number
  /** The others on it, leaving out anyone whose card is hidden. */
  teammates: { id: number; name: string; photo: string | null }[]
  /** How many more they, or their team, have room for. */
  room: number
  standing: Standing
}

/** Someone you were on a team with at a hackathon that's over, and where they stand at this one. */
export interface PastTeammate extends Person {
  /** They have a card in this directory. Without one you can still ask them to come. */
  going: boolean
}

/** An old team of yours, less anyone listed under a later one. */
export interface PastTeam {
  hackathon: Pick<Hackathon, 'id' | 'name' | 'starts' | 'ends'>
  people: PastTeammate[]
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
  hackathon: Pick<Hackathon, 'id' | 'name' | 'starts' | 'ends'>
  from: Pick<Person, 'id' | 'name' | 'photo' | 'year' | 'major' | 'pace' | 'brings'>
  /** The day they asked, yyyy-mm-dd. */
  day: string
  note: string
  /** You're going to it already. If not, saying yes puts you down for it. */
  going: boolean
}

/** GET /api/home */
/** A hackathon that's over, to ask how it went. The answer is for the teammates too. */
export interface OpenResult {
  id: number
  name: string
  /** Their team's name there, or empty. */
  team: string
  teammates: string[]
}

export interface HomeData {
  me: Student
  /** Whether the Protoverse shows them to people who haven't signed in. */
  shown: boolean
  /** The latest one they haven't said how it went, or null. */
  result: OpenResult | null
  /** What the board has told them, newest first. */
  announcements: Announcement[]
  requests: IncomingRequest[]
  hackathons: HomeHackathon[]
  events: HomeEvent[]
}

/** A hackathon to switch the directory to. */
export interface HackathonChoice {
  id: number
  name: string
  starts: string
  ends: string
}

/** GET /api/home/hackathons/:slug */
export interface HackathonHomeData {
  me: Student
  hackathon: Hackathon
  /** Every one still to come, soonest first. */
  hackathons: HackathonChoice[]
  entry: Entry | null
  team: Team | null
  /** Everyone in the directory but you. */
  people: Person[]
  /** Your teams from hackathons that are over, latest first. */
  before: PastTeam[]
}
