import { SIGNUP_KINDS, type FoundPerson, type SignupKind, type TrackKind } from '../../../shared/scouting.ts'
import { ApiError } from '../http.ts'
import { summarySql } from './access.ts'
import type { Scouting } from './context.ts'

// Everyone Proto already knows, whichever list they're in: members, contacts and leads, and people who
// only ever signed up for something. One person shows once, matched by email the way People does it.
// Looking never adds anyone. Everyone signed in to the portal can already open all of these lists.

/** Where each kind of sign-up is kept. Only a name and an email come over, never what someone wrote on a form. */
const TABLES: Record<SignupKind, string> = { rsvp: 'rsvps', founder: 'founder_applications', role: 'role_applications', fund: 'fund_interest', board: 'board_interest' }

interface Row {
  kind: string
  id: number
  name: string
  email: string
  off: number
}

export async function findPeople({ db, access }: Scouting, q: string): Promise<FoundPerson[]> {
  const words = q.toLowerCase()
  const match = `(instr(lower(name), ?1) > 0 OR instr(lower(email), ?1) > 0)`
  // Newest first, so with nothing typed yet it offers whoever turned up lately.
  const [members, contacts, ...signups] = await db.batch<Row>([
    db.prepare(`SELECT 'member' AS kind, id, name, lower(email) AS email, unsubscribed AS off FROM members WHERE ?1 = '' OR ${match} ORDER BY id DESC LIMIT 15`).bind(words),
    db
      .prepare(
        `SELECT kind, id, name, COALESCE(lower(email), '') AS email, 0 AS off FROM contacts c
         WHERE (?1 = '' OR ${match}) AND member_id IS NULL AND NOT EXISTS (SELECT 1 FROM members m WHERE m.email = c.email) ORDER BY id DESC LIMIT 15`,
      )
      .bind(words),
    ...SIGNUP_KINDS.map((kind) =>
      db
        .prepare(
          `SELECT '${kind}' AS kind, MAX(id) AS id, name, lower(email) AS email, 0 AS off FROM ${TABLES[kind]} s
           WHERE (?1 = '' OR ${match}) AND NOT EXISTS (SELECT 1 FROM members m WHERE m.email = s.email) AND NOT EXISTS (SELECT 1 FROM contacts c WHERE c.email = s.email)
           GROUP BY lower(email) ORDER BY id DESC LIMIT 15`,
        )
        .bind(words),
    ),
  ])
  const found = new Map<string, FoundPerson>()
  for (const row of [...members.results, ...contacts.results]) {
    const key = `${row.kind === 'member' ? 'm' : 'c'}${row.id}`
    found.set(key, { key, name: row.name, email: row.email, from: [row.kind], unsubscribed: row.off === 1, personId: null, tracks: [] })
  }
  for (const row of signups.flatMap((result) => result.results)) {
    const had = found.get(row.email)
    if (had) had.from.push(row.kind)
    else found.set(row.email, { key: `${row.kind}:${row.id}`, name: row.name, email: row.email, from: [row.kind], unsubscribed: false, personId: null, tracks: [] })
  }
  const items = [...found.values()].slice(0, 20)

  // Who's already here, as far as this viewer may know. Anyone else just looks new, and adding them asks the Head.
  const ids = (letter: string) => JSON.stringify(items.filter((item) => item.key.startsWith(letter) && !item.key.includes(':')).map((item) => Number(item.key.slice(1))))
  const { results } = await db
    .prepare(
      `SELECT c.id, c.member_id, m.id AS by_email, t.kind FROM contacts c LEFT JOIN members m ON m.email = c.email JOIN scout_profiles p ON p.contact_id = c.id JOIN scout_tracks t ON t.profile_id = p.id
       WHERE c.id IN (SELECT value FROM json_each(?1) UNION SELECT id FROM contacts WHERE member_id IN (SELECT value FROM json_each(?2))
         UNION SELECT x.id FROM members y JOIN contacts x ON x.email = y.email WHERE y.id IN (SELECT value FROM json_each(?2))) AND ${summarySql(access)}`,
    )
    .bind(ids('c'), ids('m'))
    .all<{ id: number; member_id: number | null; by_email: number | null; kind: TrackKind }>()
  for (const row of results) {
    const member = row.member_id ?? row.by_email
    const item = items.find((entry) => entry.key === `c${row.id}` || (member !== null && entry.key === `m${member}`))
    if (!item) continue
    item.personId = row.id
    item.tracks.push(row.kind)
  }
  return items
}

/** The key in People for a sign-up ("rsvp:12"), or who to add when they aren't there yet. */
export async function fromSignup(db: D1Database, key: string): Promise<{ personKey: string } | { name: string; email: string }> {
  const [kind, id] = key.split(':')
  const row = await db.prepare(`SELECT name, lower(email) AS email FROM ${TABLES[kind as SignupKind]} WHERE id = ?`).bind(Number(id)).first<{ name: string; email: string }>()
  if (!row) throw new ApiError(404, 'That sign-up isn’t there any more.')
  const known = await knownBy(db, row.email)
  return known ? { personKey: known.key } : row
}

/** Whoever in People has this email: the member first, as People does. */
export async function knownBy(db: D1Database, email: string): Promise<{ key: string; name: string } | null> {
  return db.prepare(`SELECT 'm' || id AS key, name FROM members WHERE email = ?1 UNION ALL SELECT 'c' || id, name FROM contacts WHERE email = ?1 LIMIT 1`).bind(email).first()
}
