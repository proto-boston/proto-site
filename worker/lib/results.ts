// How a hackathon went, asked of everyone who was going once it's over. The site knows who went, with
// whom and when it ended, so one teammate's answer puts the win on the whole team's cards. Home asks
// as it's opened: nothing runs on a schedule, and nobody else's site is read but for the badge's icon.

import type { OpenResult } from '../../shared/home.ts'
import { bostonToday } from './dates.ts'
import { ApiError } from './http.ts'
import { findHackathons, type Reader, sameHackathon } from './studentDevpost.ts'

/** How long after it's over Home goes on asking, in days. Winners can take weeks to be announced. */
const ASKED_FOR = 90

/** One they were going to that's over and not answered for. Someone it turned down wasn't there. */
const OPEN = `FROM hackathon_entries e JOIN hackathons h ON h.id = e.hackathon_id
  WHERE e.student_id = ?1 AND e.result_at IS NULL AND e.application <> 'rejected' AND h.published = 1 AND h.ends < ?2 AND h.ends >= date(?2, '-${ASKED_FOR} days')`

/** The latest one to ask about, with who else the answer is for, or null. */
export async function openResult(db: D1Database, studentId: number, today = bostonToday()): Promise<OpenResult | null> {
  const row = await db
    .prepare(
      `SELECT h.id, h.name,
         COALESCE((SELECT t.name FROM team_members m JOIN teams t ON t.id = m.team_id WHERE m.hackathon_id = h.id AND m.student_id = ?1), '') AS team,
         (SELECT json_group_array(s.name) FROM team_members m JOIN team_members x ON x.team_id = m.team_id JOIN students s ON s.id = x.student_id
          WHERE m.hackathon_id = h.id AND m.student_id = ?1 AND x.student_id <> ?1) AS teammates
       ${OPEN} ORDER BY h.ends DESC, h.id DESC LIMIT 1`,
    )
    .bind(studentId, today)
    .first<{ id: number; name: string; team: string; teammates: string }>()
  return row && { ...row, teammates: JSON.parse(row.teammates) as string[] }
}

/** What they won there, on every teammate's card; or nothing, which answers only for them. */
export async function saveResult(db: D1Database, studentId: number, hackathonId: number, { prizes, project }: { prizes: string[]; project: string }, hackathons: Reader['hackathons'] = findHackathons, today = bostonToday()): Promise<void> {
  const at = await db.prepare(`SELECT h.name, h.ends, h.logo ${OPEN} AND h.id = ?3`).bind(studentId, today, hackathonId).first<{ name: string; ends: string; logo: string | null }>()
  if (!at) throw new ApiError(409, 'That one’s been answered, maybe by a teammate. Your wins are on your profile.')
  if (prizes.length === 0) {
    await db.prepare(`UPDATE hackathon_entries SET result_at = datetime('now') WHERE hackathon_id = ? AND student_id = ?`).bind(hackathonId, studentId).run()
    return
  }
  const icon = sameHackathon(await hackathons(at.name).catch(() => []), { name: at.name, day: at.ends })?.icon || at.logo || ''
  // Them, and everyone on their team there.
  const everyone = `SELECT ?1 AS id UNION SELECT x.student_id FROM team_members m JOIN team_members x ON x.team_id = m.team_id WHERE m.hackathon_id = ?2 AND m.student_id = ?1`
  await db.batch([
    ...prizes.map((prize) =>
      db
        .prepare(
          `INSERT INTO student_awards (student_id, source, hackathon, prize, project, icon, day)
           SELECT id, 'self', ?3, ?4, ?5, ?6, ?7 FROM (${everyone}) WHERE true ON CONFLICT DO NOTHING`,
        )
        .bind(studentId, hackathonId, at.name, prize, project, icon, at.ends),
    ),
    db.prepare(`UPDATE hackathon_entries SET result_at = datetime('now') WHERE hackathon_id = ?2 AND student_id IN (${everyone})`).bind(studentId, hackathonId),
  ])
}
