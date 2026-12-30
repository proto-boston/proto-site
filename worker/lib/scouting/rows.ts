import {
  CLOSE_REASON_LABELS,
  CONTENT_STATUS_LABELS,
  ENGAGEMENT_LABELS,
  EVIDENCE_LABELS,
  INTEREST_LABELS,
  OPPORTUNITY_STATUS_LABELS,
  REQUEST_STATUS_LABELS,
  STAGE_LABELS,
  type Conversation,
  type Engagement,
  type EvidenceKind,
  type HistoryRow,
  type Interest,
  type Opportunity,
  type OpportunityStatus,
  type OpportunityType,
  type Task,
} from '../../../shared/scouting.ts'
import { detailSql, personDetailSql, type Access } from './access.ts'
import type { Team } from './team.ts'

// Rows several pages share, read one way: what an engagement, opportunity, task, conversation or
// history row looks like to the person asking.

// ---- History -----------------------------------------------------------------------------------

export interface HistoryDbRow {
  id: number
  entity: string
  action: string
  from_value: string
  to_value: string
  reason_code: string
  actor_email: string
  recorded_at: string
}
const LABELS: Record<string, string> = { ...STAGE_LABELS, ...REQUEST_STATUS_LABELS, ...ENGAGEMENT_LABELS, ...CONTENT_STATUS_LABELS, ...INTEREST_LABELS, ...OPPORTUNITY_STATUS_LABELS, active: 'Active', paused: 'Paused', team: 'Visible to the team', restricted: 'Restricted' }

/** History keeps codes, never what anyone wrote, so the words are put together here. */
function historyText(row: HistoryDbRow, team: Team): string {
  const label = (value: string) => LABELS[value] ?? value
  const who = (value: string) => (value ? team.mate(value).name : 'nobody')
  const move = (noun: string) => (row.from_value ? `${noun}: ${label(row.from_value)} → ${label(row.to_value)}` : `${noun}: ${label(row.to_value)}`)
  const reason = row.reason_code ? ` (${(CLOSE_REASON_LABELS as Record<string, string>)[row.reason_code] ?? row.reason_code.replaceAll('_', ' ')})` : ''
  switch (`${row.entity}.${row.action}`) {
    case 'track.created':
      return row.to_value === 'prospect' ? 'Added as a prospect' : 'Added as a builder'
    case 'track.stage':
    case 'campus.stage':
      return move('Stage')
    case 'track.state':
    case 'campus.state':
      return move('Status') + reason
    case 'track.owner':
    case 'campus.owner':
      return `Scout: ${who(row.from_value)} → ${who(row.to_value)}${reason}`
    case 'track.visibility':
      return move('Visibility')
    case 'track.shared':
    case 'campus.shared':
      return `Shared with ${who(row.to_value)}`
    case 'track.unshared':
    case 'campus.unshared':
      return `No longer shared with ${who(row.to_value)}`
    case 'engagement.status':
      return move('Event') + reason
    case 'opportunity.status':
      return move('Opportunity') + reason
    case 'opportunity.interest':
      return move('Interest')
    case 'opportunity.created':
      return 'Opportunity added'
    case 'request.created':
      return `Request sent to ${who(row.to_value)}`
    case 'request.status':
      return move('Request')
    case 'fit.assessed':
      return 'Fit evidence reviewed'
    case 'conversation.created':
      return 'Conversation logged'
    case 'conversation.corrected':
      return 'Conversation corrected'
    case 'task.created':
      return 'Next step added'
    case 'task.done':
      return 'Next step finished'
    case 'task.reopened':
      return 'Next step reopened'
    default:
      return `${row.entity.charAt(0).toUpperCase()}${row.entity.slice(1)} ${row.action.replaceAll('_', ' ')}`
  }
}
export const toHistory = (team: Team) => (row: HistoryDbRow): HistoryRow => ({ id: row.id, text: historyText(row, team), by: team.mate(row.actor_email), at: row.recorded_at })

// ---- Tasks -------------------------------------------------------------------------------------

export interface TaskRow {
  id: number
  title: string
  detail: string
  due_on: string | null
  owner_email: string
  done_at: string | null
  source: Task['source']
  source_ref: string
  source_url: string
  version: number
}
export const toTask = (team: Team) => (row: TaskRow): Task => ({
  id: row.id,
  title: row.title,
  detail: row.detail,
  dueOn: row.due_on,
  owner: team.mate(row.owner_email),
  done: row.done_at !== null,
  source: row.source,
  url: row.source_url,
  reference: row.source_ref,
  version: row.version,
})

// ---- Conversations -------------------------------------------------------------------------------

export const CONVERSATION_SELECT = `SELECT v.*, EXISTS (SELECT 1 FROM scout_conversations n WHERE n.supersedes_id = v.id) AS replaced FROM scout_conversations v`
export interface ConversationRow {
  id: number
  kind: Conversation['kind']
  happened_on: string
  body: string
  shared_interaction_id: number | null
  supersedes_id: number | null
  created_by: string
  replaced: number
}
/** Only the current version of each. The one it replaced stays in the table. */
export const toConversations = (rows: ConversationRow[], team: Team, me: string): Conversation[] =>
  rows
    .filter((row) => !row.replaced)
    .map((row) => ({ id: row.id, kind: row.kind, happenedOn: row.happened_on, body: row.body, shared: row.shared_interaction_id !== null, corrected: row.supersedes_id !== null, by: team.mate(row.created_by), mine: row.created_by.toLowerCase() === me }))

// ---- Engagement ------------------------------------------------------------------------------------

/** What one row reads as. The first that applies: being there beats having said you'd come. */
export const STATUS_SQL = `CASE WHEN a.attendance = 'attended' THEN 'attended' WHEN a.attendance = 'no_show' THEN 'no_show' WHEN a.response = 'cancelled' THEN 'cancelled'
  WHEN a.response = 'declined' THEN 'declined' WHEN a.registered_on IS NOT NULL AND k.status = 'closed' THEN 'no_show' WHEN a.registered_on IS NOT NULL THEN 'registered' ELSE 'invited' END`

export interface EngagementRow {
  id: number
  event_id: number
  event_title: string
  event_date: string
  contact_id: number | null
  name: string | null
  walk_in_label: string
  status: Engagement['status']
  registered_on: string | null
  evidence: string
  recorded_at: string | null
  version: number
  detail: number
}
export const engagementSelect = (access: Access) => `SELECT a.id, a.event_id, e.title AS event_title, e.date AS event_date, a.contact_id, c.name, a.walk_in_label, ${STATUS_SQL} AS status,
  a.registered_on, a.evidence, a.recorded_at, a.version, ${access.checkin ? '1' : `(a.contact_id IS NOT NULL AND ${personDetailSql(access, 'a.contact_id')})`} AS detail
  FROM event_participation a JOIN events e ON e.id = a.event_id LEFT JOIN contacts c ON c.id = a.contact_id LEFT JOIN event_checkins k ON k.event_id = a.event_id`

export const toEngagement = (access: Access) => (row: EngagementRow): Engagement => ({
  id: row.id,
  event: { id: row.event_id, title: row.event_title, date: row.event_date },
  person: row.contact_id !== null ? { id: row.contact_id, name: row.name ?? '' } : null,
  unidentified: row.contact_id === null ? row.walk_in_label : null,
  status: row.status,
  registered: row.registered_on !== null,
  evidence: row.detail ? row.evidence : null,
  recordedAt: row.recorded_at,
  canEdit: Boolean(row.detail) && (access.checkin || access.can('record_attendance')),
  version: row.version,
})

// ---- Opportunities ----------------------------------------------------------------------------------

export interface OpportunityRow {
  id: number
  track_id: number
  contact_id: number
  name: string
  type: OpportunityType
  title: string
  context: string
  owner_email: string
  status: OpportunityStatus
  interest: Interest
  interest_scope: string
  review_required: number
  requested_by: string | null
  track_owner: string | null
  next_step: string
  due_on: string | null
  outcome: string
  connected_on: string | null
  evidence_kind: '' | EvidenceKind
  evidence_text: string
  withdrawn_on: string | null
  version: number
  detail: number
}
export const opportunitySelect = (access: Access) => `SELECT o.*, t.owner_email AS track_owner, p.contact_id, c.name, ${detailSql(access)} AS detail
  FROM scout_opportunities o JOIN scout_tracks t ON t.id = o.track_id JOIN scout_profiles p ON p.id = t.profile_id JOIN contacts c ON c.id = p.contact_id`

export const toOpportunity = (access: Access, team: Team) => (row: OpportunityRow): Opportunity => ({
  id: row.id,
  trackId: row.track_id,
  personId: row.contact_id,
  person: row.name,
  type: row.type,
  title: row.title,
  context: row.context,
  owner: team.mate(row.owner_email),
  status: row.status,
  interest: row.interest,
  interestScope: row.interest_scope,
  // Until it's under way, today's policy decides, as it does when they press the button.
  reviewRequired: row.status === 'needs_discussion' ? access.settings.opportunities[row.type].review : row.review_required === 1,
  nextStep: row.next_step,
  dueOn: row.due_on,
  outcome: row.outcome,
  connectedOn: row.connected_on,
  evidence: row.evidence_kind ? [EVIDENCE_LABELS[row.evidence_kind], row.evidence_text].filter(Boolean).join(': ') : '',
  withdrawnOn: row.withdrawn_on,
  version: row.version,
  canEdit: Boolean(row.detail) && access.can('create_opportunities'),
  canApprove: row.status === 'review_requested' && access.approves(row.type) && ![row.requested_by, row.owner_email, row.track_owner].some((email) => email?.toLowerCase() === access.email),
})

/** An approver who isn't one of the person's scouts reads the request itself, and only while it's waiting on them. */
export const approvableSql = (types: readonly OpportunityType[]) =>
  types.length ? `(o.status = 'review_requested' AND o.type IN (${types.map((type) => `'${type}'`).join(', ')}))` : '0'
