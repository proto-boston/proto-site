import { bostonToday } from '../dates.ts'
import { ApiError } from '../http.ts'
import { sha256 } from '../crypto.ts'
import { lit } from './access.ts'

// The one way Scouting writes. Everything a change does goes in a single batch, in this order:
//
//   1. the change itself, only if the record is still at the version the person was looking at
//   2. its history row, only if step 1 changed something
//   3. everything else (moving tasks, telling people), only if that history row is there
//
// So a stale or repeated request changes nothing, records nothing and notifies nobody.

type Param = string | number | null

export interface Change {
  entity: 'track' | 'person' | 'campus' | 'task' | 'conversation' | 'engagement' | 'checkin' | 'opportunity' | 'request' | 'objective' | 'target' | 'post' | 'fit' | 'content' | 'report' | 'setting' | 'win' | 'retention'
  /** Left out when the first statement creates the record. `{ sql }` finds one made in this same batch. */
  id?: number | { sql: string }
  trackId?: number | null | 'new' | { sql: string }
  action: string
  from?: string
  to?: string
  reason?: string
  /** Whose numbers it counts toward, when it does. */
  credited?: string | null
  on?: string
}

const STALE = 'Someone changed this while you were working. Reload it and try again.'

/** What a rule in the database says when it stops something the service didn't catch first. */
const RULES: [string, 409 | 422, string][] = [
  ['scout_history.change_id', 409, 'That was already saved.'],
  ['confirmed interest required', 422, 'Record that they’re interested first.'],
  ['publication consent missing', 422, 'Everyone in it has to agree to this first.'],
  ['current revision is not approved', 422, 'This version hasn’t been approved.'],
  ['already on the event', 409, 'This person is already on the event under another record. Link the two in their profile.'],
  ['prospect conversations stay', 422, 'A prospect’s conversations stay in Scouting.'],
  ['step not allowed', 409, 'It has moved on since. Reload it and try again.'],
  ['UNIQUE constraint', 409, 'That already exists.'],
  ['CHECK constraint', 422, 'That isn’t possible right now. Reload and try again.'],
  ['FOREIGN KEY', 409, 'Something this points at no longer exists.'],
]

export function explain(error: unknown): never {
  if (error instanceof ApiError) throw error
  const text = error instanceof Error ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ''}` : String(error)
  const rule = RULES.find(([part]) => text.includes(part))
  if (rule) throw new ApiError(rule[1], rule[2])
  throw error
}

export class Commit {
  private readonly statements: D1PreparedStatement[] = []
  private extra = 0

  private readonly db: D1Database
  readonly actor: string
  private readonly change: string

  private constructor(db: D1Database, actor: string, change: string) {
    this.db = db
    this.actor = actor
    this.change = change
  }

  /** `key` is the page's Idempotency-Key: the same key from the same person saves once. */
  static async start(db: D1Database, actor: string, key?: string | null): Promise<Commit> {
    return new Commit(db, actor.toLowerCase(), await sha256(key ? `${actor.toLowerCase()}|${key}` : crypto.randomUUID()))
  }

  /** True inside the batch once the change has gone through. Put it in every later statement. */
  get gate(): string {
    return `EXISTS (SELECT 1 FROM scout_history WHERE change_id = ${lit(this.change)})`
  }
  /** The id of the record the first statement created. */
  get newId(): string {
    return `(SELECT entity_id FROM scout_history WHERE change_id = ${lit(this.change)})`
  }

  private record(change: Change, when: string, key: string): void {
    const params: Param[] = [key]
    const value = (entry: number | null | { sql: string }): string => {
      if (typeof entry === 'object' && entry !== null) return entry.sql
      params.push(entry)
      return '?'
    }
    const track = change.trackId === 'new' ? 'last_insert_rowid()' : value(change.trackId ?? null)
    params.push(change.entity)
    const id = change.id === undefined ? (key === this.change ? 'last_insert_rowid()' : this.newId) : value(change.id)
    params.push(change.action, change.from ?? '', change.to ?? '', change.reason ?? '', this.actor, change.credited ?? null, change.on ?? bostonToday())
    this.statements.push(
      this.db
        .prepare(
          `INSERT INTO scout_history (change_id, track_id, entity, entity_id, action, from_value, to_value, reason_code, actor_email, credited_email, occurred_on)
           SELECT ?, ${track}, ?, ${id}, ?, ?, ?, ?, ?, ?, ? WHERE ${when}`,
        )
        .bind(...params),
    )
  }

  /** The change itself: an UPDATE guarded by its version, or the INSERT of a new record. */
  first(sql: string, params: Param[], change: Change): this {
    if (this.statements.length) throw new Error('first() starts a commit')
    this.statements.push(this.db.prepare(sql).bind(...params))
    // The same key a second time runs into change_id's UNIQUE and undoes the whole batch, so a
    // retry can't repeat the statements that come after.
    this.record(change, `(changes() = 1 OR ${this.gate})`, this.change)
    return this
  }
  /** Another statement. Its SQL has to include `gate`. */
  and(sql: string, params: Param[] = []): this {
    if (!sql.includes(this.change)) throw new Error('A later statement needs the gate')
    this.statements.push(this.db.prepare(sql).bind(...params))
    return this
  }
  /** Statements built elsewhere (lib/scouting/people.ts), already gated. */
  add(statements: readonly D1PreparedStatement[]): this {
    this.statements.push(...statements)
    return this
  }
  /** A second history row, for a change that touches two records. */
  also(change: Change): this {
    this.record(change, this.gate, `${this.change}.${++this.extra}`)
    return this
  }
  /** Tell people, once each. Never the person who did it, and never any text about the record. */
  notify(to: readonly (string | null | undefined)[], type: string, entity: string, id?: number | { sql: string }): this {
    for (const email of new Set(to.map((entry) => entry?.toLowerCase()))) {
      if (!email || email === this.actor) continue
      this.and(
        `INSERT OR IGNORE INTO notifications (recipient_email, type, entity, entity_id, dedupe_key)
         SELECT ?, ?, ?, ${id === undefined ? this.newId : typeof id === 'object' ? id.sql : '?'}, ? WHERE ${this.gate}`,
        [email, type, entity, ...(typeof id === 'number' ? [id] : []), `${type}:${this.change}`],
      )
    }
    return this
  }

  /** Run it all, or none of it. Answers with the record's id. */
  async run(): Promise<number> {
    const check = this.db.prepare(`SELECT entity_id AS id FROM scout_history WHERE change_id = ?`).bind(this.change)
    const results = await this.db.batch<{ id: number }>([...this.statements, check]).catch(explain)
    const done = results.at(-1)?.results[0]
    if (!done) throw new ApiError(409, STALE)
    return done.id
  }
}
