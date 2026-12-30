import type { WinCheck, WinMark } from '../../../shared/scouting.ts'
import type { AdminSession } from '../../types.ts'
import { canChange } from '../../../shared/access.ts'
import { bostonToday } from '../dates.ts'
import { ApiError } from '../http.ts'
import { lit, scoutingOn, type Access } from './access.ts'
import { explain } from './commit.ts'
import type { Team } from './team.ts'

// Whether a win has been checked, and whether it may go on the site. The portal's own Wins editor, the
// Claude tools and Scouting all save wins through routes/content.ts, which asks `saveWin` below, so
// there's one gate and no way round it. With Scouting switched off, Wins work as they did before it.

/** On the site for everyone to see. A sample isn't: the deployed site leaves those out. */
export const onSite = (row: { published?: unknown; placeholder?: unknown }) => Boolean(row.published) && !row.placeholder

const SAME = (a: string, b: string) => `lower(trim(${a})) = lower(trim(${b}))`
/** Everyone named has agreed, and nobody has said no. With nobody named, someone still has to have agreed. `w` is the win. */
const CONSENT = `(EXISTS (SELECT 1 FROM win_consents c WHERE c.win_id = w.id AND c.status = 'given')
  AND NOT EXISTS (SELECT 1 FROM win_consents c WHERE c.win_id = w.id AND c.status <> 'given')
  AND NOT EXISTS (SELECT 1 FROM json_each(w.team) p WHERE NOT EXISTS (SELECT 1 FROM win_consents c WHERE c.win_id = w.id AND c.status = 'given' AND ${SAME('c.person_name', "json_extract(p.value, '$.name')")})))`
const READY = `(${CONSENT} AND EXISTS (SELECT 1 FROM win_reviews v WHERE v.win_id = w.id AND v.scout_by IS NOT NULL AND v.admin_by IS NOT NULL))`

const NEEDS = 'It needs everyone’s consent, a scout’s approval, then an admin’s. Save it as a draft; the steps are on its page.'

/** Whether what a win says is the same, whatever order its JSON was saved in. */
const same = (columns: string[], next: unknown[], now: unknown[]) => columns.every((column, index) => FLAGS.has(column) || JSON.stringify(next[index]) === JSON.stringify(now[index]))
/** Where a win shows, not what it says. */
const FLAGS = new Set(['position', 'placeholder', 'published'])

interface Saving {
  /** The win being changed, as it's stored now, and its values read and written the way this save's were. Null for a new one. */
  now: { row: Record<string, unknown>; values: unknown[] } | null
  id: number | null
  columns: string[]
  values: (string | number | null)[]
  returning: string
  by: string
}

/** Save a win from the content editor, holding back anything that would put it on the site too early. */
export async function saveWin(env: Env, { now, id, columns, values, returning, by }: Saving): Promise<Record<string, unknown> | null> {
  const db = env.DB
  const at = (column: string) => values[columns.indexOf(column)]
  const goes = onSite({ published: at('published'), placeholder: at('placeholder') })
  const gated = scoutingOn(env)
  if (!now) {
    if (goes && gated) throw new ApiError(422, NEEDS, { published: 'Not yet' })
    return db.prepare(`INSERT INTO wins (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')}) RETURNING ${returning}`).bind(...values).first()
  }
  const was = onSite(now.row)
  const unchanged = same(columns, values, now.values)
  if (gated && goes && !unchanged) {
    throw new ApiError(422, was ? 'It’s on the site, and what’s there was approved as written. Switch Published off, make the change, then have it approved again.' : `Save the changes as a draft first. ${NEEDS}`, { published: 'Changed since it was approved' })
  }
  // Only where it shows, so approvals of the words stand.
  const kept = columns.map((column, index) => [column, values[index]] as const).filter(([column]) => !unchanged || FLAGS.has(column))
  // Still what was read a moment ago, or someone else got there first.
  const still = columns.map((column) => `w.${column} IS ?`).join(' AND ')
  const update = db
    .prepare(`UPDATE wins AS w SET ${kept.map(([column]) => `${column} = ?`).join(', ')}, updated_at = datetime('now') WHERE w.id = ? AND ${still}${gated && goes && !was ? ` AND ${READY}` : ''} RETURNING id`)
    .bind(...kept.map(([, value]) => value), id, ...columns.map((column) => now.row[column] as string | number | null))
  const log = db
    .prepare(`INSERT INTO scout_history (change_id, entity, entity_id, action, actor_email, occurred_on) SELECT ?, 'win', ?, ?, ?, ? WHERE changes() = 1 AND ?`)
    .bind(`win:${crypto.randomUUID()}`, id, goes ? 'published' : 'unpublished', by, bostonToday(), Number(gated && was !== goes))
  const results = await db.batch<Record<string, unknown>>([update, log, db.prepare(`SELECT ${returning}, (SELECT ${READY} FROM wins w WHERE w.id = wins.id) AS _ready FROM wins WHERE id = ?`).bind(id)]).catch(explain)
  const row = results[2].results[0]
  if (!row) return null
  if (results[0].results.length) return row
  if (gated && goes && !was && !row._ready) throw new ApiError(422, NEEDS, { published: 'Not approved yet' })
  throw new ApiError(409, 'Someone changed this while you were working. Reload it and try again.')
}

// ---- What the portal shows ---------------------------------------------------------------------------

interface ReviewRow {
  id: number
  project: string
  team: string
  published: number
  placeholder: number
  version: number | null
  verified_by: string | null
  verified_at: string | null
  verified_evidence: string | null
  scout_by: string | null
  scout_at: string | null
  admin_by: string | null
  admin_at: string | null
  consented: number
}
const SELECT = `SELECT w.id, w.project, w.team, w.published, w.placeholder, v.version, v.verified_by, v.verified_at, v.verified_evidence, v.scout_by, v.scout_at, v.admin_by, v.admin_at, ${CONSENT} AS consented
  FROM wins w LEFT JOIN win_reviews v ON v.win_id = w.id`

/** Which wins have been checked, for the list. Anyone in the portal can see a win was checked, not how. */
export async function winMarks(db: D1Database, team: Team): Promise<WinMark[]> {
  const { results } = await db.prepare('SELECT v.win_id AS id, v.verified_by, v.verified_at, w.published, w.placeholder FROM win_reviews v JOIN wins w ON w.id = v.win_id WHERE v.verified_by IS NOT NULL').all<{ id: number; verified_by: string; verified_at: string; published: number; placeholder: number }>()
  return results.map((row) => ({ id: row.id, by: team.mate(row.verified_by), at: row.verified_at, published: onSite(row) }))
}

const names = (team: string): string[] => {
  try {
    return [...new Set((JSON.parse(team) as { name?: unknown }[]).map((person) => String(person.name ?? '').trim()).filter(Boolean))]
  } catch {
    return []
  }
}
const key = (name: string) => name.trim().toLowerCase()

/** Everything about one win's checks. `admin` is the portal account asking. */
export async function winCheck(db: D1Database, access: Access, admin: AdminSession, team: Team, id: number): Promise<WinCheck> {
  const row = await db.prepare(`${SELECT} WHERE w.id = ?`).bind(id).first<ReviewRow>()
  if (!row) throw new ApiError(404, 'Not found.')
  const { results: consents } = await db.prepare('SELECT person_name, status, evidence, recorded_by, updated_at FROM win_consents WHERE win_id = ? ORDER BY person_name').bind(id).all<{ person_name: string; status: 'given' | 'refused' | 'withdrawn'; evidence: string; recorded_by: string; updated_at: string }>()
  if (!access.scout && !canChange(admin, 'scouting')) throw new ApiError(403, 'Scouts and whoever runs Wins see how a win was checked.')
  const by = (email: string | null, at: string | null) => (email && at ? { by: team.mate(email), at } : null)
  const answered = new Map(consents.map((entry) => [key(entry.person_name), entry]))
  // Whoever is named, then anyone who answered and isn't.
  const people = [...names(row.team), ...consents.map((entry) => entry.person_name).filter((name) => !names(row.team).some((other) => key(other) === key(name)))]
  const live = onSite(row)
  return {
    id: row.id,
    version: row.version ?? 0,
    published: live,
    verified: row.verified_by ? { ...by(row.verified_by, row.verified_at)!, evidence: row.verified_evidence ?? '' } : null,
    consents: people.map((name) => {
      const entry = answered.get(key(name))
      return { name, status: entry?.status ?? 'pending', evidence: entry?.evidence ?? '' }
    }),
    consented: row.consented === 1,
    scout: by(row.scout_by, row.scout_at),
    admin: by(row.admin_by, row.admin_at),
    ready: row.consented === 1 && row.scout_by !== null && row.admin_by !== null,
    can: {
      check: access.scout,
      scout: access.scout && row.scout_by === null && !live,
      admin: access.role === 'admin' && row.consented === 1 && row.scout_by !== null && row.scout_by.toLowerCase() !== access.email && row.admin_by === null && !live,
      final: access.role === 'admin',
    },
  }
}

/** The approval itself: only for the words they were looking at, and the admin's only on top of someone else's. */
export const approveSql = (as: 'scout' | 'admin') =>
  as === 'scout'
    ? `INSERT INTO win_reviews (win_id, version, scout_by, scout_at) SELECT w.id, 0, ?1, datetime('now') FROM wins w WHERE w.id = ?2 AND (?3 = 0 OR EXISTS (SELECT 1 FROM win_reviews WHERE win_id = ?2))
       ON CONFLICT (win_id) DO UPDATE SET scout_by = excluded.scout_by, scout_at = excluded.scout_at WHERE version = ?3 AND scout_by IS NULL`
    : `UPDATE win_reviews SET admin_by = ?1, admin_at = datetime('now') WHERE win_id = ?2 AND version = ?3 AND scout_by IS NOT NULL AND scout_by <> ?1 AND admin_by IS NULL
       AND EXISTS (SELECT 1 FROM wins w WHERE w.id = ?2 AND ${CONSENT})`

/** A no, or a yes taken back: off the site at once, and an admin has to look again. `which` picks the wins. */
export function consentGone(db: D1Database, which: string, gate = '1'): D1PreparedStatement[] {
  return [
    db.prepare(`UPDATE wins SET published = 0, updated_at = datetime('now') WHERE published = 1 AND id IN (${which}) AND ${gate}`),
    db.prepare(`UPDATE win_reviews SET admin_by = NULL, admin_at = NULL WHERE win_id IN (${which}) AND ${gate}`),
  ]
}

/** Someone being removed: their contacts, and the member they are when it isn't one of those that says so. */
export interface Leaving {
  contacts: number[]
  member?: number
}

/**
 * Which consents (`c`, on a win or on content) are theirs, as a condition on `c`: the ones tied to them, and
 * the ones only typed under their name, which is how the Wins page records them. A name someone else in
 * People has too could be either of them, so those are left for a person to look at. The lookup sits in a
 * FROM because D1 refuses conditions nested over 100 deep, and one in a FROM doesn't count towards that.
 */
export function consentIsTheirs(table: 'win_consents' | 'content_consents', { contacts, member }: Leaving): string {
  const ids = contacts.map(Math.trunc).join(', ')
  const members = `SELECT m.id FROM members m WHERE m.id = ${member === undefined ? 'NULL' : Math.trunc(member)}
    OR EXISTS (SELECT 1 FROM contacts x WHERE x.id IN (${ids}) AND (x.member_id = m.id OR (x.member_id IS NULL AND x.email = m.email)))`
  const people = `SELECT x.id FROM contacts x WHERE x.id IN (${ids}) OR x.member_id IN (${members}) OR x.email IN (SELECT email FROM members WHERE id IN (${members}))`
  const named = SAME('o.name', 'c.person_name')
  return `c.rowid IN (SELECT id FROM (SELECT c.rowid AS id FROM ${table} c WHERE c.contact_id IN (${people}) OR (c.contact_id IS NULL
    AND (EXISTS (SELECT 1 FROM contacts o WHERE o.id IN (${people}) AND ${named}) OR EXISTS (SELECT 1 FROM members o WHERE o.id IN (${members}) AND ${named}))
    AND NOT EXISTS (SELECT 1 FROM contacts o WHERE o.id NOT IN (${people}) AND ${named})
    AND NOT EXISTS (SELECT 1 FROM members o WHERE o.id NOT IN (${members}) AND ${named}))))`
}

/** Someone erased comes off every win they agreed to be on, drafts too. The others' answers stand; the approvals don't. */
export function leaveWins(db: D1Database, who: Leaving, gate = '1'): D1PreparedStatement[] {
  const theirs = consentIsTheirs('win_consents', who)
  const mine = `SELECT c.win_id FROM win_consents c WHERE ${theirs}`
  return [
    db.prepare(
      `UPDATE wins SET published = 0, updated_at = datetime('now'), team = (SELECT COALESCE(json_group_array(json(p.value)), '[]') FROM json_each(wins.team) p
         WHERE NOT EXISTS (SELECT 1 FROM win_consents c WHERE c.win_id = wins.id AND ${theirs} AND ${SAME('c.person_name', "json_extract(p.value, '$.name')")}))
       WHERE id IN (${mine}) AND ${gate}`,
    ),
    db.prepare(`UPDATE win_reviews SET scout_by = NULL, scout_at = NULL, admin_by = NULL, admin_at = NULL WHERE win_id IN (${mine}) AND ${gate}`),
    db.prepare(`DELETE FROM win_consents AS c WHERE ${theirs} AND ${gate}`),
  ]
}

/** What a nomination's own consents say goes with it when it becomes a win. */
export const carryConsents = (item: number, win: string, by: string, gate: string) =>
  `INSERT OR IGNORE INTO win_consents (win_id, person_name, contact_id, status, evidence, recorded_by)
   SELECT ${win}, person_name, contact_id, 'given', evidence, ${lit(by)} FROM content_consents WHERE item_id = ${Math.trunc(item)} AND channel = 'wins_wall' AND status = 'given' AND ${gate}`
