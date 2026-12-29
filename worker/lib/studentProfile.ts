// What a student says about themselves, read the same way wherever it's shown: to them (lib/student.ts)
// and to others (lib/teams.ts). No email, so it can't slip out with the rest.

import type { Profile, Project } from '../../shared/home.ts'
import type { Pace, Prompt } from '../../shared/match.ts'
import { PHOTO_SQL, PROJECTS_SQL } from './studentPhotos.ts'

/** A JSON list column. A hand-edited row with bad JSON reads as empty. */
export function listOf(value: unknown): string[] {
  try {
    const parsed: unknown = JSON.parse(String(value))
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

/** For a query on `students s`: everything profileOf reads. */
export const PROFILE_SQL = `s.name, ${PHOTO_SQL}, s.year, s.major, s.pronouns, s.bio, s.icebreaker, s.answer, s.skills, s.brings, s.hopes,
  ${PROJECTS_SQL}, s.discord, s.instagram, s.x, s.linkedin, s.github, s.pace, s.wants`

export interface ProfileRow {
  name: string
  photo: string | null
  year: string
  major: string
  pronouns: string
  bio: string
  icebreaker: Prompt | ''
  answer: string
  skills: string
  brings: string
  hopes: string
  projects: string
  discord: string
  instagram: string
  x: string
  linkedin: string
  github: string
  pace: Pace
  wants: string
}

export const profileOf = (row: ProfileRow): Profile => ({
  name: row.name,
  photo: row.photo,
  year: row.year,
  major: row.major,
  pronouns: row.pronouns,
  bio: row.bio,
  icebreaker: row.icebreaker,
  answer: row.answer,
  skills: listOf(row.skills),
  brings: listOf(row.brings),
  hopes: row.hopes,
  projects: (JSON.parse(row.projects) as Project[]).toSorted((a, b) => a.id - b.id),
  discord: row.discord,
  instagram: row.instagram,
  x: row.x,
  linkedin: row.linkedin,
  github: row.github,
  pace: row.pace,
  wants: row.wants,
})
