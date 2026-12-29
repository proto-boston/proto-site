// Announcements: what the board writes in the portal, and what a student gets on their home. The pages
// take types only from here, so zod stays out of the public bundle.

import { z } from 'zod'

/** The site's own page or picture (/hackathons), or a whole address with http or https. */
const address = (message: string) =>
  z
    .string()
    .trim()
    .max(500, 'Keep it under 500 characters')
    .refine((value) => {
      if (!value || /^\/(?![/\\])\S*$/.test(value)) return true
      try {
        return /^https?:\/\/\S+$/i.test(value) && new URL(value).hostname.includes('.')
      } catch {
        return false
      }
    }, message)

export const announcementInput = z.object({
  title: z.string().trim().min(1, 'Required').max(100, 'Keep it under 100 characters'),
  body: z.string().trim().min(1, 'Required').max(2000, 'Keep it under 2,000 characters'),
  picture: address('Upload a picture, or paste its whole address'),
  link: address('Not a link'),
  hackathonId: z.number().int().positive().nullable(),
  ends: z.union([z.literal(''), z.iso.date('Pick a day')]),
})
export type AnnouncementInput = z.input<typeof announcementInput>
/** Posting one. `email` also sends it to everyone it's for. */
export const announcementPost = announcementInput.extend({ email: z.boolean() })

/** One in a student's mail. */
export interface Announcement {
  id: number
  title: string
  body: string
  picture: string
  link: string
  /** The hackathon it's about, when it's only for the people going. */
  hackathon: string | null
  ends: string
  /** The day it was posted, in Boston. */
  day: string
  read: boolean
}

/** One in the portal's list. */
export interface PostedAnnouncement extends Omit<Announcement, 'read'> {
  hackathonId: number | null
  /** How many people it's for, how many have read it, and how many it was emailed to, if it was. */
  students: number
  reads: number
  emailed: number | null
  createdBy: string
}

/** GET /api/admin/announcements */
export interface AnnouncementList {
  items: PostedAnnouncement[]
  /** Hackathons still to come, to post to. */
  hackathons: { id: number; name: string }[]
}

/** Who a new one would reach: on the site, and by email. Some have turned the emails off. */
export interface AnnouncementAudience {
  students: number
  emails: number
}

export const readInput = z.object({ ids: z.array(z.number().int().positive()).max(100) })
