CREATE TABLE report_schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL UNIQUE CHECK (kind IN ('weekly', 'monthly')),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  weekday INTEGER CHECK (weekday BETWEEN 0 AND 6),
  month_day INTEGER CHECK (month_day BETWEEN 1 AND 28),
  -- Words from leadership for the next report. Used once, then cleared.
  next_note TEXT NOT NULL DEFAULT '',
  local_hour INTEGER NOT NULL DEFAULT 9 CHECK (local_hour BETWEEN 0 AND 23),
  version INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT NOT NULL COLLATE NOCASE,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK ((kind = 'weekly' AND weekday IS NOT NULL AND month_day IS NULL) OR (kind = 'monthly' AND month_day IS NOT NULL AND weekday IS NULL))
);
CREATE TABLE report_recipients (
  schedule_id INTEGER NOT NULL REFERENCES report_schedules (id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  edition TEXT NOT NULL CHECK (edition IN ('scouts', 'board')),
  added_by TEXT NOT NULL COLLATE NOCASE,
  PRIMARY KEY (schedule_id, email)
);
CREATE TABLE report_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  schedule_id INTEGER NOT NULL REFERENCES report_schedules (id) ON DELETE RESTRICT,
  period_start TEXT NOT NULL CHECK (period_start IS date(period_start)),
  period_end TEXT NOT NULL CHECK (period_end IS date(period_end)),
  revision INTEGER NOT NULL DEFAULT 1,
  -- stopped: the schedule was paused before it had all gone out.
  status TEXT NOT NULL DEFAULT 'building' CHECK (status IN ('building', 'sending', 'sent', 'partial', 'failed', 'stopped')),
  -- The finished totals. Nobody scouted is ever named. A scout's own numbers sit under their email
  -- and leave out of the board's edition.
  data TEXT CHECK (data IS NULL OR json_valid(data)),
  leadership_note TEXT NOT NULL DEFAULT '',
  lease_until TEXT,
  error_code TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at TEXT,
  UNIQUE (schedule_id, period_start, revision),
  CHECK (period_end >= period_start),
  CHECK (status IN ('building', 'failed', 'stopped') OR data IS NOT NULL)
);
CREATE INDEX report_runs_pending ON report_runs (status, lease_until);
CREATE TABLE report_deliveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id INTEGER NOT NULL REFERENCES report_runs (id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  edition TEXT NOT NULL CHECK (edition IN ('scouts', 'board')),
  -- accepted: our email service took it, which isn't proof it arrived · logged: no email key here,
  -- so nothing left.
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'logged', 'failed', 'skipped')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT,
  error_code TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (run_id, email)
);
CREATE INDEX report_deliveries_pending ON report_deliveries (status, next_attempt_at);
-- Both start paused, set to go to Proto's own address. It's a shared mailbox, so it only gets the board's edition.
INSERT INTO report_schedules (kind, weekday, updated_by) VALUES ('weekly', 1, 'setup');
INSERT INTO report_schedules (kind, month_day, updated_by) VALUES ('monthly', 1, 'setup');
INSERT INTO report_recipients (schedule_id, email, edition, added_by) SELECT id, 'hello@proto.boston', 'board', 'setup' FROM report_schedules;
