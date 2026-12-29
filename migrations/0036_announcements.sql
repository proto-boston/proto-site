-- What the board tells students on the student home (.plans/student-platform-spec.md, part 10): written in
-- the portal, a banner on Home until it's read, and kept in their mail.

CREATE TABLE announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  -- A picture's address and a link, or empty.
  picture TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '',
  -- Only the students going to this one, or null for everyone.
  hackathon_id INTEGER REFERENCES hackathons (id) ON DELETE CASCADE,
  -- The last day it's a banner, yyyy-mm-dd, or empty for as long as it's the newest.
  ends TEXT NOT NULL DEFAULT '',
  -- How many people it was also emailed to; null when it wasn't.
  emailed INTEGER,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE announcement_reads (
  announcement_id INTEGER NOT NULL REFERENCES announcements (id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  read_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (announcement_id, student_id)
);
CREATE INDEX announcement_reads_student ON announcement_reads (student_id);

-- Emailed ones are list mail, so there's a way off the list. The token is made the first time one goes out.
ALTER TABLE students ADD COLUMN unsubscribed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE students ADD COLUMN unsubscribe_token TEXT;
CREATE UNIQUE INDEX students_unsubscribe_token ON students (unsubscribe_token);
