// What people have said out loud in the live room, for ten minutes, so that a report has something to
// show. A reported line is copied to the site's database, where the board reads it (lib/reports.ts).

import type { ReportReason } from '../../shared/match.ts'
import { ApiError } from '../lib/http.ts'
import { type Member, takePart } from '../lib/verse.ts'

export const KEPT_FOR = 10 * 60_000

export interface Said {
  student: number
  text: string
  /** Milliseconds since 1970. */
  at: number
}

/** As much of a Durable Object's storage as this uses. */
export interface Store {
  sql: { exec: (query: string, ...values: (string | number)[]) => { toArray: () => Record<string, unknown>[] } }
  getAlarm: () => Promise<number | null>
  setAlarm: (at: number) => Promise<void>
}

export class Speech {
  private readonly store: Store

  constructor(store: Store) {
    this.store = store
    store.sql.exec('CREATE TABLE IF NOT EXISTS speech (id INTEGER PRIMARY KEY AUTOINCREMENT, student INTEGER NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL)')
  }

  add({ student, text, at }: Said): number {
    const [{ id }] = this.store.sql.exec('INSERT INTO speech (student, text, at) VALUES (?, ?, ?) RETURNING id', student, text, at).toArray()
    return id as number
  }

  /** Have the alarm go off when the oldest is ten minutes old. It's left alone if it's set, so one goes off at most every ten minutes. */
  async watch(at: number): Promise<void> {
    if ((await this.store.getAlarm()) === null) await this.store.setAlarm(at + KEPT_FOR)
  }

  find(id: number, now: number): Said | null {
    const [row] = this.store.sql.exec('SELECT student, text, at FROM speech WHERE id = ? AND at > ?', id, now - KEPT_FOR).toArray()
    return (row as unknown as Said | undefined) ?? null
  }

  /** The alarm: delete what's old, and come back only if something is left. */
  async forget(now: number): Promise<void> {
    this.store.sql.exec('DELETE FROM speech WHERE at <= ?', now - KEPT_FOR)
    const [{ oldest }] = this.store.sql.exec('SELECT MIN(at) AS oldest FROM speech').toArray()
    if (oldest !== null) await this.store.setAlarm((oldest as number) + KEPT_FOR)
  }
}

/** Copy the words and report them. Another from the same person, while the first is open, takes its place. */
export async function reportSpeech(db: D1Database, me: Member, said: Said | null, { reason, note }: { reason: ReportReason; note: string }): Promise<void> {
  await takePart(db, me)
  if (!said) throw new ApiError(404, 'That was too long ago to report.')
  if (said.student === me.id) throw new ApiError(400, 'That one’s yours.')
  const at = new Date(said.at).toISOString().slice(0, 19).replace('T', ' ')
  // Nobody speaks twice in a second, so who and when is enough to know it by.
  const row = await db
    .prepare('INSERT INTO protoverse_speech (student_id, text, created_at) SELECT id, ?2, ?3 FROM students WHERE id = ?1 ON CONFLICT (student_id, created_at) DO UPDATE SET text = text RETURNING id')
    .bind(said.student, said.text, at)
    .first<{ id: number }>()
  if (!row) throw new ApiError(404, 'They’ve left Proto.')
  await db
    .prepare(
      `INSERT INTO protoverse_reports (speech_id, reporter_id, reason, note) VALUES (?, ?, ?, ?)
       ON CONFLICT (speech_id, reporter_id) WHERE closed_at IS NULL AND speech_id IS NOT NULL DO UPDATE SET reason = excluded.reason, note = excluded.note, created_at = datetime('now')`,
    )
    .bind(row.id, me.id, reason, note)
    .run()
}
