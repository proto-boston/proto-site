import { bostonToday } from '../dates.ts'

// Totals over the whole team read thousands of rows, and most page views come between changes. So a
// total is kept until anything in Scouting changes. Every change writes a history row (commit.ts), so
// the newest history id says whether a kept total still stands. What changes without one (an event's
// date, a member deleted in People) shows within ten minutes.
//
// Only numbers go in here, never a name or a note, and `key` has to hold everything the total depends on,
// the viewer's own access included.

export async function kept<T>(db: D1Database, key: string, work: () => Promise<T>): Promise<T> {
  const row = await db
    .prepare('SELECT (SELECT MAX(id) FROM scout_history) AS last, (SELECT stamp FROM scout_totals WHERE key = ?1) AS stamp, (SELECT value FROM scout_totals WHERE key = ?1) AS value')
    .bind(key)
    .first<{ last: number | null; stamp: string | null; value: string | null }>()
  // Taken before the work: a change made meanwhile leaves this out of date rather than wrongly fresh.
  const stamp = `${row?.last ?? 0}|${bostonToday()}|${Math.floor(Date.now() / 600_000)}`
  if (row?.value && row.stamp === stamp) return JSON.parse(row.value) as T
  const value = await work()
  await db.prepare('INSERT INTO scout_totals (key, stamp, value) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET stamp = excluded.stamp, value = excluded.value').bind(key, stamp, JSON.stringify(value)).run()
  return value
}
