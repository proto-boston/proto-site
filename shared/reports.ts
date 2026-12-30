// Reports about a student's card: what a student sends, and what the portal lists.

import { z } from 'zod'
import type { Profile } from './home.ts'
import { LIMITS, paragraphs, REPORT_REASONS, type ReportReason } from './match.ts'

export const reportInput = z.object({
  reason: z.enum(REPORT_REASONS, 'Pick one'),
  note: z.string().transform(paragraphs).pipe(z.string().max(LIMITS.report, `Keep it under ${LIMITS.report} characters`)),
})
export type ReportInput = z.input<typeof reportInput>

/** A picture as the portal shows it, hidden or not. */
export interface ReportedPicture {
  picture: string
  hidden: boolean
}

export interface StudentReport {
  id: number
  reason: ReportReason
  note: string
  /** The day it was sent, in Boston. */
  day: string
  /** Null once they've deleted their account. */
  reporter: { name: string; email: string } | null
  /** Who dealt with it, or null while it's open. */
  closedBy: string | null
  student: Pick<Profile, 'name' | 'pronouns' | 'bio' | 'hopes' | 'wants' | 'skills' | 'discord' | 'instagram' | 'x' | 'linkedin' | 'github' | 'devpost'> & {
    id: number
    email: string
    down: boolean
    photo: ReportedPicture | null
    /** `picture` is empty for one without. */
    projects: (ReportedPicture & { id: number; title: string; link: string })[]
    /** The wins on it, a line each. */
    awards: string[]
  }
}

/** Whether the profile is down, or its headshot hidden. */
export const profileModeration = z.object({ down: z.boolean(), photoHidden: z.boolean() }).partial()
export const pictureModeration = z.object({ hidden: z.boolean() })
export const reportPatch = z.object({ closed: z.boolean() })

/** A Protoverse post or reply that's been reported, or something said out loud there, with every report on it. */
export interface VerseReport {
  what: 'post' | 'reply' | 'speech'
  /** The post's or reply's own id, or the kept copy's. */
  id: number
  text: string
  drawing: string | null
  author: { id: number; name: string; email: string; muted: boolean }
  /** Enough reports to hide it, and the board hasn't looked. */
  hidden: boolean
  removed: boolean
  /** Its author took it down. */
  deleted: boolean
  /** Who dealt with it, or null while a report is open. */
  closedBy: string | null
  /** Newest first. */
  reports: Pick<StudentReport, 'id' | 'reason' | 'note' | 'day' | 'reporter'>[]
}

/** Remove it, or keep it: keeping also brings back one that was hidden or removed. Both close its reports, which is all there is to do about speech. */
export const verseModeration = z.object({ removed: z.boolean() })
/** Whether the board has stopped them posting. */
export const postingPatch = z.object({ muted: z.boolean() })
