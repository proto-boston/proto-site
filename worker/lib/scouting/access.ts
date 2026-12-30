import { canChange } from '../../../shared/access.ts'
import {
  attendanceSetting,
  DEFAULT_SETTINGS,
  generalSetting,
  OPPORTUNITY_TYPES,
  opportunityPolicySetting,
  PERMISSION_KEYS,
  permissionsSetting,
  reportsSetting,
  retentionSetting,
  type OpportunityType,
  type Permission,
  type ScoutingRole,
  type ScoutingSettings,
} from '../../../shared/scouting.ts'
import type { AdminSession } from '../../types.ts'
import { ApiError } from '../http.ts'

// Who may see and do what in Scouting. Every route asks this file, and every list filters its rows
// with the SQL it hands out, so a hidden record is left out before anything is counted or sorted.
//
// Scouting looks its roles up itself on each request, so losing one takes effect at once.

/** The emergency switch (wrangler.jsonc). Anything but "on": no route answers and no job runs. */
export const scoutingOn = (env: Env): boolean => import.meta.env.DEV || (env as { SCOUTING_ENABLED?: string }).SCOUTING_ENABLED === 'on'

const RANK = { scout: 1, head: 2, admin: 3 } as const

export interface Access {
  email: string
  role: ScoutingRole | null
  settings: ScoutingSettings
  can: (permission: Permission) => boolean
  /** A scout, the Head or an admin: someone who works here. */
  scout: boolean
  reviewer: boolean
  publisher: boolean
  /** Runs any event's check-in: Community, and whoever manage_checkin names. */
  checkin: boolean
  approves: (type: OpportunityType) => boolean
}

/** A text value inside SQL. Only for emails and ids we built, where numbered parameters would tangle. */
export const lit = (value: string) => `'${value.replaceAll('\0', '').replaceAll("'", "''")}'`

export async function loadSettings(db: D1Database): Promise<ScoutingSettings> {
  const { results } = await db.prepare('SELECT key, value FROM scout_settings').all<{ key: string; value: string }>()
  const saved = new Map(results.map((row) => [row.key, JSON.parse(row.value) as unknown]))
  // Anything a later version of the code no longer understands falls back to the default.
  return {
    permissions: { ...DEFAULT_SETTINGS.permissions, ...(permissionsSetting.safeParse(saved.get('permissions')).data ?? {}) },
    opportunities: { ...DEFAULT_SETTINGS.opportunities, ...(opportunityPolicySetting.safeParse(saved.get('opportunities')).data ?? {}) },
    general: generalSetting.safeParse(saved.get('general')).data ?? DEFAULT_SETTINGS.general,
    attendance: attendanceSetting.safeParse(saved.get('attendance')).data ?? DEFAULT_SETTINGS.attendance,
    reports: reportsSetting.safeParse(saved.get('reports')).data ?? DEFAULT_SETTINGS.reports,
    retention: retentionSetting.safeParse(saved.get('retention')).data ?? DEFAULT_SETTINGS.retention,
  }
}

type Account = { email: string; level: AdminSession['level']; areas: readonly AdminSession['areas'][number][] }
interface RoleParts {
  scouting: string
  content_access: string
}

export async function loadAccess(db: D1Database, admin: Account): Promise<Access> {
  const email = admin.email.toLowerCase()
  const [settings, { results }] = await Promise.all([
    loadSettings(db),
    db
      .prepare('SELECT r.scouting, r.content_access FROM role_holders h JOIN roles r ON r.id = h.role_id WHERE h.email = ?')
      .bind(email)
      .all<RoleParts>(),
  ])
  return accessOf(admin, settings, results)
}

/** What someone may do, from their portal account, the roles they hold and leadership's settings. The only place that decides it. */
export function accessOf(admin: Account, settings: ScoutingSettings, results: readonly RoleParts[]): Access {
  const email = admin.email.toLowerCase()
  const holds = (value: string) => results.some((row) => row.scouting === value || row.content_access === value)
  const full = canChange(admin, 'admin')
  const role: ScoutingRole | null = full ? 'admin' : holds('head') ? 'head' : holds('scout') ? 'scout' : admin.level === 'board' ? 'board' : null
  const rank = role === 'admin' || role === 'head' || role === 'scout' ? RANK[role] : 0
  const can = (permission: Permission) => rank >= RANK[settings.permissions[permission]]
  return {
    email,
    role,
    settings,
    can,
    scout: rank > 0,
    reviewer: full || role === 'head' || holds('reviewer'),
    publisher: full || holds('publisher'),
    checkin: can('manage_checkin') || canChange(admin, 'community'),
    approves: (type) =>
      full || settings.opportunities[type].approvers.some((approver) => (approver === 'head' ? role === 'head' : canChange(admin, approver))),
  }
}

export const approvedTypes = (access: Access) => OPPORTUNITY_TYPES.filter((type) => access.approves(type))
export const permissionsOf = (access: Access) => Object.fromEntries(PERMISSION_KEYS.map((key) => [key, access.can(key)])) as Record<Permission, boolean>

export function requireScout(access: Access): void {
  if (!access.scout) throw new ApiError(403, 'Scouting is for the scouting team.')
}
export function requireCan(access: Access, permission: Permission, message = 'Your role can’t do that. Ask the Head of Scouting.'): void {
  if (!access.can(permission)) throw new ApiError(403, message)
}
/** One answer for a record that's hidden and one that isn't there, so asking tells nobody anything. */
export const notFound = () => new ApiError(404, 'Not found.')

// ---- SQL filters over scout_tracks (alias t) and campus_relationships (alias r) ----

/** Owned or shared: the viewer looks after it. */
export const mineSql = (access: Access, t = 't') =>
  `(${t}.owner_email = ${lit(access.email)} OR EXISTS (SELECT 1 FROM scout_collaborators sc WHERE sc.track_id = ${t}.id AND sc.email = ${lit(access.email)}))`

/** The same, for picking out a list: it goes straight to the viewer's own rows instead of trying every track. */
export const mineListSql = (access: Access, t = 't') =>
  `${t}.id IN (SELECT id FROM scout_tracks WHERE owner_email = ${lit(access.email)} UNION SELECT track_id FROM scout_collaborators WHERE email = ${lit(access.email)})`

/** Everything on the track, private parts included, and the right to change it. */
export const detailSql = (access: Access, t = 't') => (!access.scout ? '0' : access.can('see_all') ? '1' : mineSql(access, t))

/** Knowing it exists: name, stage and scout. */
export function summarySql(access: Access, t = 't'): string {
  if (!access.scout) return '0'
  if (access.can('see_all')) return '1'
  const open = access.can('see_team_prospects') ? `${t}.visibility = 'team'` : `(${t}.visibility = 'team' AND ${t}.kind = 'builder')`
  return `(${open} OR ${mineSql(access, t)})`
}

export const campusMineSql = (access: Access, r = 'r') =>
  `(${r}.owner_email = ${lit(access.email)} OR EXISTS (SELECT 1 FROM campus_scouts cs WHERE cs.relationship_id = ${r}.id AND cs.email = ${lit(access.email)}))`
export const campusEditSql = (access: Access, r = 'r') => (!access.scout ? '0' : access.can('see_all') ? '1' : campusMineSql(access, r))

/** People the viewer may see at least a summary of, as a condition on a contact id. */
export const personSql = (access: Access, column: string) =>
  `EXISTS (SELECT 1 FROM scout_profiles vp JOIN scout_tracks vt ON vt.profile_id = vp.id WHERE vp.contact_id = ${column} AND ${summarySql(access, 'vt')})`
export const personDetailSql = (access: Access, column: string) =>
  `EXISTS (SELECT 1 FROM scout_profiles vp JOIN scout_tracks vt ON vt.profile_id = vp.id WHERE vp.contact_id = ${column} AND ${detailSql(access, 'vt')})`

export interface TrackAccess {
  id: number
  profile_id: number
  contact_id: number
  kind: 'builder' | 'prospect'
  stage: string
  state: string
  owner_email: string | null
  visibility: 'team' | 'restricted'
  archived_at: string | null
  version: number
  name: string
  detail: number
}

/** A track the viewer may at least know about, or 404. */
export async function trackFor(db: D1Database, access: Access, id: number): Promise<TrackAccess> {
  const row = await db
    .prepare(
      `SELECT t.id, t.profile_id, p.contact_id, t.kind, t.stage, t.state, t.owner_email, t.visibility, t.archived_at, t.version, c.name, ${detailSql(access)} AS detail
       FROM scout_tracks t JOIN scout_profiles p ON p.id = t.profile_id JOIN contacts c ON c.id = p.contact_id WHERE t.id = ? AND ${summarySql(access)}`,
    )
    .bind(id)
    .first<TrackAccess>()
  if (!row) throw notFound()
  return row
}

/** A track the viewer may change. Someone who only sees the summary is told why they can't. */
export async function editableTrack(db: D1Database, access: Access, id: number): Promise<TrackAccess> {
  const track = await trackFor(db, access, id)
  if (!track.detail) throw new ApiError(403, 'Only its scouts and the Head of Scouting can change this.')
  return track
}

export interface CampusAccess {
  id: number
  kind: 'organization' | 'collaboration'
  title: string
  stage: string
  state: string
  owner_email: string | null
  org_id: number | null
  archived_at: string | null
  version: number
  edit: number
}
export async function campusFor(db: D1Database, access: Access, id: number, edit = false): Promise<CampusAccess> {
  requireScout(access)
  const row = await db
    .prepare(
      `SELECT r.id, r.kind, COALESCE(o.name, r.title) AS title, r.stage, r.state, r.owner_email, r.org_id, r.archived_at, r.version, ${campusEditSql(access)} AS edit
       FROM campus_relationships r LEFT JOIN orgs o ON o.id = r.org_id WHERE r.id = ?`,
    )
    .bind(id)
    .first<CampusAccess>()
  if (!row) throw notFound()
  if (edit && !row.edit) throw new ApiError(403, 'Only its scouts and the Head of Scouting can change this.')
  return row
}
