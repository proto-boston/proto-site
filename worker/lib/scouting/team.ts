import type { Mate } from '../../../shared/scouting.ts'
import { ApiError } from '../http.ts'
import { nameFromEmail } from '../roles.ts'
import { owners } from '../session.ts'

// Teammates by name, who's on the scouting team, and who a record can be handed to.

export interface Team {
  mate: (email: string) => Mate
  maybe: (email: string | null | undefined) => Mate | null
  /** People whose role makes them a scout or the Head, with that role. */
  roster: { email: string; role: 'scout' | 'head'; headline: string }[]
  heads: string[]
  /** Everyone who can hold a scouting record: the roster and full admins. */
  assignable: Set<string>
  /** Everyone who can sign in. */
  portal: Set<string>
}

export async function loadTeam(env: Env): Promise<Team> {
  const db = env.DB
  const [names, holders, admins] = await db.batch<Record<string, string>>([
    db.prepare(
      `SELECT email, COALESCE(NULLIF((SELECT display_name FROM profiles p WHERE p.email = e.email), ''),
         (SELECT name FROM admin_sessions s WHERE s.email = e.email AND s.name IS NOT NULL ORDER BY s.last_seen_at DESC LIMIT 1)) AS name,
         COALESCE((SELECT headline FROM profiles p WHERE p.email = e.email), '') AS headline
       FROM (SELECT lower(email) AS email FROM admins UNION SELECT lower(email) FROM admin_sessions UNION SELECT lower(email) FROM role_holders WHERE email IS NOT NULL) e`,
    ),
    db.prepare(
      `SELECT lower(h.email) AS email, MAX(CASE r.scouting WHEN 'head' THEN 2 WHEN 'scout' THEN 1 ELSE 0 END) AS rank, MAX(r.tier = 'president') AS president
       FROM role_holders h JOIN roles r ON r.id = h.role_id WHERE h.email IS NOT NULL GROUP BY lower(h.email)`,
    ),
    db.prepare('SELECT lower(email) AS email, level FROM admins'),
  ])
  const nameOf = new Map(names.results.map((row) => [row.email, row]))
  const own = owners(env)
  const portal = new Set([...own, ...admins.results.map((row) => row.email)])
  const roster = holders.results
    .filter((row) => Number(row.rank) > 0 && portal.has(row.email))
    .map((row) => ({ email: row.email, role: Number(row.rank) === 2 ? ('head' as const) : ('scout' as const), headline: nameOf.get(row.email)?.headline ?? '' }))
  const full = [...own, ...admins.results.filter((row) => row.level === 'admin').map((row) => row.email), ...holders.results.filter((row) => Number(row.president) && portal.has(row.email)).map((row) => row.email)]
  const mate = (email: string): Mate => ({ email: email.toLowerCase(), name: nameOf.get(email.toLowerCase())?.name || nameFromEmail(email) })
  roster.sort((a, b) => mate(a.email).name.localeCompare(mate(b.email).name))
  const heads = roster.filter((entry) => entry.role === 'head').map((entry) => entry.email)
  return {
    mate,
    maybe: (email) => (email ? mate(email) : null),
    roster,
    // With the seat empty, admins do the Head's part.
    heads: heads.length ? heads : full,
    assignable: new Set([...roster.map((entry) => entry.email), ...full]),
    portal,
  }
}

export function assertAssignable(team: Team, email: string, field = 'ownerEmail'): void {
  if (!team.assignable.has(email.toLowerCase())) throw new ApiError(422, 'That person isn’t on the scouting team.', { [field]: 'Pick a scout' })
}
