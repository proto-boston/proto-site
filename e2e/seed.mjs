// The made-up database behind the browser tests, the demo, the stress test and the free-plan measurements.
import { createHash } from 'node:crypto'

/** A scouting team that can sign in with the cookie value e2e-<name>, three events, an organization and a member. */
export function teamSql() {
  const team = [
    ['head', 'Hana Cole', 'team', 'head', ''],
    ['ana', 'Ana Reyes', 'team', 'scout', ''],
    ['ben', 'Ben Osei', 'team', 'scout', ''],
    ['board', 'Bea Lund', 'board', '', ''],
    ['community', 'Cam Diaz', 'board', '', ''],
    ['reviewer', 'Rui Costa', 'team', '', 'reviewer'],
    ['publisher', 'Pia Novak', 'team', '', 'publisher'],
    ['admin', 'Ada Park', 'admin', '', ''],
    ['plain', 'Pat Moss', 'team', '', ''],
    ['cleo', 'Cleo Marsh', 'team', 'scout', ''],
    ['dev', 'Dev Shah', 'team', 'scout', ''],
  ]
  const day = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
  return [
    'DELETE FROM events;',
    ...team.flatMap(([id, name, level, scouting, content], index) => [
      `INSERT INTO admins (email, added_by, level, areas) VALUES ('${id}@example.com', 'e2e', '${level}', '${id === 'community' ? 'community' : ''}');`,
      `INSERT INTO admin_sessions (token_hash, email, google_sub, name, expires_at) VALUES ('${createHash('sha256').update(`e2e-${id}`).digest('hex')}', '${id}@example.com', 'e2e-${id}', '${name}', datetime('now', '+7 days'));`,
      ...(scouting || content ? [`INSERT INTO roles (id, title, tier, scouting, content_access, published) VALUES (${900 + index}, 'E2E ${id}', 'team', '${scouting}', '${content}', 0);`, `INSERT INTO role_holders (role_id, email) VALUES (${900 + index}, '${id}@example.com');`] : []),
    ]),
    ...[['ana', 'Founders and hackathon regulars'], ['ben', 'Developer tools and open source'], ['cleo', 'Campus clubs and content'], ['dev', 'Hardware and robotics']].map(([id, line]) => `INSERT INTO profiles (email, headline, updated_by) VALUES ('${id}@example.com', '${line}', 'e2e');`),
    ...[[-7, 1], [-1, 2], [6, 3]].map(([days, n]) => `INSERT INTO events (kind, title, date, time, place, placeholder) VALUES ('Build Night', 'Spring Build Night ${n}', '${day(days)}', '6 PM', 'Spark!', 0);`),
    `INSERT INTO orgs (name, kind, created_by) VALUES ('Student Robotics Society', 'campus', 'e2e');`,
    `INSERT INTO members (name, email, year, track, unsubscribe_token) VALUES ('Maya Brooks', 'maya@example.com', 'Junior', 'Founder', 'e2e-maya');`,
  ].join('\n')
}

/** Thousands of people, and everything Scouting would hold about them. */
export function bulkSql(PEOPLE) {
  const each = (count, insert) => `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${count}) ${insert}`
  const OWNER = `CASE i % 5 WHEN 0 THEN 'head' WHEN 1 THEN 'ana' WHEN 2 THEN 'ben' WHEN 3 THEN 'cleo' ELSE 'dev' END || '@example.com'`
  const day = (sql) => `date('now', ${sql})`
  const third = Math.floor(PEOPLE / 3)
  return [
    each(PEOPLE, `INSERT INTO contacts (id, name, email, kind, created_by) SELECT 10000 + i, 'Person ' || i, CASE WHEN i % 4 THEN 'p' || i || '@example.com' END, 'lead', 'stress' FROM n`),
    each(PEOPLE, `INSERT INTO scout_profiles (id, contact_id, headline, project, created_by) SELECT 10000 + i, 10000 + i, 'Project ' || i, 'Something about ' || i, 'stress' FROM n`),
    each(PEOPLE, `INSERT INTO scout_tracks (id, profile_id, kind, stage, owner_email, source, created_by) SELECT 10000 + i, 10000 + i, 'builder', CASE i % 5 WHEN 0 THEN 'discovered' WHEN 1 THEN 'contacted' WHEN 2 THEN 'conversation' WHEN 3 THEN 'invited' ELSE 'engaged' END, ${OWNER}, 'Source ' || (i % 12), 'stress' FROM n`),
    each(third, `INSERT INTO scout_tracks (id, profile_id, kind, stage, visibility, owner_email, created_by) SELECT 50000 + i, 10000 + i * 3, 'prospect', 'researching', CASE i % 10 WHEN 0 THEN 'restricted' ELSE 'team' END, ${OWNER}, 'stress' FROM n`),
    each(PEOPLE, `INSERT INTO scout_history (change_id, track_id, entity, entity_id, action, to_value, actor_email, credited_email, occurred_on) SELECT 's' || i, 10000 + i, 'track', 10000 + i, 'created', 'builder', ${OWNER}, ${OWNER}, ${day("'-' || (i % 90) || ' days'")} FROM n`),
    each(PEOPLE * 3, `INSERT INTO scout_conversations (track_id, kind, happened_on, body, created_by) SELECT 10001 + i % ${PEOPLE}, 'call', ${day("'-' || (i % 120) || ' days'")}, 'Talked about ' || i, ${OWNER} FROM n`),
    each(PEOPLE, `INSERT INTO scout_tasks (track_id, title, due_on, owner_email, created_by) SELECT 10000 + i, 'Follow up ' || i, ${day("(i % 40 - 10) || ' days'")}, ${OWNER}, 'stress' FROM n WHERE i % 2`),
    each(40, `INSERT INTO events (id, kind, title, date, time, place, placeholder) SELECT 1000 + i, 'Build Night', 'Night ' || i, ${day("'-' || (i * 5) || ' days'")}, '6 PM', 'x', 0 FROM n`),
    each(PEOPLE * 6, `INSERT OR IGNORE INTO event_participation (event_id, contact_id, invited_by, invited_on, attendance, method, evidence, recorded_by, recorded_at, credited_email) SELECT 1001 + (i * 7) % 40, 10001 + i % ${PEOPLE}, ${OWNER}, ${day("'-30 days'")}, CASE WHEN i % 2 THEN 'attended' ELSE '' END, CASE WHEN i % 2 THEN 'form' ELSE '' END, 'x', 'x', datetime('now'), ${OWNER} FROM n`),
    each(third, `INSERT INTO scout_opportunities (track_id, type, title, owner_email, created_by) SELECT 50000 + i, 'mentorship', 'Opportunity ' || i, ${OWNER}, 'stress' FROM n`),
    each(PEOPLE, `INSERT INTO fit_assessments (track_id, fit_version_id, score, low, high, coverage, assessed_by) SELECT 10000 + i, (SELECT id FROM fit_versions WHERE profile_key = 'build_night'), (i * 37) % 10000, 0, 10000, 8000, ${OWNER} FROM n`),
    each(400, `INSERT INTO scout_requests (type, title, from_email, to_email) SELECT 'general', 'Request ' || i, 'ana@example.com', 'ben@example.com' FROM n`),
    each(400, `INSERT INTO notifications (recipient_email, type, entity, entity_id, dedupe_key) SELECT 'ana@example.com', 'assigned', 'track', 10000 + i, 's' || i FROM n`),
    each(600, `INSERT INTO campus_relationships (kind, title, owner_email, created_by) SELECT 'collaboration', 'Collaboration ' || i, ${OWNER}, 'stress' FROM n`),
    each(500, `INSERT INTO content_items (id, kind, channel, status, owner_email) SELECT 1000 + i, 'photo', 'instagram', 'submitted', ${OWNER} FROM n`),
    each(500, `INSERT INTO content_revisions (item_id, revision, title, created_by) SELECT 1000 + i, 1, 'Post ' || i, ${OWNER} FROM n`),
  ].map((sql) => `${sql};`).join('\n')
}
