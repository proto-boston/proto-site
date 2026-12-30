// Talent Scouting: the contract between the portal's Scouting pages and the Worker. Stage names,
// labels, inputs (checked again by the Worker) and the shapes it answers with.
//
// Everything lives under /api/admin/scouting. Who may see or do what is decided in
// worker/lib/scouting/access.ts; the defaults leadership can change are at the end of this file.

import { z } from 'zod'
import { FIELDS, type Field } from './checkinFile.ts'

// ---- Stages, statuses and their labels ---------------------------------------------------------

export const TRACK_KINDS = ['builder', 'prospect'] as const
export type TrackKind = (typeof TRACK_KINDS)[number]

export const BUILDER_STAGES = ['discovered', 'contacted', 'conversation', 'invited', 'engaged'] as const
export const PROSPECT_STAGES = ['identified', 'researching', 'conversation', 'opportunity_identified', 'referral_review', 'connected'] as const
export const CAMPUS_STAGES = ['identified', 'contacted', 'talking', 'introductions_pending', 'connected'] as const
export const STAGES = { builder: BUILDER_STAGES, prospect: PROSPECT_STAGES, campus: CAMPUS_STAGES } as const

export const STAGE_LABELS: Record<string, string> = {
  discovered: 'Discovered',
  contacted: 'Contacted',
  conversation: 'Conversation',
  invited: 'Invited',
  engaged: 'Engaged',
  identified: 'Identified',
  researching: 'Researching',
  opportunity_identified: 'Opportunity identified',
  referral_review: 'Referral review',
  connected: 'Connected',
  talking: 'Talking',
  introductions_pending: 'Introductions pending',
  closed: 'Closed',
}

export const CLOSE_REASONS = ['declined', 'inactive', 'completed', 'other'] as const
export const CLOSE_REASON_LABELS: Record<(typeof CLOSE_REASONS)[number], string> = {
  declined: 'They declined',
  inactive: 'Went quiet',
  completed: 'Finished',
  other: 'Something else',
}

export const ENGAGEMENT_STATUSES = ['invited', 'registered', 'attended', 'no_show', 'declined', 'cancelled'] as const
export type EngagementStatus = (typeof ENGAGEMENT_STATUSES)[number]
export const ENGAGEMENT_LABELS: Record<EngagementStatus, string> = {
  invited: 'Invited',
  registered: 'RSVP registered',
  attended: 'Attended',
  no_show: 'No-show',
  declined: 'Declined',
  cancelled: 'Cancelled',
}

export const OPPORTUNITY_TYPES = ['mentorship', 'vc_introduction', 'founders_circle', 'private_event', 'technical_collaborator', 'other'] as const
export type OpportunityType = (typeof OPPORTUNITY_TYPES)[number]
export const OPPORTUNITY_TYPE_LABELS: Record<OpportunityType, string> = {
  mentorship: 'Mentorship',
  vc_introduction: 'VC introduction',
  founders_circle: 'Founders Circle',
  private_event: 'Private event',
  technical_collaborator: 'Technical collaborator',
  other: 'Other support',
}
export const OPPORTUNITY_STATUSES = ['needs_discussion', 'review_requested', 'approved', 'arranged', 'connected', 'closed'] as const
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number]
export const OPPORTUNITY_STATUS_LABELS: Record<OpportunityStatus, string> = {
  needs_discussion: 'Needs discussion',
  review_requested: 'Review requested',
  approved: 'Approved for introduction',
  arranged: 'Introduction arranged',
  connected: 'Connected',
  closed: 'Closed / not proceeding',
}
export const INTERESTS = ['not_confirmed', 'confirmed', 'declined', 'withdrawn'] as const
export type Interest = (typeof INTERESTS)[number]
export const INTEREST_LABELS: Record<Interest, string> = { not_confirmed: 'Not confirmed', confirmed: 'Confirmed', declined: 'Declined', withdrawn: 'Withdrawn' }
export const OPPORTUNITY_CLOSE_REASONS = ['not_approved', 'interest_withdrawn', 'declined', 'not_proceeding', 'other'] as const
export const EVIDENCE_KINDS = ['intro', 'meeting', 'application', 'attendance', 'collaboration', 'statement'] as const
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number]
export const EVIDENCE_LABELS: Record<EvidenceKind, string> = {
  intro: 'A recorded introduction',
  meeting: 'A meeting, described',
  application: 'Their Founders Circle application',
  attendance: 'Their attendance record',
  collaboration: 'A linked collaboration',
  statement: 'A written confirmation',
}
/** What can show that each kind of opportunity really happened. The database holds the same rule. */
export const EVIDENCE_FOR: Record<OpportunityType, readonly EvidenceKind[]> = {
  mentorship: ['statement', 'meeting', 'intro'],
  vc_introduction: ['meeting', 'intro'],
  founders_circle: ['application'],
  private_event: ['attendance'],
  technical_collaborator: ['statement', 'meeting', 'intro', 'collaboration'],
  other: ['statement', 'meeting', 'intro'],
}

export const REQUEST_TYPES = ['review', 'handoff', 'exchange', 'introduction', 'collaboration', 'content_support', 'general'] as const
export type RequestType = (typeof REQUEST_TYPES)[number]
export const REQUEST_TYPE_LABELS: Record<RequestType, string> = {
  review: 'Review',
  handoff: 'Handoff',
  exchange: 'Exchange',
  introduction: 'Introduction',
  collaboration: 'Collaboration',
  content_support: 'Content support',
  general: 'General',
}
export const REQUEST_STATUSES = ['open', 'in_progress', 'accepted', 'declined', 'done', 'cancelled', 'expired'] as const
export type RequestStatus = (typeof REQUEST_STATUSES)[number]
export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  open: 'Open',
  in_progress: 'In progress',
  accepted: 'Accepted',
  declined: 'Declined',
  done: 'Done',
  cancelled: 'Cancelled',
  expired: 'Expired',
}

export const CONTENT_KINDS = ['video', 'photo', 'photo_copy', 'copy', 'win_nomination'] as const
export type ContentKind = (typeof CONTENT_KINDS)[number]
export const CONTENT_KIND_LABELS: Record<ContentKind, string> = { video: 'Video', photo: 'Photo', photo_copy: 'Photo + copy', copy: 'Copy', win_nomination: 'Win nomination' }
export const CONTENT_PURPOSES = ['social', 'spotlight', 'win', 'event_recap'] as const
export const CONTENT_PURPOSE_LABELS: Record<(typeof CONTENT_PURPOSES)[number], string> = { social: 'Social post', spotlight: 'Member spotlight', win: 'Win', event_recap: 'Event recap' }
export const CHANNELS = ['instagram', 'linkedin', 'wins_wall', 'other'] as const
export type Channel = (typeof CHANNELS)[number]
export const CHANNEL_LABELS: Record<Channel, string> = { instagram: 'Instagram', linkedin: 'LinkedIn', wins_wall: 'Wins Wall', other: 'Other' }
export const CONTENT_STATUSES = ['draft', 'submitted', 'in_review', 'ready', 'scheduled', 'published', 'changes_requested', 'withdrawn'] as const
export type ContentStatus = (typeof CONTENT_STATUSES)[number]
export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  in_review: 'In review',
  ready: 'Ready',
  scheduled: 'Scheduled',
  published: 'Published',
  changes_requested: 'Changes requested',
  withdrawn: 'Withdrawn',
}
export const CONSENT_STATUSES = ['pending', 'given', 'refused', 'withdrawn'] as const
export type ConsentStatus = (typeof CONSENT_STATUSES)[number]
export const CONSENT_LABELS: Record<ConsentStatus, string> = { pending: 'Pending', given: 'Confirmed', refused: 'Refused', withdrawn: 'Withdrawn' }

export const METRICS = [
  'builders_discovered',
  'conversations',
  'event_invitations',
  'connections_made',
  'verified_attendance',
  'returning_participants',
  'campus_connected',
  'content_published',
] as const
export type Metric = (typeof METRICS)[number]
export const METRIC_LABELS: Record<Metric, string> = {
  builders_discovered: 'Builders discovered',
  conversations: 'Conversations',
  event_invitations: 'Event invitations',
  connections_made: 'Connections made',
  verified_attendance: 'Verified attendance',
  returning_participants: 'Returning participants',
  campus_connected: 'Campus connections',
  content_published: 'Content published',
}

export const CONVERSATION_KINDS = ['call', 'meeting', 'coffee', 'email', 'visit', 'note'] as const
export const CONVERSATION_LABELS: Record<(typeof CONVERSATION_KINDS)[number], string> = {
  call: 'Call',
  meeting: 'Meeting',
  coffee: 'Coffee',
  email: 'Email',
  visit: 'Visit',
  note: 'Private note',
}

/** The Fit Meter's five choices. Leaving one out means unknown, which is not a low rating. */
export const FIT_CHOICES = [
  { value: 0, label: 'Evidence against', hint: 'We looked, and it isn’t there' },
  { value: 25, label: 'Early', hint: 'Mentioned once, nothing to show' },
  { value: 50, label: 'Some', hint: 'One concrete example' },
  { value: 75, label: 'Clear', hint: 'Several examples, or one strong one' },
  { value: 100, label: 'Strong', hint: 'Clear, recent and checked by someone else' },
] as const

export const REPORT_KINDS = ['weekly', 'monthly'] as const
export type ReportKind = (typeof REPORT_KINDS)[number]
export const EDITIONS = ['scouts', 'board'] as const
/** Where reports go unless someone changes it. A mailbox many people read, so only ever the board's edition. */
export const REPORT_ADDRESS = 'hello@proto.boston'
export type Edition = (typeof EDITIONS)[number]

/** Groups this small are never given as an exact number outside the scouting team. */
export const SMALL_GROUP = 5

// ---- What leadership can change without a deploy --------------------------------------------------

/** The least senior role that may do each thing. Collaborators and owners are checked separately. */
export const PERMISSION_ROLES = ['scout', 'head', 'admin'] as const
export type PermissionRole = (typeof PERMISSION_ROLES)[number]
export const PERMISSIONS = {
  see_team_prospects: { role: 'scout', label: 'See the team’s prospect summaries' },
  claim: { role: 'scout', label: 'Claim an unassigned relationship' },
  record_attendance: { role: 'scout', label: 'Record event activity for people they look after' },
  create_opportunities: { role: 'scout', label: 'Track opportunities and ask for reviews' },
  archive: { role: 'scout', label: 'Archive relationships they look after' },
  assign: { role: 'head', label: 'Reassign directly and settle anyone’s transfer' },
  see_all: { role: 'head', label: 'Open every record, restricted ones included' },
  restrict: { role: 'head', label: 'Restrict who knows a prospect exists' },
  set_targets: { role: 'head', label: 'Set targets, objectives and dashboard cards' },
  announce: { role: 'head', label: 'Post announcements' },
  manage_fit: { role: 'head', label: 'Change the official Fit Meter profiles' },
  manage_reports: { role: 'head', label: 'Set up reports and who gets them' },
  manage_checkin: { role: 'head', label: 'Run and correct event check-in' },
  delete_records: { role: 'head', label: 'Delete scouting records' },
} as const satisfies Record<string, { role: PermissionRole; label: string }>
export type Permission = keyof typeof PERMISSIONS
export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as Permission[]

/** Who can approve an opportunity that needs a review: the Head, or a board seat's area. Admins always can. */
export const APPROVERS = ['head', 'partnerships', 'community', 'fund', 'scouting'] as const
export type Approver = (typeof APPROVERS)[number]

export const permissionsSetting = z.partialRecord(z.enum(PERMISSION_KEYS as [Permission, ...Permission[]]), z.enum(PERMISSION_ROLES))
export const opportunityPolicySetting = z.record(z.enum(OPPORTUNITY_TYPES), z.strictObject({ review: z.boolean(), approvers: z.array(z.enum(APPROVERS)).max(APPROVERS.length) }))
export const generalSetting = z.strictObject({
  dashboardMetrics: z.array(z.enum(METRICS)).min(1, 'Pick at least one').max(4, 'Up to four'),
  /** New prospects start as team or restricted. */
  prospectVisibility: z.enum(['team', 'restricted']),
  /** What makes a builder "engaged": a suggestion on their record, never an automatic change. */
  engaged: z.strictObject({
    attendances: z.number().int().min(0).max(20),
    collaborations: z.number().int().min(0).max(20),
    connections: z.number().int().min(0).max(20),
    content: z.number().int().min(0).max(20),
  }),
})
export type OpportunityPolicy = z.output<typeof opportunityPolicySetting>
export type GeneralSettings = z.output<typeof generalSetting>
export interface ScoutingSettings {
  permissions: Record<Permission, PermissionRole>
  opportunities: OpportunityPolicy
  general: GeneralSettings
  attendance: z.output<typeof attendanceSetting>
  reports: z.output<typeof reportsSetting>
  retention: z.output<typeof retentionSetting>
}
const NEEDS_REVIEW = { review: true, approvers: ['head'] } as { review: boolean; approvers: Approver[] }
const INFORMAL = { review: false, approvers: ['head'] } as { review: boolean; approvers: Approver[] }
export const DEFAULT_SETTINGS: ScoutingSettings = {
  permissions: Object.fromEntries(PERMISSION_KEYS.map((key) => [key, PERMISSIONS[key].role])) as Record<Permission, PermissionRole>,
  opportunities: {
    mentorship: INFORMAL,
    technical_collaborator: INFORMAL,
    other: INFORMAL,
    vc_introduction: NEEDS_REVIEW,
    founders_circle: NEEDS_REVIEW,
    private_event: NEEDS_REVIEW,
  },
  general: {
    dashboardMetrics: ['builders_discovered', 'conversations', 'event_invitations', 'connections_made'],
    prospectVisibility: 'team',
    // Any one of these is enough. 0 leaves that sign out.
    engaged: { attendances: 1, collaborations: 1, connections: 1, content: 0 },
  },
  attendance: { luma: {}, google_form: {} },
  reports: { dailyEmails: 30 },
  // Who came to an event goes after a year. Archived records and notes stay until an admin says otherwise.
  retention: { automatic: true, checkinMonths: 12, archivedMonths: 0, notesMonths: 0 },
}

// ---- Inputs ------------------------------------------------------------------------------------------

const line = (max: number) => z.string().trim().min(1, 'Required').max(max)
const optional = (max: number) => z.string().trim().max(max).default('')
const day = z.iso.date('Pick a real date')
const optionalDay = z.union([day, z.literal('').transform(() => null), z.null()]).default(null)
// Only its shape: the Worker checks that it's someone on the scouting team.
const teammate = z.string().trim().toLowerCase().max(254).regex(/^\S+@\S+$/, 'Pick a teammate')
const webAddress = z.url({ protocol: /^https$/, error: 'A full https:// link' }).max(600)
const optionalUrl = z.union([z.literal(''), webAddress]).default('')
const id = z.number().int().positive()
export const monthInput = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Pick a month')
const version = z.number().int().positive()
/** Someone in People: a member ("m12") or a contact ("c4"). */
const personKey = z.string().regex(/^[mc]\d+$/, 'Pick someone')

/** Places someone may have given us a name and an email without ever being in People. */
export const SIGNUP_KINDS = ['rsvp', 'founder', 'role', 'fund', 'board'] as const
export type SignupKind = (typeof SIGNUP_KINDS)[number]
export const FOUND_LABELS: Record<string, string> = {
  member: 'Member', lead: 'Lead', rsvp: 'Event RSVP', founder: 'Founders Circle application', role: 'Role application', fund: 'Fund interest', board: 'Board interest',
}
/** Someone Proto already knows, from whichever list. `key` is theirs in People, or the sign-up they came from ("rsvp:12"). */
export interface FoundPerson {
  key: string
  name: string
  email: string
  from: string[]
  unsubscribed: boolean
  /** Set when they're in Scouting and this viewer may know it. */
  personId: number | null
  tracks: TrackKind[]
}

export const addPersonInput = z.strictObject({
  /** Someone already in People ("m12", "c4"), or a sign-up ("rsvp:12"). Without it, name makes a new contact. */
  personKey: z.string().regex(new RegExp(`^([mc]|(${SIGNUP_KINDS.join('|')}):)\\d+$`), 'Pick someone').optional(),
  name: optional(120),
  email: z.union([z.literal(''), z.string().trim().toLowerCase().pipe(z.email('Not an email address').max(254))]).default(''),
  url: optionalUrl,
  /** Said yes to "someone in People looks like this": they really are two people. */
  confirmNew: z.boolean().default(false),
  headline: optional(160),
  project: optional(600),
  source: optional(120),
  tracks: z.array(z.enum(TRACK_KINDS)).min(1, 'Pick a track').max(2),
  ownerEmail: z.union([teammate, z.null()]).optional(),
  nextStep: optional(200),
  nextDue: optionalDay,
})
export const profilePatch = z.strictObject({
  version,
  headline: z.string().trim().max(160).optional(),
  project: z.string().trim().max(600).optional(),
  url: z.union([z.literal(''), webAddress]).optional(),
  interests: z.array(line(40)).max(20).optional(),
  doNotContact: z.boolean().optional(),
  email: z.union([z.literal(''), z.string().trim().toLowerCase().pipe(z.email('Not an email address').max(254))]).optional(),
})
export const trackPatch = z.strictObject({
  version,
  stage: z.string().max(40).optional(),
  state: z.enum(['active', 'paused', 'closed']).optional(),
  closeReason: z.enum(CLOSE_REASONS).optional(),
  source: z.string().trim().max(120).optional(),
  venture: z.string().trim().max(1000).optional(),
  supportNeeds: z.string().trim().max(1000).optional(),
  visibility: z.enum(['team', 'restricted']).optional(),
  archived: z.boolean().optional(),
})
export const ownerInput = z.strictObject({ version, ownerEmail: z.union([teammate, z.null()]) })
export const versionInput = z.strictObject({ version })
export const conversationInput = z.strictObject({
  kind: z.enum(CONVERSATION_KINDS),
  happenedOn: day,
  body: line(5000),
  /** Also add it to the shared activity log. Never possible for a prospect. */
  alsoShare: z.boolean().default(false),
  correctsId: id.optional(),
})
export const artifactInput = z.strictObject({ label: line(120), url: webAddress })
export const taskInput = z
  .strictObject({
    title: line(200),
    detail: optional(1000),
    dueOn: optionalDay,
    ownerEmail: teammate.optional(),
    trackId: id.optional(),
    campusId: id.optional(),
    opportunityId: id.optional(),
    source: z.enum(['scouting', 'trov', 'meeting']).default('scouting'),
    /** A Trov ticket's number or link, or where a meeting action item came from. */
    reference: optional(400),
    /** Log something that's already finished. */
    done: z.boolean().default(false),
  })
  .refine((input) => [input.trackId, input.campusId, input.opportunityId].filter(Boolean).length <= 1, 'One record at most')
  .refine((input) => input.source !== 'trov' || input.reference !== '', { message: 'Paste the ticket', path: ['reference'] })
export const taskPatch = z.strictObject({
  version,
  title: line(200).optional(),
  dueOn: z.union([day, z.null()]).optional(),
  ownerEmail: teammate.optional(),
  done: z.boolean().optional(),
})
export const memberLinkInput = z.strictObject({ memberId: id, evidence: line(300) })
export const mergeInput = z.strictObject({ keepContactId: id, mergeContactId: id, preview: z.boolean().default(true) })
export const confirmNameInput = z.strictObject({ confirmName: z.string() })

export const campusInput = z
  .strictObject({
    kind: z.enum(['organization', 'collaboration']),
    orgId: id.optional(),
    /** A new org's name, or the collaboration's title. */
    title: optional(160),
    project: optional(600),
    source: optional(120),
    ownerEmail: z.union([teammate, z.null()]).optional(),
    nextStep: optional(200),
    nextDue: optionalDay,
  })
  .refine((input) => input.orgId !== undefined || input.title !== '', { message: 'Required', path: ['title'] })
export const campusPatch = z.strictObject({
  version,
  title: line(160).optional(),
  project: z.string().trim().max(600).optional(),
  source: z.string().trim().max(120).optional(),
  stage: z.enum(CAMPUS_STAGES).optional(),
  state: z.enum(['active', 'paused', 'closed']).optional(),
  archived: z.boolean().optional(),
})
export const campusLinkInput = z.union([
  z.strictObject({ orgId: id }),
  z.strictObject({ personKey, part: line(80) }),
  z.strictObject({ eventId: id }),
  z.strictObject({ scoutEmail: teammate }),
])

export const engagementInput = z.strictObject({
  eventId: id,
  contactId: id,
  status: z.enum(ENGAGEMENT_STATUSES),
  evidence: optional(400),
  version: version.optional(),
})
export const checkinInput = z.strictObject({
  version: version.optional(),
  formUrl: optionalUrl,
  headcount: z.union([z.number().int().min(0).max(100_000), z.null()]).default(null),
  helpers: z.array(teammate).max(20).default([]),
  closed: z.boolean().default(false),
})
export const walkInInput = z.strictObject({ name: line(120), email: z.union([z.literal(''), z.string().trim().toLowerCase().pipe(z.email('Not an email address').max(254))]).default(''), evidence: line(400) })
export const identifyInput = z.union([z.strictObject({ rowId: id, personKey }), z.strictObject({ rowId: id, addToPeople: z.literal(true) })])
/** Rows one request takes: looking is cheap, and saving is several writes a row. The page sends the next ones after. */
export const PREVIEW_AT_ONCE = 100
export const SAVE_AT_ONCE = 20
export const importInput = z
  .strictObject({
    source: z.enum(['site', 'luma', 'google_form']),
    preview: z.boolean().default(true),
    /** What the page read out of the file (shared/checkinFile.ts). Our own RSVPs send none. */
    rows: z
      .array(
        z.strictObject({
          externalId: line(300),
          name: optional(120),
          email: z.string().trim().toLowerCase().max(254).regex(/^$|^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Not an email address'),
          at: z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/).refine((value) => !Number.isNaN(Date.parse(`${value.replace(' ', 'T')}Z`)), 'Not a time'),
        }),
      )
      .max(PREVIEW_AT_ONCE)
      .default([]),
    /** For our own RSVPs: the last one already looked at. */
    after: z.number().int().min(0).default(0),
  })
  .refine((input) => input.preview || input.rows.length <= SAVE_AT_ONCE, { message: `Up to ${SAVE_AT_ONCE} at a time`, path: ['rows'] })
/**
 * Email is shared with the rest of Proto: our provider's free plan sends 100 a day for everything. Reports
 * stop at this many a day, and carry on the next.
 */
export const EMAIL_DAY = 100
export const reportsSetting = z.strictObject({ dailyEmails: z.number().int().min(1).max(80) })
const months = z.number().int().min(0).max(120)
/** How long things are kept, in months. 0 keeps them until someone deletes them. */
export const retentionSetting = z.strictObject({
  /** On: what's past its time goes by itself, a little each night. Off: it's only counted, for an admin to clear. */
  automatic: z.boolean(),
  /** Archived builders and prospects, from the day they were archived. */
  archivedMonths: months,
  /** Conversations and notes, from the day they happened. The entry stays, without its words. */
  notesMonths: months,
  /** Who was invited, registered and came, with check-in answers and guest lists, from the day of the event. */
  checkinMonths: months,
})
const columnMap = z.partialRecord(z.enum(FIELDS as [Field, ...Field[]]), z.string().trim().max(120))
/** Which column is which in the files Proto really gets, remembered from the last import. */
export const attendanceSetting = z.strictObject({ luma: columnMap.default({}), google_form: columnMap.default({}) })
/** What a form's script sends for each answer (docs/scouting.md). */
export const checkinHookInput = z.strictObject({
  code: line(20),
  responseId: line(200),
  name: optional(120),
  email: z.union([z.literal(''), z.string().trim().toLowerCase().pipe(z.email().max(254))]).default(''),
  submittedAt: z.iso.datetime({ offset: true }),
})

export const opportunityInput = z.strictObject({
  trackId: id,
  type: z.enum(OPPORTUNITY_TYPES),
  title: line(160),
  context: optional(2000),
  nextStep: optional(300),
  dueOn: optionalDay,
  orgId: z.union([id, z.null()]).default(null),
  targetContactId: z.union([id, z.null()]).default(null),
})
export const opportunityPatch = z.strictObject({
  version,
  title: line(160).optional(),
  context: z.string().trim().max(2000).optional(),
  nextStep: z.string().trim().max(300).optional(),
  dueOn: z.union([day, z.null()]).optional(),
  ownerEmail: teammate.optional(),
})
export const interestInput = z.strictObject({ version, interest: z.enum(INTERESTS), scope: optional(400), on: day })
export const opportunityStepInput = z.discriminatedUnion('step', [
  z.strictObject({ step: z.literal('request_review'), version }),
  z.strictObject({ step: z.literal('approve'), version }),
  z.strictObject({ step: z.literal('send_back'), version, comment: line(1000) }),
  z.strictObject({ step: z.literal('arrange'), version }),
  z.strictObject({
    step: z.literal('connect'),
    version,
    on: day,
    outcome: line(1000),
    evidenceKind: z.enum(EVIDENCE_KINDS),
    evidenceRef: z.union([id, z.null()]).default(null),
    evidenceText: optional(1000),
  }),
  z.strictObject({ step: z.literal('close'), version, reason: z.enum(OPPORTUNITY_CLOSE_REASONS) }),
  z.strictObject({ step: z.literal('reopen'), version }),
])

const recordRef = z.strictObject({ kind: z.enum(['track', 'campus', 'objective', 'opportunity', 'content']), id })
export type RecordRef = z.output<typeof recordRef>
export const requestInput = z.strictObject({
  type: z.enum(REQUEST_TYPES),
  title: line(160),
  context: optional(3000),
  to: teammate,
  dueOn: optionalDay,
  record: recordRef.nullable().default(null),
  /** For an exchange: what comes back the other way. */
  swap: recordRef.nullable().default(null),
})
export const requestStatusInput = z.strictObject({ version, status: z.enum(REQUEST_STATUSES) })
export const messageInput = z.strictObject({ body: line(3000) })

export const targetsInput = z.strictObject({
  month: monthInput,
  /** Null is the whole team's. */
  scoutEmail: z.union([teammate, z.null()]),
  /** Null takes one away. */
  targets: z.partialRecord(z.enum(METRICS), z.number().int().min(0).max(100_000).nullable()),
})
export const objectiveInput = z.strictObject({ month: monthInput, title: line(160), detail: optional(1000), dueOn: optionalDay, ownerEmail: z.union([teammate, z.null()]) })
export const objectivePatch = z.strictObject({
  version,
  title: line(160).optional(),
  detail: z.string().trim().max(1000).optional(),
  dueOn: z.union([day, z.null()]).optional(),
  ownerEmail: z.union([teammate, z.null()]).optional(),
  done: z.boolean().optional(),
  archived: z.boolean().optional(),
})
export const postInput = z.strictObject({ kind: z.enum(['announcement', 'team_note']), title: optional(160), body: line(3000), important: z.boolean().default(false), expiresOn: optionalDay })

const criterion = z.strictObject({
  key: z.string().regex(/^[a-z0-9_]{1,40}$/),
  label: line(80),
  guidance: optional(300),
  weight: z.number().int().min(0).max(100),
})
export const fitProfileInput = z
  .strictObject({
    /** The profile to make a new version of. Without it, a new personal profile. */
    key: z.string().max(60).optional(),
    baseVersion: z.number().int().positive().optional(),
    name: line(80),
    description: optional(400),
    trackKind: z.enum(['builder', 'prospect', 'any']),
    minCoverage: z.number().int().min(1).max(100).default(60),
    criteria: z.array(criterion).min(1, 'Add a criterion').max(12),
    official: z.boolean().default(false),
  })
  .refine((input) => input.criteria.some((entry) => entry.weight > 0), { message: 'Set at least one weight above zero', path: ['criteria'] })
  .refine((input) => new Set(input.criteria.map((entry) => entry.key)).size === input.criteria.length, { message: 'Two criteria share a key', path: ['criteria'] })
const answer = z
  .strictObject({
    criterionId: id,
    rating: z.union([z.literal(0), z.literal(25), z.literal(50), z.literal(75), z.literal(100), z.null()]),
    evidenceKind: z.enum(['artifact', 'conversation', 'participation', 'link']).nullable().default(null),
    evidenceRef: id.nullable().default(null),
    evidenceUrl: webAddress.nullable().default(null),
    note: optional(300),
    observedOn: optionalDay,
  })
  .refine((input) => input.rating === null || (input.evidenceKind !== null && input.observedOn !== null && (input.evidenceKind === 'link' ? input.evidenceUrl !== null : input.evidenceRef !== null)), {
    message: 'A rating needs its evidence and the day it was seen',
  })
export type FitAnswerInput = z.output<typeof answer>
export const assessmentInput = z.strictObject({
  versionId: id,
  answers: z.array(answer).max(12),
  /** Work the score out without saving anything. */
  preview: z.boolean().default(false),
})

// ---- Wins (worker/lib/scouting/wins.ts) ---------------------------------------------------------------

/** `version`: what the win said when they looked. */
export const winVerifyInput = z.strictObject({ version: z.number().int().min(0), verified: z.boolean(), evidence: optional(600) })
export const winConsentInput = z.strictObject({ name: line(120), status: z.enum(['given', 'refused', 'withdrawn']), evidence: optional(400) })
export const winApprovalInput = z.strictObject({ version: z.number().int().min(0), as: z.enum(['scout', 'admin']), give: z.boolean() })

const assetInput = z.union([
  z.strictObject({ kind: z.literal('trov'), label: optional(160), reference: line(400) }),
  z.strictObject({ kind: z.literal('link'), label: optional(160), url: webAddress }),
])
export const contentInput = z.strictObject({
  title: line(160),
  body: optional(8000),
  kind: z.enum(CONTENT_KINDS),
  purpose: z.enum(CONTENT_PURPOSES).default('social'),
  channel: z.enum(CHANNELS),
  contactId: id.nullable().default(null),
  eventId: id.nullable().default(null),
  campusId: id.nullable().default(null),
  assets: z.array(assetInput).max(10).default([]),
  submit: z.boolean().default(true),
})
export const contentEdit = z.strictObject({
  version,
  title: line(160),
  body: optional(8000),
  channel: z.enum(CHANNELS),
  addAssets: z.array(assetInput).max(10).default([]),
  removeAssets: z.array(id).max(20).default([]),
})
export const contentStepInput = z.discriminatedUnion('step', [
  z.strictObject({ step: z.literal('submit'), version }),
  z.strictObject({ step: z.literal('start_review'), version }),
  z.strictObject({ step: z.literal('approve'), version, comment: optional(2000), consentNeeded: z.boolean() }),
  z.strictObject({ step: z.literal('request_changes'), version, comment: line(2000) }),
  z.strictObject({ step: z.literal('schedule'), version, at: z.iso.datetime({ offset: true }) }),
  z.strictObject({ step: z.literal('publish'), version, url: optionalUrl }),
  z.strictObject({ step: z.literal('withdraw'), version }),
])
export const consentInput = z
  .strictObject({ contactId: id.nullable().default(null), personName: line(120), channel: z.enum(CHANNELS), status: z.enum(CONSENT_STATUSES), evidence: optional(400) })
  .refine((input) => input.status !== 'given' || input.evidence !== '', { message: 'How do we know?', path: ['evidence'] })

export const scheduleInput = z.strictObject({
  version,
  enabled: z.boolean(),
  weekday: z.number().int().min(0).max(6).nullable().default(null),
  monthDay: z.number().int().min(1).max(28).nullable().default(null),
  localHour: z.number().int().min(0).max(23),
  nextNote: optional(2000),
  recipients: z.array(z.strictObject({ email: teammate, edition: z.enum(EDITIONS) })).max(60),
})
export const testReportInput = z.strictObject({ kind: z.enum(REPORT_KINDS), edition: z.enum(EDITIONS) })
export const settingInput = z.strictObject({ version: z.number().int().min(0), value: z.unknown() })

// ---- Shapes the Worker answers with -----------------------------------------------------------------------

export type ScoutingRole = 'admin' | 'head' | 'scout' | 'board'
export interface ScoutingMe {
  email: string
  /** Null: signed in to the portal, but nothing here is theirs. */
  role: ScoutingRole | null
  can: Record<Permission, boolean>
  reviewer: boolean
  publisher: boolean
  /** Community, or someone Community asked to help with an event's check-in. */
  checkin: boolean
  /** Opportunity types this person may approve. */
  approves: OpportunityType[]
  uploads: boolean
  unread: number
  settings: ScoutingSettings
}
export interface Mate {
  email: string
  name: string
}
export interface NextStep {
  taskId: number
  title: string
  dueOn: string | null
}
export interface Meter {
  assessmentId: number | null
  score: number | null
  coverage: number
  low: number
  high: number
  band: 'high' | 'medium' | 'low' | null
  olderWeights: boolean
}
export interface PersonRow {
  personId: number
  trackId: number
  kind: TrackKind
  name: string
  headline: string
  project: string
  stage: string
  state: 'active' | 'paused' | 'closed'
  archived: boolean
  restricted: boolean
  owner: Mate | null
  /** Everything below the summary: only for its scouts and leadership, otherwise null. */
  details: {
    source: string
    fit: Meter | null
    next: NextStep | null
    openOpportunities: number
    connected: number
    hasContactInfo: boolean
    memberLinked: boolean
  } | null
  attended: number
  /** The person's other track, when the viewer may know about it. */
  other: { trackId: number; kind: TrackKind; stage: string; state: string } | null
}
export interface TrackDetail {
  id: number
  kind: TrackKind
  stage: string
  state: 'active' | 'paused' | 'closed'
  closeReason: string
  owner: Mate | null
  visibility: 'team' | 'restricted'
  archived: boolean
  version: number
  canEdit: boolean
  canClaim: boolean
  /** An open transfer someone has asked for. */
  transfer: { requestId: number; to: Mate } | null
  private: {
    source: string
    venture: string
    supportNeeds: string
    collaborators: Mate[]
    artifacts: { id: number; label: string; url: string; addedBy: Mate }[]
    conversations: Conversation[]
    tasks: Task[]
    opportunities: Opportunity[]
    fit: FitSummary[]
    history: HistoryRow[]
    /** Signs that they're an engaged builder, by leadership's current definition. */
    engaged: { met: boolean; signs: string[] } | null
  } | null
}
export interface PersonRecord {
  id: number
  name: string
  personKey: string
  headline: string
  project: string
  interests: string[]
  doNotContact: boolean
  version: number
  /** Only for the person's scouts and leadership. */
  identity: { email: string | null; url: string; member: { id: number; name: string } | null; suggestedMember: { id: number; name: string } | null } | null
  builder?: TrackDetail
  prospect?: TrackDetail
  engagement: Engagement[]
  campus: { id: number; title: string; part: string }[]
  canEdit: boolean
}
export interface Conversation {
  id: number
  kind: (typeof CONVERSATION_KINDS)[number]
  happenedOn: string
  body: string
  shared: boolean
  corrected: boolean
  by: Mate
  mine: boolean
}
export interface Task {
  id: number
  title: string
  detail: string
  dueOn: string | null
  owner: Mate
  done: boolean
  source: 'scouting' | 'trov' | 'meeting'
  url: string
  reference: string
  version: number
}
export interface HistoryRow {
  id: number
  text: string
  by: Mate
  at: string
}
export interface EventRef {
  id: number
  title: string
  date: string
}
export interface Engagement {
  id: number
  event: EventRef
  person: { id: number; name: string } | null
  /** A walk-in nobody has matched to a person yet. Not counted as one. */
  unidentified: string | null
  status: EngagementStatus
  registered: boolean
  evidence: string | null
  recordedAt: string | null
  canEdit: boolean
  version: number
}
export interface CheckinSheet {
  event: EventRef
  opened: boolean
  closed: boolean
  /** When its people's records were cleared for their age. The totals stay. */
  clearedAt: string | null
  code: string
  formUrl: string
  headcount: number | null
  helpers: string[]
  version: number
  totals: { invited: number; registered: number; attended: number; unidentified: number; noShow: number; returning: number }
  rows: Engagement[]
  unclear: { id: number; name: string; email: string | null; kind: string; reason: string }[]
}
export interface ImportResult {
  matched: number
  walkIns: number
  unclear: number
  already: number
  /** Where to carry on from in our own RSVPs, or null when that was all of them. */
  next: number | null
  rows: { name: string; email: string; outcome: string }[]
  saved: boolean
}
export interface Opportunity {
  id: number
  trackId: number
  personId: number
  person: string
  type: OpportunityType
  title: string
  context: string
  owner: Mate
  status: OpportunityStatus
  interest: Interest
  interestScope: string
  reviewRequired: boolean
  nextStep: string
  dueOn: string | null
  outcome: string
  connectedOn: string | null
  evidence: string
  withdrawnOn: string | null
  version: number
  canEdit: boolean
  canApprove: boolean
}
export interface CampusRow {
  id: number
  kind: 'organization' | 'collaboration'
  title: string
  project: string
  stage: string
  state: 'active' | 'paused' | 'closed'
  archived: boolean
  owner: Mate | null
  people: number
  orgs: number
  next: NextStep | null
  source: string
  canEdit: boolean
}
export interface CampusRecord extends CampusRow {
  orgId: number | null
  version: number
  scouts: Mate[]
  linkedOrgs: { id: number; name: string }[]
  linkedPeople: { id: number; name: string; part: string; open: boolean }[]
  linkedEvents: EventRef[]
  /** Other collaborations this organization takes part in. */
  collaborations: { id: number; title: string }[]
  conversations: Conversation[]
  tasks: Task[]
  history: HistoryRow[]
  transfer: { requestId: number; to: Mate } | null
}
export interface FitCriterion {
  id: number
  key: string
  label: string
  guidance: string
  weight: number
}
export interface FitProfile {
  key: string
  versionId: number
  version: number
  name: string
  description: string
  trackKind: 'builder' | 'prospect' | 'any'
  minCoverage: number
  official: boolean
  mine: boolean
  criteria: FitCriterion[]
}
export interface FitAnswer {
  criterionId: number
  rating: number | null
  evidenceKind: string | null
  evidenceRef: number | null
  evidenceUrl: string | null
  note: string
  observedOn: string | null
  stale: boolean
}
export interface FitSummary {
  profileKey: string
  profileName: string
  meter: Meter
  missing: string[]
  staleEvidence: boolean
  by: Mate
  at: string
  answers: FitAnswer[]
  versionId: number
  earlier: { id: number; score: number | null; coverage: number; at: string; by: Mate }[]
}
export interface ScoutRequest {
  id: number
  type: RequestType
  title: string
  context: string
  from: Mate
  to: Mate
  dueOn: string | null
  overdue: boolean
  status: RequestStatus
  record: { kind: RecordRef['kind']; id: number; label: string; personId: number | null } | null
  swap: { kind: RecordRef['kind']; id: number; label: string; personId: number | null } | null
  newOwner: Mate | null
  decidedBy: Mate | null
  version: number
  messages: { id: number; by: Mate; body: string; at: string }[]
  /** What this viewer can move it to next. */
  steps: RequestStatus[]
}
export interface TargetCard {
  metric: Metric
  actual: number
  target: number | null
  proposed: number | null
}
export interface Objective {
  id: number
  month: string
  title: string
  detail: string
  dueOn: string | null
  owner: Mate | null
  done: boolean
  version: number
  proposedTo: Mate | null
  canEdit: boolean
}
export interface Post {
  id: number
  title: string
  body: string
  important: boolean
  by: Mate
  at: string
  canEdit: boolean
}
export type QueueKind = 'task' | 'trov' | 'meeting' | 'missing_step' | 'unassigned' | 'request' | 'opportunity' | 'content' | 'event' | 'objective' | 'target'
export interface QueueItem {
  key: string
  kind: QueueKind
  title: string
  detail: string
  dueOn: string | null
  overdue: boolean
  owner: Mate | null
  /** Where it opens, inside /admin/scouting. Null when the viewer can't open it. */
  to: string | null
  /** A link outside the portal (a Trov ticket). */
  href: string | null
  task: { id: number; version: number } | null
}
export interface Outcomes {
  attendance: number
  returning: number
  openOpportunities: number
  connections: number
}
export interface Dashboard {
  month: string
  announcements: Post[]
  cards: TargetCard[]
  queue: QueueItem[]
  objectives: Objective[]
  focus: Objective[]
  outcomes: Outcomes
  pipeline: { builder: Record<string, number>; prospect: Record<string, number> } | null
  /** Personal targets waiting on the Head. */
  proposals: { scout: Mate; metric: Metric; proposed: number; target: number | null }[]
  reports: ReportScheduleView[]
}
export interface BoardView {
  announcements: Post[]
  totals: { label: string; value: string }[]
  reports: ReportScheduleView[]
}
export interface ReportScheduleView {
  kind: ReportKind
  enabled: boolean
  weekday: number | null
  monthDay: number | null
  localHour: number
  recipients: { email: string; name: string; edition: Edition }[]
  recipientCount: number
  nextNote: string
  version: number
  runs: ReportRunView[]
}
export interface ReportRunView {
  id: number
  from: string
  to: string
  revision: number
  status: string
  finishedAt: string | null
  delivered: number
  failed: number
  pending: number
  /** Nothing left the building: this environment has no email key. */
  logged: number
}
export interface ScoutCard {
  scout: Mate
  role: 'scout' | 'head'
  headline: string
  builders: number
  prospects: number
  campus: number
  openRequests: number
  progress: TargetCard | null
}
export interface ScoutProfile extends ScoutCard {
  cards: TargetCard[]
  relationships: { personId: number | null; campusId: number | null; kind: string; name: string; stage: string }[]
  objectives: Objective[]
}
export interface ContentRow {
  id: number
  title: string
  kind: ContentKind
  purpose: (typeof CONTENT_PURPOSES)[number]
  channel: Channel
  status: ContentStatus
  owner: Mate
  source: 'trov' | 'file' | 'link' | 'none'
  reference: string
  related: string
  canOpen: boolean
}
export interface ContentRecord extends ContentRow {
  body: string
  revision: number
  version: number
  person: { id: number; name: string } | null
  event: EventRef | null
  consentNeeded: boolean | null
  scheduledFor: string | null
  publishedAt: string | null
  publishedUrl: string
  takedownNeeded: boolean
  winId: number | null
  assets: { id: number; kind: 'trov' | 'link' | 'file'; label: string; url: string | null; contentType: string | null }[]
  consents: { id: number; personName: string; channel: Channel; status: ConsentStatus; evidence: string }[]
  revisions: { revision: number; title: string; decision: string | null; comment: string; by: Mate; reviewer: Mate | null; at: string }[]
  steps: string[]
  canEdit: boolean
  canConsent: boolean
}
export interface NotificationView {
  id: number
  kind: string
  title: string
  text: string
  to: string
  read: boolean
  at: string
}

/** Who can get into Scouting and why, for whoever has to check. */
export interface AccessReview {
  people: { person: Mate; sees: string; why: string[]; can: string[]; lastSeen: string | null }[]
  /** Changes worth a second look: access, settings, restrictions, deletions. Never who or what they were about. */
  changes: { id: number; text: string; by: Mate; at: string }[]
}
export interface RetentionView {
  settings: z.output<typeof retentionSetting>
  /** What's past its time now. */
  due: { archived: number; notes: number; events: number }
}

/** A win someone has checked. In the portal only: the public site is never sent it. */
export interface WinMark {
  id: number
  by: Mate
  at: string
  published: boolean
}
export interface WinCheck {
  id: number
  version: number
  /** On the site right now. */
  published: boolean
  verified: { by: Mate; at: string; evidence: string } | null
  consents: { name: string; status: ConsentStatus; evidence: string }[]
  consented: boolean
  scout: { by: Mate; at: string } | null
  admin: { by: Mate; at: string } | null
  /** Everything it takes: Published can be switched on. */
  ready: boolean
  can: { check: boolean; scout: boolean; admin: boolean; /** An admin or owner: gives or takes back the final approval. */ final: boolean }
}
