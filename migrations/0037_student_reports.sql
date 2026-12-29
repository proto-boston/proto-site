-- Reporting a card, and what the board can do about it (.plans/student-platform-spec.md, part 11).

-- Proto took the whole profile down: only they and their team still see it. Null when it's up.
ALTER TABLE students ADD COLUMN taken_down_at TEXT;
-- One picture hidden from everyone. A new one in its place is seen again.
ALTER TABLE student_photos ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
ALTER TABLE student_projects ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;

CREATE TABLE student_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  -- Who it's about, and who sent it. The second is only ever shown in the portal.
  student_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  reporter_id INTEGER REFERENCES students (id) ON DELETE SET NULL,
  -- One of REPORT_REASONS (shared/match.ts).
  reason TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  -- When someone on the board dealt with it, and who.
  closed_at TEXT,
  closed_by TEXT
);
-- One open report each: sending another replaces what the first said.
CREATE UNIQUE INDEX student_reports_open ON student_reports (student_id, reporter_id) WHERE closed_at IS NULL;
