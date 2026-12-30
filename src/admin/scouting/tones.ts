import type { ConsentStatus, ContentStatus, EngagementStatus, OpportunityStatus, RequestStatus } from '../../../shared/scouting'

// One meaning per color, everywhere in Scouting:
//   good  green   it happened: attended, connected, published, agreed, finished
//   next  blue    agreed or on its way, nothing to decide
//   wait  amber   waiting on somebody
//   bad   coral   it didn't work out, or needs fixing
//   none  gray    not there yet, or over
// The word always says it too, so nothing depends on seeing the color.
export type Tone = 'good' | 'next' | 'wait' | 'bad' | 'none'

export const engagementTone: Record<EngagementStatus, Tone> = { attended: 'good', registered: 'next', invited: 'none', no_show: 'bad', declined: 'none', cancelled: 'none' }
export const opportunityTone: Record<OpportunityStatus, Tone> = { connected: 'good', approved: 'next', arranged: 'next', review_requested: 'wait', needs_discussion: 'none', closed: 'none' }
export const requestTone: Record<RequestStatus, Tone> = { done: 'good', accepted: 'next', in_progress: 'next', open: 'wait', declined: 'bad', cancelled: 'none', expired: 'none' }
export const contentTone: Record<ContentStatus, Tone> = { published: 'good', ready: 'next', scheduled: 'next', submitted: 'wait', in_review: 'wait', changes_requested: 'bad', draft: 'none', withdrawn: 'none' }
export const consentTone: Record<ConsentStatus, Tone> = { given: 'good', pending: 'wait', refused: 'bad', withdrawn: 'bad' }
/** A relationship: green once it's got where it's going. */
export const stageTone = (row: { stage: string; state: string }): Tone =>
  row.state === 'closed' ? 'none' : row.state === 'paused' ? 'wait' : row.stage === 'engaged' || row.stage === 'connected' ? 'good' : row.stage === 'referral_review' || row.stage === 'introductions_pending' ? 'wait' : ['discovered', 'identified'].includes(row.stage) ? 'none' : 'next'
