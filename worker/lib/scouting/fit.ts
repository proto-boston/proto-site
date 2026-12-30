// The Fit Meter's arithmetic. A score needs enough evidence to show at all, and always comes with
// how much is known and how far the unknown could move it. It sorts a list for the people who can
// open those records; nothing in Scouting ever decides anything from it.

export interface Weighted {
  weight: number
  /** 0 to 100, or null while nothing is known. */
  rating: number | null
}

export interface Score {
  /** Hundredths of a point (0 to 10000), or null under the coverage a profile asks for. */
  score: number | null
  low: number
  high: number
  coverage: number
}

export function scoreOf(criteria: readonly Weighted[], minCoverage: number): Score {
  const total = criteria.reduce((sum, item) => sum + item.weight, 0)
  if (total === 0) return { score: null, low: 0, high: 10000, coverage: 0 }
  const known = criteria.reduce((sum, item) => sum + (item.rating === null ? 0 : item.weight), 0)
  const points = criteria.reduce((sum, item) => sum + item.weight * (item.rating ?? 0), 0)
  const low = Math.round((points * 100) / total)
  const high = Math.round(((points + 100 * (total - known)) * 100) / total)
  // Compared before rounding, so 59.996% is still under 60%.
  const enough = known > 0 && known * 100 >= minCoverage * total
  const score = enough ? Math.min(high, Math.max(low, Math.round((points * 100) / known))) : null
  return { score, low, high, coverage: Math.round((known * 10000) / total) }
}

/** The prototype's colors: green from 75, yellow from 50, red below. */
export const bandOf = (score: number | null): 'high' | 'medium' | 'low' | null => (score === null ? null : score >= 75 ? 'high' : score >= 50 ? 'medium' : 'low')

export const STALE_DAYS = 180

export interface AssessmentRow {
  id: number
  score: number | null
  low: number
  high: number
  coverage: number
}

/** An assessment as the meter shows it. `active` is false once its profile has newer weights. */
export const toMeter = (row: AssessmentRow, active: boolean) => {
  const score = row.score === null ? null : Math.round(row.score / 100)
  return { assessmentId: row.id || null, score, coverage: Math.round(row.coverage / 100), low: Math.round(row.low / 100), high: Math.round(row.high / 100), band: bandOf(score), olderWeights: !active }
}
