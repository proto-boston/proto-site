// What a student says about themselves, read the same way wherever it's shown: to them (lib/student.ts)
// and to others (lib/teams.ts). No email, so it can't slip out with the rest.

import type { Award, Profile, Project } from '../../shared/home.ts'
import type { Pace } from '../../shared/match.ts'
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

/** For a query on `students s`: the prizes on their card, as JSON. */
const AWARDS_SQL = `(SELECT json_group_array(json_object('id', a.id, 'hackathon', a.hackathon, 'prize', a.prize, 'icon', a.icon, 'project', a.project, 'link', a.link, 'day', a.day))
  FROM student_awards a WHERE a.student_id = s.id AND NOT a.removed
    -- One they typed gives way to the same one read from Devpost or taken from the board's wins.
    AND NOT (a.source = 'self' AND EXISTS (SELECT 1 FROM student_awards b WHERE b.student_id = a.student_id AND b.source <> 'self' AND lower(b.hackathon) = lower(a.hackathon) AND lower(b.prize) = lower(a.prize)))) AS awards`

/** For a query on `students s`: everything profileOf reads. */
export const PROFILE_SQL = `s.name, ${PHOTO_SQL}, s.year, s.major, s.pronouns, s.bio, s.skills, s.brings, s.hopes,
  ${PROJECTS_SQL}, ${AWARDS_SQL}, s.devpost, s.discord, s.instagram, s.x, s.linkedin, s.github, s.pace, s.wants`

export interface ProfileRow {
  name: string
  photo: string | null
  year: string
  major: string
  pronouns: string
  bio: string
  skills: string
  brings: string
  hopes: string
  projects: string
  awards: string
  devpost: string
  discord: string
  instagram: string
  x: string
  linkedin: string
  github: string
  pace: Pace
  wants: string
}

/** `own` when it's for the student themselves: then a project Proto has hidden is there, without its picture. */
export const profileOf = (row: ProfileRow, own = false): Profile => ({
  name: row.name,
  photo: row.photo,
  year: row.year,
  major: row.major,
  pronouns: row.pronouns,
  bio: row.bio,
  skills: listOf(row.skills),
  brings: listOf(row.brings),
  hopes: row.hopes,
  projects: (JSON.parse(row.projects) as (Omit<Project, 'hidden'> & { hidden: number })[])
    .filter(({ hidden }) => own || !hidden)
    .toSorted((a, b) => a.id - b.id)
    .map(({ hidden, ...project }) => (hidden ? { ...project, picture: '', hidden: true } : project)),
  awards: (JSON.parse(row.awards) as Award[]).toSorted((a, b) => b.day.localeCompare(a.day) || a.id - b.id),
  devpost: row.devpost,
  discord: row.discord,
  instagram: row.instagram,
  x: row.x,
  linkedin: row.linkedin,
  github: row.github,
  pace: row.pace,
  wants: row.wants,
})
