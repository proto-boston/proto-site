import { Hono } from 'hono'
import { assessmentInput, fitProfileInput, type FitAnswerInput } from '../../../shared/scouting.ts'
import { bostonToday } from '../../lib/dates.ts'
import { randomToken } from '../../lib/crypto.ts'
import { ApiError, idParam, readBody } from '../../lib/http.ts'
import { editableTrack, notFound, requireCan, requireScout } from '../../lib/scouting/access.ts'
import { addDays, scouting, type Scouting } from '../../lib/scouting/context.ts'
import { scoreOf, toMeter } from '../../lib/scouting/fit.ts'
import { fitSummaries, loadProfiles } from '../../lib/scouting/fitData.ts'
import type { AppEnv } from '../../types.ts'

// The Fit Meter: its profiles and each assessment. A profile's weights never change once people
// have scored with them. Changing them makes a new version, and older scores stay as they were.

const app = new Hono<AppEnv>()

app.get('/fit/profiles', async (c) => {
  const ctx = await scouting(c)
  requireScout(ctx.access)
  return c.json({ items: await loadProfiles(ctx) })
})

app.post('/fit/profiles', async (c) => {
  const ctx = await scouting(c)
  const { db, access, me } = ctx
  requireScout(access)
  const input = await readBody(c, fitProfileInput)
  const profiles = await loadProfiles(ctx)
  const base = input.key ? profiles.find((profile) => profile.key === input.key) : undefined
  if (input.key && !base) throw notFound()
  // Whose it is doesn't change with a new version: a personal profile can't turn into the team's.
  const official = base ? base.official : input.official
  if (official) requireCan(access, 'manage_fit', 'The Head of Scouting manages the team’s profiles. Make your own to try something out.')
  if (base && input.baseVersion !== base.version) throw new ApiError(409, 'This profile has changed since you opened it. Reload and try again.')
  const key = base?.key ?? `${official ? 'team' : 'own'}_${randomToken(8)}`
  const version = (base?.version ?? 0) + 1
  const commit = await ctx.commit()
  commit.first(
    `INSERT INTO fit_versions (profile_key, owner_email, name, description, track_kind, version, min_coverage, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [key, official ? null : me, input.name, input.description, input.trackKind, version, input.minCoverage, me],
    { entity: 'fit', action: base ? 'version_created' : 'profile_created', to: String(version) },
  )
  input.criteria.forEach((criterion, position) =>
    commit.and(`INSERT INTO fit_criteria (fit_version_id, key, label, guidance, weight, position) SELECT ${commit.newId}, ?, ?, ?, ?, ? WHERE ${commit.gate}`, [criterion.key, criterion.label, criterion.guidance, criterion.weight, position]),
  )
  commit
    .and(`UPDATE fit_versions SET status = 'retired' WHERE profile_key = ? AND status = 'active' AND ${commit.gate}`, [key])
    .and(`UPDATE fit_versions SET status = 'active', published_by = ?, published_at = datetime('now') WHERE id = ${commit.newId} AND ${commit.gate}`, [me])
  await commit.run()
  return c.json({ items: await loadProfiles({ db, me }), key }, 201)
})

app.delete('/fit/profiles/:key', async (c) => {
  const ctx = await scouting(c)
  requireScout(ctx.access)
  const profile = (await loadProfiles(ctx)).find((entry) => entry.key === c.req.param('key'))
  if (!profile) throw notFound()
  if (profile.official) requireCan(ctx.access, 'manage_fit')
  const commit = await ctx.commit()
  // Put away, not deleted: the scores made with it stay readable.
  await commit.first(`UPDATE fit_versions SET status = 'retired' WHERE id = ? AND status = 'active'`, [profile.versionId], { entity: 'fit', id: profile.versionId, action: 'profile_retired' }).run()
  return c.body(null, 204)
})

/** Evidence has to belong to this person, and be something this track's scouts can open. */
async function checkEvidence(ctx: Scouting, track: { id: number; contact_id: number }, answers: FitAnswerInput[]): Promise<void> {
  const queries: Record<string, string> = {
    artifact: 'SELECT 1 FROM scout_artifacts WHERE id = ? AND track_id = ? AND removed_at IS NULL',
    conversation: 'SELECT 1 FROM scout_conversations WHERE id = ? AND track_id = ?',
    participation: 'SELECT 1 FROM event_participation WHERE id = ? AND contact_id = ?',
  }
  const refs = answers.filter((answer) => answer.rating !== null && answer.evidenceKind && answer.evidenceKind !== 'link')
  if (!refs.length) return
  const results = await ctx.db.batch(refs.map((answer) => ctx.db.prepare(queries[answer.evidenceKind!]).bind(answer.evidenceRef, answer.evidenceKind === 'participation' ? track.contact_id : track.id)))
  if (results.some((result) => result.results.length === 0)) throw new ApiError(422, 'Some of that evidence isn’t on this person’s record.')
}

app.post('/tracks/:id/fit', async (c) => {
  const ctx = await scouting(c)
  const { me } = ctx
  const input = await readBody(c, assessmentInput)
  const track = await editableTrack(ctx.db, ctx.access, idParam(c))
  const profile = (await loadProfiles(ctx)).find((entry) => entry.versionId === input.versionId)
  if (!profile) throw new ApiError(409, 'This profile has newer weights. Reload and score with those.')
  if (profile.trackKind !== 'any' && profile.trackKind !== track.kind) throw new ApiError(422, `${profile.name} is for ${profile.trackKind}s.`)
  const known = new Set(profile.criteria.map((criterion) => criterion.id))
  if (input.answers.some((answer) => !known.has(answer.criterionId)) || new Set(input.answers.map((answer) => answer.criterionId)).size !== input.answers.length) throw new ApiError(400, 'Those answers don’t match this profile.')
  if (input.answers.some((answer) => answer.observedOn && answer.observedOn > bostonToday())) throw new ApiError(400, 'Evidence can’t be from a day that hasn’t happened.')
  await checkEvidence(ctx, track, input.answers)

  // Worked out here from the ratings. The page never sends a score.
  const answerFor = new Map(input.answers.map((answer) => [answer.criterionId, answer]))
  const score = scoreOf(profile.criteria.map((criterion) => ({ weight: criterion.weight, rating: answerFor.get(criterion.id)?.rating ?? null })), profile.minCoverage)
  if (input.preview) return c.json({ meter: toMeter({ id: 0, ...score }, true) })

  const commit = await ctx.commit()
  commit.first(
    `INSERT INTO fit_assessments (track_id, fit_version_id, score, low, high, coverage, supersedes_id, assessed_by)
     VALUES (?, ?, ?, ?, ?, ?, (SELECT MAX(a.id) FROM fit_assessments a JOIN fit_versions v ON v.id = a.fit_version_id WHERE a.track_id = ? AND v.profile_key = ?), ?)`,
    [track.id, profile.versionId, score.score, score.low, score.high, score.coverage, track.id, profile.key, me],
    // The history says it was reviewed. The score itself stays on the assessment, which has its own access.
    { entity: 'fit', trackId: track.id, action: 'assessed' },
  )
  for (const criterion of profile.criteria) {
    const answer = answerFor.get(criterion.id)
    const rated = answer?.rating !== null && answer?.rating !== undefined
    commit.and(
      `INSERT INTO fit_answers (assessment_id, fit_version_id, criterion_id, rating, evidence_kind, evidence_ref, evidence_url, evidence_note, observed_on) SELECT ${commit.newId}, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${commit.gate}`,
      [profile.versionId, criterion.id, answer?.rating ?? null, rated ? answer.evidenceKind : null, rated ? answer.evidenceRef : null, rated ? answer.evidenceUrl : null, answer?.note ?? '', rated ? answer.observedOn : null],
    )
  }
  await commit.run()
  return c.json({ items: (await fitSummaries(ctx, [track.id])).get(track.id) ?? [] }, 201)
})

/**
 * How a profile's past scores compare with what happened afterwards: did people who scored high
 * come back, or get connected? Totals only, for whoever tunes the weights. Each person counts by the
 * first score they were given, and only things that happened later count, so a score can't take
 * credit for what it already knew.
 */
app.get('/fit/profiles/:key/outcomes', async (c) => {
  const ctx = await scouting(c)
  requireCan(ctx.access, 'manage_fit')
  const key = c.req.param('key')
  if (!(await loadProfiles(ctx)).some((profile) => profile.key === key)) throw notFound()
  const days = Math.min(365, Math.max(7, Number(c.req.query('days')) || 60))
  const { results } = await ctx.db
    .prepare(
      `WITH first AS (SELECT MIN(a.id) AS id FROM fit_assessments a JOIN fit_versions v ON v.id = a.fit_version_id WHERE v.profile_key = ? AND a.score IS NOT NULL GROUP BY a.track_id),
         scored AS (SELECT a.track_id, a.score, date(a.assessed_at) AS day, p.contact_id FROM first JOIN fit_assessments a ON a.id = first.id JOIN scout_tracks t ON t.id = a.track_id JOIN scout_profiles p ON p.id = t.profile_id WHERE date(a.assessed_at) <= ?)
       SELECT CASE WHEN score >= 7500 THEN 'high' WHEN score >= 5000 THEN 'medium' ELSE 'low' END AS band, COUNT(*) AS people,
         SUM(EXISTS (SELECT 1 FROM event_participation e JOIN events v ON v.id = e.event_id WHERE e.contact_id = s.contact_id AND e.attendance = 'attended' AND v.date > s.day AND v.date <= date(s.day, ?))) AS attended,
         SUM((SELECT COUNT(*) FROM event_participation e JOIN events v ON v.id = e.event_id WHERE e.contact_id = s.contact_id AND e.attendance = 'attended' AND v.date > s.day AND v.date <= date(s.day, ?)) > 1) AS returned,
         SUM(EXISTS (SELECT 1 FROM scout_opportunities o WHERE o.track_id = s.track_id AND o.status = 'connected' AND o.connected_on > s.day AND o.connected_on <= date(s.day, ?))) AS connected
       FROM scored s GROUP BY 1`,
    )
    // Only people whose whole window has passed, or the newest would all look like misses.
    .bind(key, addDays(bostonToday(), -days), `+${days} days`, `+${days} days`, `+${days} days`)
    .all()
  return c.json({ days, bands: results })
})

export default app
