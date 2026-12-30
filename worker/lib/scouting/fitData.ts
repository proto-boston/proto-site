import type { FitAnswer, FitCriterion, FitProfile, FitSummary } from '../../../shared/scouting.ts'
import { bostonToday } from '../dates.ts'
import { inList } from '../people.ts'
import { addDays, type Scouting } from './context.ts'
import { STALE_DAYS, toMeter } from './fit.ts'

// Reading the Fit Meter: the profiles someone can use, and each track's assessments.

interface VersionRow {
  id: number
  profile_key: string
  owner_email: string | null
  name: string
  description: string
  track_kind: FitProfile['trackKind']
  version: number
  status: string
  min_coverage: number
}

/** The team's official profiles and the viewer's own, each at its current version. */
export async function loadProfiles({ db, me }: Pick<Scouting, 'db' | 'me'>): Promise<FitProfile[]> {
  const [versions, criteria] = await db.batch([
    db.prepare(`SELECT * FROM fit_versions WHERE status = 'active' AND (owner_email IS NULL OR owner_email = ?) ORDER BY owner_email IS NOT NULL, id`).bind(me),
    db.prepare(`SELECT c.* FROM fit_criteria c JOIN fit_versions v ON v.id = c.fit_version_id WHERE v.status = 'active' AND (v.owner_email IS NULL OR v.owner_email = ?) ORDER BY c.position`).bind(me),
  ])
  const parts = criteria.results as unknown as (FitCriterion & { fit_version_id: number })[]
  return (versions.results as unknown as VersionRow[]).map((row) => ({
    key: row.profile_key,
    versionId: row.id,
    version: row.version,
    name: row.name,
    description: row.description,
    trackKind: row.track_kind,
    minCoverage: row.min_coverage,
    official: row.owner_email === null,
    mine: row.owner_email?.toLowerCase() === me,
    criteria: parts.filter((part) => part.fit_version_id === row.id).map(({ id, key, label, guidance, weight }) => ({ id, key, label, guidance, weight })),
  }))
}

interface AssessmentDbRow extends VersionRow {
  assessment_id: number
  track_id: number
  fit_version_id: number
  score: number | null
  low: number
  high: number
  coverage: number
  assessed_by: string
  assessed_at: string
}

/** Each track's latest assessment in every profile the viewer can use, with the ones before it. */
export async function fitSummaries({ db, team, me }: Scouting, trackIds: number[]): Promise<Map<number, FitSummary[]>> {
  const out = new Map<number, FitSummary[]>()
  if (trackIds.length === 0) return out
  const visible = `a.track_id IN ${inList(trackIds)} AND (v.owner_email IS NULL OR v.owner_email = ?)`
  const [assessments, answers] = await db.batch([
    db
      .prepare(`SELECT a.id AS assessment_id, a.track_id, a.fit_version_id, a.score, a.low, a.high, a.coverage, a.assessed_by, a.assessed_at, v.* FROM fit_assessments a JOIN fit_versions v ON v.id = a.fit_version_id WHERE ${visible} ORDER BY a.id DESC`)
      .bind(...trackIds, me),
    db
      .prepare(`SELECT n.*, c.label, c.weight FROM fit_answers n JOIN fit_criteria c ON c.id = n.criterion_id JOIN fit_assessments a ON a.id = n.assessment_id JOIN fit_versions v ON v.id = a.fit_version_id WHERE ${visible} ORDER BY c.position`)
      .bind(...trackIds, me),
  ])
  const cutoff = addDays(bostonToday(), -STALE_DAYS)
  const answerRows = answers.results as unknown as { assessment_id: number; criterion_id: number; rating: number | null; evidence_kind: string | null; evidence_ref: number | null; evidence_url: string | null; evidence_note: string; observed_on: string | null; label: string; weight: number }[]
  for (const row of assessments.results as unknown as AssessmentDbRow[]) {
    const list = out.get(row.track_id) ?? []
    out.set(row.track_id, list)
    const newer = list.find((entry) => entry.profileKey === row.profile_key)
    const meter = toMeter({ id: row.assessment_id, score: row.score, low: row.low, high: row.high, coverage: row.coverage }, row.status === 'active')
    if (newer) {
      newer.earlier.push({ id: row.assessment_id, score: meter.score, coverage: meter.coverage, at: row.assessed_at, by: team.mate(row.assessed_by) })
      continue
    }
    const given = answerRows.filter((entry) => entry.assessment_id === row.assessment_id)
    const mapped: FitAnswer[] = given.map((entry) => ({
      criterionId: entry.criterion_id,
      rating: entry.rating,
      evidenceKind: entry.evidence_kind,
      evidenceRef: entry.evidence_ref,
      evidenceUrl: entry.evidence_url,
      note: entry.evidence_note,
      observedOn: entry.observed_on,
      stale: entry.observed_on !== null && entry.observed_on < cutoff,
    }))
    list.push({
      profileKey: row.profile_key,
      profileName: row.name,
      versionId: row.fit_version_id,
      meter,
      missing: given.filter((entry) => entry.rating === null && entry.weight > 0).map((entry) => entry.label),
      staleEvidence: mapped.some((entry) => entry.stale),
      by: team.mate(row.assessed_by),
      at: row.assessed_at,
      answers: mapped,
      earlier: [],
    })
  }
  return out
}
