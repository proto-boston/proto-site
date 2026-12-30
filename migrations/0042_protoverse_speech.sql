-- Reports on speech bubbles in the live Protoverse (.plans/protoverse-spec.md, parts 8 and 9). What's
-- said isn't kept here: only what someone reports is, copied so the board can read it.

CREATE TABLE protoverse_speech (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  -- When it was said. One person speaks at most every two seconds, so this and who is enough to know it by.
  created_at TEXT NOT NULL,
  UNIQUE (student_id, created_at)
);

-- A report can be about one of those too. The rule that it's about exactly one thing is part of the
-- table, and SQLite can only change that by making the table again.
CREATE TABLE protoverse_reports_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  -- The one thing it's about: a post, a reply or something said.
  post_id INTEGER REFERENCES protoverse_posts (id) ON DELETE CASCADE,
  reply_id INTEGER REFERENCES protoverse_replies (id) ON DELETE CASCADE,
  speech_id INTEGER REFERENCES protoverse_speech (id) ON DELETE CASCADE,
  -- Only ever shown in the portal.
  reporter_id INTEGER REFERENCES students (id) ON DELETE SET NULL,
  -- One of REPORT_REASONS (shared/match.ts).
  reason TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  closed_at TEXT,
  closed_by TEXT,
  CHECK ((post_id IS NOT NULL) + (reply_id IS NOT NULL) + (speech_id IS NOT NULL) = 1)
);
INSERT INTO protoverse_reports_new (id, post_id, reply_id, reporter_id, reason, note, created_at, closed_at, closed_by)
SELECT id, post_id, reply_id, reporter_id, reason, note, created_at, closed_at, closed_by FROM protoverse_reports;
DROP TABLE protoverse_reports;
ALTER TABLE protoverse_reports_new RENAME TO protoverse_reports;

-- One open report each on each thing, so three reports means three people.
CREATE UNIQUE INDEX protoverse_reports_post ON protoverse_reports (post_id, reporter_id) WHERE closed_at IS NULL AND post_id IS NOT NULL;
CREATE UNIQUE INDEX protoverse_reports_reply ON protoverse_reports (reply_id, reporter_id) WHERE closed_at IS NULL AND reply_id IS NOT NULL;
CREATE UNIQUE INDEX protoverse_reports_speech ON protoverse_reports (speech_id, reporter_id) WHERE closed_at IS NULL AND speech_id IS NOT NULL;
