import { effectiveAccess, parseAreas, type AdminLevel } from '../../../shared/access.ts'
import { OPPORTUNITY_TYPE_LABELS, OPPORTUNITY_TYPES, PERMISSION_KEYS, PERMISSIONS, type AccessReview } from '../../../shared/scouting.ts'
import { heldRolesByEmail } from '../roles.ts'
import { owners } from '../session.ts'
import { accessOf } from './access.ts'
import type { Scouting } from './context.ts'

// Who can get into Scouting, worked out by the same code that lets them in (access.ts), so the list
// can't say one thing while the routes do another.

/** Kinds of change someone checking up would want to see. */
const WATCHED = `(entity IN ('access', 'setting', 'retention', 'win') OR (entity = 'track' AND action IN ('visibility', 'deleted', 'shared', 'unshared')) OR (entity = 'campus' AND action = 'deleted')
  OR (entity = 'person' AND action IN ('erased', 'merged', 'copied', 'member_linked')) OR (entity = 'report' AND action IN ('schedule_changed', 'corrected', 'tested')))`

const SAID: Record<string, (row: Change) => string> = {
  'access.given': (row) => `Gave ${row.to_value || 'someone'} a role with a part in Scouting`,
  'access.taken': (row) => `Took a role with a part in Scouting from ${row.from_value}`,
  'access.role': (row) => `Changed what a role can do in Scouting: ${row.from_value || 'nothing'} to ${row.to_value || 'nothing'}`,
  'setting.changed': (row) => `Changed the ${row.to_value} settings`,
  'retention.cleared': (row) => (row.to_value === 'event' ? 'Cleared who came to an event, past its time' : `Cleared the words of ${row.reason_code} old conversations and notes`),
  'win.verified': () => 'Verified a win',
  'win.unverified': () => 'Took back a win’s verification',
  'win.consent': (row) => `Recorded consent for a win: ${row.to_value}`,
  'win.approved': (row) => (row.to_value === 'admin' ? 'Gave a win its final approval' : 'Approved a win, as a scout'),
  'win.approval_withdrawn': () => 'Took back an approval of a win',
  'win.published': () => 'Put a win on the site',
  'win.unpublished': () => 'Took a win off the site',
  'track.visibility': (row) => (row.to_value === 'restricted' ? 'Restricted a prospect' : 'Opened a prospect to the team'),
  'track.deleted': (row) => `Deleted a ${row.from_value} record${row.reason_code === 'retention' ? ' past its time' : ''}`,
  'track.shared': () => 'Shared a record with a teammate',
  'track.unshared': () => 'Stopped sharing a record',
  'campus.deleted': () => 'Deleted a campus relationship',
  'person.erased': () => 'Erased someone from Proto',
  'person.merged': () => 'Merged two records of one person',
  'person.copied': () => 'Made a copy of what we hold on someone',
  'person.member_linked': () => 'Linked someone to a member',
  'report.schedule_changed': (row) => `Changed a report’s delivery settings (${row.from_value} to ${row.to_value})`,
  'report.corrected': () => 'Sent a corrected report',
  'report.tested': () => 'Sent themselves a test report',
}

interface Change {
  id: number
  entity: string
  action: string
  from_value: string
  to_value: string
  reason_code: string
  actor_email: string
  recorded_at: string
}

export async function accessReview({ env, db, team, access: viewer }: Scouting): Promise<AccessReview> {
  const [held, rows] = await Promise.all([
    heldRolesByEmail(db),
    db.batch([
      db.prepare('SELECT lower(email) AS email, level, areas FROM admins'),
      db.prepare('SELECT lower(email) AS email, MAX(last_seen_at) AS at FROM admin_sessions GROUP BY lower(email)'),
      db.prepare(`SELECT * FROM scout_history WHERE ${WATCHED} ORDER BY id DESC LIMIT 60`),
      db.prepare('SELECT lower(h.email) AS email, r.scouting, r.content_access FROM role_holders h JOIN roles r ON r.id = h.role_id WHERE h.email IS NOT NULL'),
    ]),
  ])
  const accounts = new Map((rows[0].results as { email: string; level: AdminLevel; areas: string }[]).map((row) => [row.email, row]))
  const seen = new Map((rows[1].results as { email: string; at: string }[]).map((row) => [row.email, row.at]))
  const parts = rows[3].results as { email: string; scouting: string; content_access: string }[]
  const own = owners(env)
  const people: (AccessReview['people'][number] & { rank: number })[] = []
  for (const email of new Set([...own, ...accounts.keys()])) {
    const account = accounts.get(email)
    const roles = held.get(email)
    const base = effectiveAccess({ level: account?.level ?? 'admin', areas: parseAreas(account?.areas) }, roles?.held ?? [])
    const access = accessOf(own.has(email) ? { email, level: 'owner', areas: [] } : { email, ...base }, viewer.settings, parts.filter((row) => row.email === email))
    const [rank, sees] =
      access.role === 'admin' ? [0, 'Every record, and all settings']
      : access.role === 'head' ? [1, 'Every record']
      : access.role === 'scout' ? [2, access.can('see_all') ? 'Every record' : access.can('see_team_prospects') ? 'Their own in full, the team’s in summary' : 'Their own in full, the team’s builders in summary']
      : access.checkin || access.reviewer || access.publisher || OPPORTUNITY_TYPES.some(access.approves) ? [3, access.role === 'board' ? 'Totals, and what they review or run' : 'Only what they review or run']
      : access.role === 'board' ? [4, 'Totals and announcements'] : [5, 'Nothing']
    const approves = OPPORTUNITY_TYPES.filter(access.approves)
    people.push({
      rank,
      person: team.mate(email),
      sees,
      why: [...(own.has(email) ? ['Owner'] : []), ...(account && account.level !== 'team' ? [`${account.level === 'admin' ? 'Admin' : 'Board'} on the Access page`] : []), ...(roles?.refs.map((role) => role.title) ?? [])],
      can: [
        ...(rank === 0 ? [] : PERMISSION_KEYS.filter((key) => !['see_all', 'see_team_prospects'].includes(key) && access.can(key)).map((key) => PERMISSIONS[key].label)),
        ...(access.checkin && !access.can('manage_checkin') ? ['Run event check-in'] : []),
        ...(access.reviewer && rank > 0 ? ['Review content'] : []),
        ...(access.publisher && rank > 0 ? ['Publish content'] : []),
        ...(approves.length && rank > 0 ? [`Approve ${approves.map((type) => OPPORTUNITY_TYPE_LABELS[type].toLowerCase()).join(', ')}`] : []),
      ],
      lastSeen: seen.get(email) ?? null,
    })
  }
  people.sort((a, b) => a.rank - b.rank || a.person.name.localeCompare(b.person.name))
  return {
    people: people.map(({ rank: _rank, ...rest }) => rest),
    changes: (rows[2].results as unknown as Change[]).map((row) => ({
      id: row.id,
      text: SAID[`${row.entity}.${row.action}`]?.(row) ?? `${row.entity} ${row.action}`,
      by: row.actor_email === 'retention' ? { email: '', name: 'Automatic clearing' } : row.actor_email ? team.mate(row.actor_email) : { email: '', name: 'Roles page' },
      at: row.recorded_at,
    })),
  }
}
