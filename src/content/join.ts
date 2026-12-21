// The sign-up at the foot of About. The field, year, track and skill options are shared with the API
// (shared/constants.ts); what each track is for comes from the landing's TRACKS, so the two never
// disagree.

import type { Link } from './types'

/** The picture beside the sign-up: the landing's lines say the rest. */
export const JOIN_PIECE = {
  /** Under the picture once every answer is in, before it's sent. */
  ready: "It's ready. Send it in.",
} as const

export const JOIN_FORM = {
  name: { label: 'Name', placeholder: 'Your name' },
  /** Any email: school, work or personal. */
  email: { label: 'Email', placeholder: 'you@example.com' },
  /** Optional: anyone can join, at a school or not. */
  school: { label: 'School', note: "Leave it blank if you're not at one.", placeholder: 'BU, Northeastern, MIT, or none' },
  field: 'Field',
  year: 'Year',
  /** The track question: where someone is with what they're making, as the landing asks it. */
  track: 'Where you are',
  /** Under the tracks, for "Not sure yet". */
  notSure: 'Pick any. You can move whenever you like.',
  /** The role question: code is one answer of several, so nobody reads the form as engineers only. */
  skill: 'What you bring',
  submit: 'Join Proto',
  /** Optional, the last row: a line about what they're making, if anything. */
  building: { label: 'What you’re building', note: "Optional. Leave it blank if you don't have an idea yet.", placeholder: 'An app, a product, a business, nothing yet' },
  privacy: 'We use this to email you about build nights, trips and events.',
} as const

export const JOIN_THANKS: { title: string; text: (firstName: string) => string; link: Link } = {
  title: "You're in.",
  text: (firstName) => `Thanks for joining${firstName ? `, ${firstName}` : ''}. We'll email you before the next build night.`,
  link: { label: "See what's on", href: '/events' },
}


