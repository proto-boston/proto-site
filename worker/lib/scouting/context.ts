import type { Context } from 'hono'
import type { AppEnv } from '../../types.ts'
import { loadAccess, type Access } from './access.ts'
import { Commit } from './commit.ts'
import { loadTeam, type Team } from './team.ts'

/** What every Scouting route starts with. */
export interface Scouting {
  env: Env
  db: D1Database
  access: Access
  team: Team
  me: string
  /** `part` keeps two saves in one request apart. */
  commit: (part?: string) => Promise<Commit>
}

export async function scouting(c: Context<AppEnv>): Promise<Scouting> {
  const db = c.env.DB
  const key = c.req.header('Idempotency-Key')
  const [access, team] = await Promise.all([loadAccess(db, c.var.admin), loadTeam(c.env)])
  // A local stand-in account isn't in any table, but the person signed in can always hold work they may do.
  if (access.scout) team.assignable.add(access.email)
  return { env: c.env, db, access, team, me: access.email, commit: (part = '') => Commit.start(db, access.email, key ? key + part : null) }
}

export const monthRange = (month: string): { from: string; to: string } => {
  const [year, number] = month.split('-').map(Number)
  return { from: `${month}-01`, to: new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10) }
}
export const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
