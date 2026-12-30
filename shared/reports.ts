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
