// What the live room may tell a visitor about where someone is. A place is named by a hash of its
// name (anchorOf), which anybody can work backwards from by guessing names, so a visitor is only told
// the ones the public page has too: public projects, and interests. Standing at a hackathon, in a
// team, at a search or by a project that isn't public is nobody else's to know.

import { anchorOf, projectKey } from '../../shared/live.ts'
import { DOMAINS } from '../../shared/match.ts'

export interface Shown {
  places: ReadonlySet<number>
  /** The projects themselves, by id. */
  projects: ReadonlySet<number>
}

/** Interests are the same list for everyone. "open" is everyone who fits none of them (OPEN in src/protoverse/cast.ts). */
const ALWAYS = [...DOMAINS, 'open'].map((topic) => anchorOf(`interests|${topic}`)).concat(anchorOf('projects|open'))
export const NOTHING: Shown = { places: new Set(ALWAYS), projects: new Set() }

export async function shownBy(db: D1Database): Promise<Shown> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.link FROM student_projects p JOIN students s ON s.id = p.student_id
       WHERE NOT p.hidden AND s.published_at IS NOT NULL AND s.taken_down_at IS NULL AND s.public = 1`,
    )
    .all<{ id: number; link: string }>()
  return { places: new Set([...ALWAYS, ...results.map((project) => anchorOf(`project|${projectKey(project)}`))]), projects: new Set(results.map(({ id }) => id)) }
}
