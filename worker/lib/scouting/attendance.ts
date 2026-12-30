import { bostonDay } from '../dates.ts'
import type { Incoming } from '../../../shared/checkinFile.ts'

// ---- Whose answer it is --------------------------------------------------------------------------------

export type Match =
  | { status: 'person'; contactId: number; participationId: number | null }
  /** A member nobody has a contact for yet. They're someone we know; theirs is made when the answer is saved. */
  | { status: 'member'; memberId: number; participationId: null }
  /** Nobody in People has that email. Kept on the event by name, and not counted as a person. */
  | { status: 'walk_in'; participationId: number | null }
  | { status: 'unclear'; reason: string }

/** Settled, with a contact to put it on or nobody at all. */
export type Landing = Extract<Match, { status: 'person' | 'walk_in' }>

interface Known {
  id: number
  email: string
}

/** Matches answers to people by email alone. A name is never enough: it goes to someone to settle. */
export class Matcher {
  private readonly byEmail = new Map<string, Set<number>>()
  private readonly names = new Map<string, number>()
  private readonly onEvent = new Map<number, number>()
  private readonly walkIns = new Map<string, number>()
  /** Who's here by name alone, and when each answered, where an answer said. */
  private readonly nameless = new Map<string, (string | null)[]>()
  /** Members with no contact, by email. */
  private readonly members = new Map<string, number>()

  /** Looks up only the people in `rows`, so an answer costs a few rows and not everyone in People. */
  static async load(db: D1Database, eventId: number, rows: readonly Incoming[]): Promise<Matcher> {
    const emails = JSON.stringify([...new Set(rows.map((row) => row.email).filter(Boolean))])
    const nameless = JSON.stringify([...new Set(rows.filter((row) => !row.email).map((row) => row.name.toLowerCase()))])
    const wanted = '(SELECT value FROM json_each(?1))'
    const [contacts, linked, present, members, people, here] = await db.batch([
      db.prepare(`SELECT id, lower(email) AS email FROM contacts WHERE email IN ${wanted}`).bind(emails),
      db.prepare(`SELECT c.id, lower(m.email) AS email FROM members m JOIN contacts c ON c.member_id = m.id WHERE m.email IN ${wanted}`).bind(emails),
      db
        .prepare(
          `SELECT id, contact_id, lower(walk_in_email) AS email FROM event_participation WHERE event_id = ?2 AND walk_in_email IN ${wanted}
           UNION ALL SELECT id, contact_id, NULL FROM event_participation WHERE event_id = ?2 AND contact_id IN
             (SELECT id FROM contacts WHERE email IN ${wanted} UNION SELECT c.id FROM members m JOIN contacts c ON c.member_id = m.id WHERE m.email IN ${wanted})`,
        )
        .bind(emails, eventId),
      db.prepare(`SELECT m.id, lower(m.email) AS email FROM members m WHERE m.email IN ${wanted} AND NOT EXISTS (SELECT 1 FROM contacts c WHERE c.member_id = m.id OR c.email = m.email)`).bind(emails),
      // Names aren't indexed, so everyone is only read when an answer has nothing else to go by.
      ...(nameless === '[]' ? [] : [db.prepare(`SELECT lower(trim(name)) AS name, COUNT(*) AS n FROM (SELECT name FROM contacts UNION ALL SELECT name FROM members) WHERE lower(trim(name)) IN ${wanted} GROUP BY 1`).bind(nameless),
        db
          .prepare(
            `SELECT lower(trim(name)) AS name, occurred_at AS at FROM event_import_rows WHERE event_id = ?2 AND kind = 'checkin' AND email IS NULL AND lower(trim(name)) IN ${wanted}
             UNION ALL SELECT lower(trim(walk_in_label)), NULL FROM event_participation WHERE event_id = ?2 AND attendance = 'attended' AND contact_id IS NULL AND walk_in_email IS NULL AND lower(trim(walk_in_label)) IN ${wanted}`,
          )
          .bind(nameless, eventId),
      ]),
    ])
    const matcher = new Matcher()
    for (const row of [...contacts.results, ...linked.results] as unknown as Known[]) matcher.byEmail.set(row.email, (matcher.byEmail.get(row.email) ?? new Set()).add(row.id))
    for (const row of (here?.results ?? []) as { name: string; at: string | null }[]) matcher.nameless.set(row.name, [...(matcher.nameless.get(row.name) ?? []), row.at])
    for (const row of members.results as unknown as Known[]) matcher.members.set(row.email, row.id)
    for (const row of (people?.results ?? []) as { name: string; n: number }[]) matcher.names.set(row.name, row.n)
    for (const row of present.results as { id: number; contact_id: number | null; email: string | null }[]) {
      if (row.contact_id !== null) matcher.onEvent.set(row.contact_id, row.id)
      else if (row.email) matcher.walkIns.set(row.email, row.id)
    }
    return matcher
  }

  /** Remember a row just added, so the next answer from the same person finds it. */
  async landed(db: D1Database, eventId: number, match: Landing, row: Incoming): Promise<void> {
    if (match.status === 'walk_in' && !row.email) return
    const [column, value] = match.status === 'person' ? (['contact_id', match.contactId] as const) : (['walk_in_email', row.email] as const)
    const made = await db.prepare(`SELECT id FROM event_participation WHERE event_id = ? AND ${column} = ?`).bind(eventId, value).first<{ id: number }>()
    if (!made) return
    if (match.status === 'person') {
      this.onEvent.set(match.contactId, made.id)
      if (row.email) this.byEmail.set(row.email, new Set([match.contactId]))
    }
    else this.walkIns.set(row.email, made.id)
  }

  /** The same answer that already came another way: the form's script and its sheet give it different ids. */
  repeated(row: Incoming): boolean {
    if (row.email || !row.name) return false
    const at = (stamp: string) => Date.parse(`${stamp.replace(' ', 'T')}Z`)
    return (this.nameless.get(row.name.toLowerCase()) ?? []).some((stamp) => stamp !== null && Math.abs(at(stamp) - at(row.at)) <= SAME_ANSWER)
  }
  /** A name that has now answered, for the rest of the file. */
  answered(row: Incoming): void {
    if (!row.email && row.name) this.nameless.set(row.name.toLowerCase(), [...(this.nameless.get(row.name.toLowerCase()) ?? []), row.at])
  }

  match(row: Incoming): Match {
    if (row.email) {
      const ids = [...(this.byEmail.get(row.email) ?? [])]
      const already = ids.filter((id) => this.onEvent.has(id))
      if (already.length === 1) return { status: 'person', contactId: already[0], participationId: this.onEvent.get(already[0])! }
      if (ids.length === 1) return { status: 'person', contactId: ids[0], participationId: null }
      if (ids.length > 1) return { status: 'unclear', reason: 'More than one person in People has that email' }
      const member = this.members.get(row.email)
      if (member !== undefined && !this.walkIns.has(row.email)) return { status: 'member', memberId: member, participationId: null }
      return { status: 'walk_in', participationId: this.walkIns.get(row.email) ?? null }
    }
    if (this.names.has(row.name.toLowerCase())) return { status: 'unclear', reason: 'Only a name, and someone in People has it' }
    // Two people can share a name, and one person can answer twice. Only someone who was there knows which.
    if (this.nameless.has(row.name.toLowerCase())) return { status: 'unclear', reason: 'Someone by that name is already here, and there’s no email to tell them apart' }
    return { status: 'walk_in', participationId: null }
  }
}
/** How far apart one answer's two times can be. */
const SAME_ANSWER = 60_000

/** A check-in answered on another day isn't proof of being at this one. Half past midnight still counts as the night. */
export function onTheDay(at: string, eventDate: string): boolean {
  const earlier = new Date(Date.parse(`${at.replace(' ', 'T')}Z`) - 4 * 3_600_000).toISOString().slice(0, 19).replace('T', ' ')
  return bostonDay(at) === eventDate || bostonDay(earlier) === eventDate
}
