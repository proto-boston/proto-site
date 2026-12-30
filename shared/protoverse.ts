// The Protoverse's API: who's in the world, what they've posted, and what each request takes. The
// page reads it with types only, so zod stays out of the public bundle.

import { z } from 'zod'
import { DOMAINS, paragraphs } from './match.ts'
import { DRAWING } from './protoverseInks.ts'

export const POST_KINDS = ['update', 'help', 'drawing', 'talk'] as const
export type PostKind = (typeof POST_KINDS)[number]
export const POST_MAX = 280
export const REPLY_MAX = 280
/** Reports from this many different students hide something until the board looks. */
export const HIDE_AT = 3
export { DRAWING, SAY_MAX } from './protoverseInks.ts'

/** A drawing as it's sent and kept: one digit a square, row by row. */
const drawing = z.string().regex(new RegExp(`^[0-${DRAWING.inks - 1}]{${DRAWING.w * DRAWING.h}}$`), 'That drawing didn’t come through.')
const words = (max: number) => z.string().transform(paragraphs).pipe(z.string().max(max, `Keep it under ${max} characters`))

export const postInput = z
  .object({
    kind: z.enum(POST_KINDS),
    text: words(POST_MAX),
    /** A project, by its id. An update is about one of their own; open talk can be about anybody's, which is how feedback is given. */
    project: z.number().int().positive().nullable(),
    /** What it's about, which is how a question finds the people who'd know. */
    topics: z.array(z.enum(DOMAINS)).max(3, 'Pick up to 3'),
    drawing: drawing.nullable(),
  })
  .superRefine((post, ctx) => {
    if (post.kind === 'drawing' ? !post.drawing : !post.text) ctx.addIssue({ code: 'custom', path: [post.kind === 'drawing' ? 'drawing' : 'text'], message: post.kind === 'drawing' ? 'Draw something first' : 'Write something first' })
    if (post.kind === 'update' && post.project === null) ctx.addIssue({ code: 'custom', path: ['project'], message: 'Pick the project it’s about' })
    if (post.kind === 'help' && post.topics.length === 0) ctx.addIssue({ code: 'custom', path: ['topics'], message: 'Pick what it’s about, so the right people see it' })
  })
export type PostInput = z.infer<typeof postInput>
export const replyInput = z.object({ text: words(REPLY_MAX).pipe(z.string().min(1, 'Write something first')) })
/** Whether a question's been answered, and by whom, one of the people who replied. */
export const solvedInput = z.object({ solved: z.boolean(), helper: z.number().int().positive().nullable() })
export const likeInput = z.object({ liked: z.boolean() })
export const publicInput = z.object({ public: z.boolean() })

/** Someone's person: which of the lists in src/protoverse/figure.ts each part comes from, by place. The page takes what's past a list's end from its start. */
const pick = z.number().int().min(0).max(63)
export const lookInput = z.object({ hair: pick, outfit: pick, skin: pick, locks: pick, top: pick, trim: pick, legs: pick, shoes: pick })
export type Look = z.infer<typeof lookInput>

export interface VersePerson {
  id: number
  /** Their first name for a visitor, and the whole of it for a signed-in student. */
  name: string
  /** Null until they change it: the page makes one up from their id. */
  look: Look | null
  interests: string[]
  /** Hackathons they're going to that aren't over, by id, and whether they still want a teammate at each. */
  going: { hackathon: number; team: number | null; open: boolean }[]
  /** Signed in only. */
  skills: string[]
}

export interface VerseProject {
  id: number
  title: string
  link: string
  /** Its picture's address, or empty. */
  picture: string
  /** Who has it on their card. */
  person: number
  /** How many people have upvoted it. */
  likes: number
  /** How many of them in the last seven days. */
  rising: number
  /** Enough of them for people to gather round it. */
  bright: boolean
  /** Whether you do. */
  liked: boolean
}

export interface VerseReply {
  id: number
  person: number
  text: string
  /** When, as an ISO time. */
  at: string
}

export interface VersePost {
  id: number
  person: number
  kind: PostKind
  text: string
  topics: string[]
  project: number | null
  drawing: string | null
  at: string
  replies: VerseReply[]
  solved: boolean
  /** Who they thanked for it. */
  helper: number | null
}

export interface VerseTeam {
  id: number
  hackathon: number
  name: string
  people: number[]
  /** How many more they want. */
  room: number
}

export interface Verse {
  /**
   * Null for a visitor. `can` is false for a draft, or for someone the board has stopped posting (`stopped`):
   * they can look but not take part. `asked` is everyone they've asked to team up who hasn't answered.
   */
  me: { id: number; can: boolean; stopped: boolean; public: boolean; asked: { hackathon: number; person: number }[] } | null
  people: VersePerson[]
  projects: VerseProject[]
  /** Newest first, up to 100, and the one that was asked for however old it is. */
  posts: VersePost[]
  hackathons: { id: number; name: string; starts: string; ends: string }[]
  /**
   * The next one anybody here is going to, or the next there is, for everyone to see. How many are going
   * and how many of them have applied are only numbers, and null for a visitor when they're so small
   * that they'd say who.
   */
  departure: { id: number; name: string; starts: string; going: number | null; applied: number | null } | null
  /** Signed in only: which team is whose is not for visitors. */
  teams: VerseTeam[]
}

/** For the inbox: someone answered your post, thanked you, or said something about your project. */
export interface VerseNews {
  id: number
  kind: 'reply' | 'thanks' | 'feedback'
  post: number
  /** Whether that post asked for help, so a reply to it is an answer. */
  question: boolean
  person: { id: number; name: string; photo: string | null }
  text: string
  day: string
  read: boolean
}
