import assert from 'node:assert/strict'
import { test } from 'node:test'
import { migrationFiles, testDb } from '../testDb.ts'

// Scouting's migrations on a database that's already in use, as the live one is.

/** Every table with how many rows it holds. */
const counts = (raw: ReturnType<typeof testDb>['raw']) =>
  Object.fromEntries((raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[]).map(({ name }) => [name, (raw.prepare(`SELECT COUNT(*) AS n FROM "${name}"`).get() as { n: number }).n]))

test('they add to a database in use, change nobody’s record, and give nobody anything', () => {
  const { raw, exec, migrate } = testDb(35)
  exec(`
    INSERT INTO members (id, name, email, year, track, unsubscribe_token) VALUES (1, 'Maya', 'maya@bu.edu', 'Junior', 'Founder', 't1');
    INSERT INTO orgs (id, name, created_by) VALUES (1, 'Robotics', 'x');
    INSERT INTO contacts (id, name, email, kind, org_id, notes, created_by) VALUES (1, 'Leo', 'Leo@bu.edu', 'lead', 1, 'keep me', 'x'), (2, 'Maya B', 'MAYA@bu.edu', 'lead', NULL, '', 'x');
    INSERT INTO interactions (kind, happened_on, summary, contact_id, created_by) VALUES ('call', '2026-12-01', 'hi', 1, 'x');
    INSERT INTO follow_ups (title, due_on, owner_email, contact_id, created_by) VALUES ('later', '2027-01-01', 'a@bu.edu', 1, 'x');
    INSERT INTO asks (contact_id, to_email, to_name, request, owner_email) VALUES (1, 'leo@bu.edu', 'Leo', 'x', 'x');
    INSERT INTO admins (email, added_by, level) VALUES ('a@bu.edu', 'x', 'team');
    INSERT INTO role_holders (role_id, email) SELECT id, 'a@bu.edu' FROM roles LIMIT 1;`)
  const before = counts(raw)
  const people = JSON.stringify(raw.prepare('SELECT id, name, email, kind, org_id, notes, created_at FROM contacts ORDER BY id').all())
  for (const file of migrationFiles().filter((name) => Number(name.slice(0, 4)) >= 35)) migrate(file)
  const after = counts(raw)
  for (const [table, n] of Object.entries(before)) assert.equal(after[table], n, table)
  assert.equal(JSON.stringify(raw.prepare('SELECT id, name, email, kind, org_id, notes, created_at FROM contacts ORDER BY id').all()), people)
  // Still found whatever the capitals, and by the index.
  assert.equal((raw.prepare("SELECT id FROM contacts WHERE email = 'leo@BU.edu'").get() as { id: number }).id, 1)
  assert.match(JSON.stringify(raw.prepare("EXPLAIN QUERY PLAN SELECT id FROM contacts WHERE email = 'x'").all()), /contacts_email/)
  assert.deepEqual(raw.prepare('PRAGMA foreign_key_check').all(), [])
  assert.equal((raw.prepare('PRAGMA integrity_check').get() as { integrity_check: string }).integrity_check, 'ok')
  // Nobody is scouted, nobody has a new power, nothing is set to send.
  for (const table of ['scout_profiles', 'scout_tracks', 'scout_history', 'win_reviews', 'win_consents']) assert.equal(after[table], 0, table)
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM roles WHERE scouting <> '' OR content_access <> ''").get() as { n: number }).n, 0)
  assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM report_schedules WHERE enabled = 1').get() as { n: number }).n, 0)
  // Reports are set to Proto's own address and the board's edition, and still paused.
  assert.deepEqual(raw.prepare('SELECT DISTINCT email, edition FROM report_recipients').all().map((row) => ({ ...row })), [{ email: 'hello@proto.boston', edition: 'board' }])
})
