-- Projects are links first (.plans/student-platform-spec.md, part 3): up to five, a picture if they like. A
-- student can connect their Devpost, which offers its projects and brings the prizes they won.

-- Their Devpost profile's address, or empty, and when it was last read. Null when Devpost hasn't let us.
ALTER TABLE students ADD COLUMN devpost TEXT NOT NULL DEFAULT '';
ALTER TABLE students ADD COLUMN devpost_read_at TEXT;
-- One person each, whoever connects it first.
CREATE UNIQUE INDEX students_devpost ON students (lower(devpost)) WHERE devpost <> '';

-- An uploaded picture is optional now, so its three columns can be empty: SQLite needs a new table for that.
CREATE TABLE student_projects_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  link TEXT NOT NULL DEFAULT '',
  -- Random, and new with each upload, as student_photos has it.
  key TEXT UNIQUE,
  content_type TEXT,
  bytes BLOB,
  -- Its picture on Devpost, for one featured from there and not given a picture here.
  cover TEXT NOT NULL DEFAULT '',
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO student_projects_new (id, student_id, title, link, key, content_type, bytes, hidden, created_at)
  SELECT id, student_id, title, link, key, content_type, bytes, hidden, created_at FROM student_projects;
DROP TABLE student_projects;
ALTER TABLE student_projects_new RENAME TO student_projects;
CREATE INDEX student_projects_student ON student_projects (student_id);

-- What's on their Devpost, to pick from.
CREATE TABLE student_devpost_projects (
  student_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  cover TEXT NOT NULL DEFAULT '',
  -- As the profile lists them.
  position INTEGER NOT NULL,
  PRIMARY KEY (student_id, url)
);

-- Prizes they've won, one row a prize.
CREATE TABLE student_awards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  hackathon TEXT NOT NULL,
  prize TEXT NOT NULL,
  -- The hackathon's icon on Devpost, or empty.
  icon TEXT NOT NULL DEFAULT '',
  project TEXT NOT NULL DEFAULT '',
  -- Where the win can be seen: the project on Devpost, or its page here. Empty for one they typed.
  link TEXT NOT NULL DEFAULT '',
  -- yyyy-mm-dd, or empty when it isn't known.
  day TEXT NOT NULL DEFAULT '',
  -- Read from their Devpost, taken from Proto's own wins, or typed by them.
  source TEXT NOT NULL CHECK (source IN ('devpost', 'proto', 'self')),
  -- They took it off their card. Kept, so reading Devpost again doesn't bring it back.
  removed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX student_awards_one ON student_awards (student_id, source, link, hackathon, prize);
