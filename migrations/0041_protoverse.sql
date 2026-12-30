-- The Protoverse (.plans/protoverse-spec.md, parts 7 and 9): what students post in the world, what
-- others say back, what they like, and what the board can do about any of it.

-- Their person, as JSON (lookInput in shared/protoverse.ts). Null until they change it.
ALTER TABLE students ADD COLUMN look TEXT;
-- Whether signed-out visitors see them. On until they turn it off, and setup says so.
ALTER TABLE students ADD COLUMN public INTEGER NOT NULL DEFAULT 1;
-- When the board stopped them posting. Null while they can.
ALTER TABLE students ADD COLUMN muted_at TEXT;

CREATE TABLE protoverse_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('update', 'help', 'drawing', 'talk')),
  text TEXT NOT NULL DEFAULT '',
  -- One of their own. The post stays when the project goes.
  project_id INTEGER REFERENCES student_projects (id) ON DELETE SET NULL,
  -- JSON list from DOMAINS (shared/match.ts).
  topics TEXT NOT NULL DEFAULT '[]',
  -- One digit a square (DRAWING in shared/protoverse.ts).
  drawing TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  solved_at TEXT,
  helper_id INTEGER REFERENCES students (id) ON DELETE SET NULL,
  -- Enough people reported it: only its author sees it until the board looks.
  hidden_at TEXT,
  -- The board took it down, and who did.
  removed_at TEXT,
  removed_by TEXT,
  -- Its author took it down. The row stays so the hourly limit still counts it, and its words stay
  -- only if it had been reported.
  deleted_at TEXT
);
-- How many they've posted this hour.
CREATE INDEX protoverse_posts_student ON protoverse_posts (student_id, created_at);
CREATE INDEX protoverse_posts_project ON protoverse_posts (project_id);

CREATE TABLE protoverse_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES protoverse_posts (id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  hidden_at TEXT,
  removed_at TEXT,
  removed_by TEXT,
  deleted_at TEXT
);
CREATE INDEX protoverse_replies_post ON protoverse_replies (post_id);
CREATE INDEX protoverse_replies_student ON protoverse_replies (student_id, created_at);

-- One each. The count is never shown: enough of them and the world makes the project brighter.
CREATE TABLE protoverse_likes (
  project_id INTEGER NOT NULL REFERENCES student_projects (id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  PRIMARY KEY (project_id, student_id)
);
CREATE INDEX protoverse_likes_student ON protoverse_likes (student_id);

CREATE TABLE protoverse_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  -- The one thing it's about: a post or a reply.
  post_id INTEGER REFERENCES protoverse_posts (id) ON DELETE CASCADE,
  reply_id INTEGER REFERENCES protoverse_replies (id) ON DELETE CASCADE,
  -- Only ever shown in the portal.
  reporter_id INTEGER REFERENCES students (id) ON DELETE SET NULL,
  -- One of REPORT_REASONS (shared/match.ts).
  reason TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  closed_at TEXT,
  closed_by TEXT,
  CHECK ((post_id IS NULL) <> (reply_id IS NULL))
);
-- One open report each on each thing, so three reports means three people.
CREATE UNIQUE INDEX protoverse_reports_post ON protoverse_reports (post_id, reporter_id) WHERE closed_at IS NULL AND post_id IS NOT NULL;
CREATE UNIQUE INDEX protoverse_reports_reply ON protoverse_reports (reply_id, reporter_id) WHERE closed_at IS NULL AND reply_id IS NOT NULL;

-- For their mail: someone answered a post of theirs, or thanked them for an answer.
CREATE TABLE protoverse_news (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  -- Who it's for.
  student_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('reply', 'thanks')),
  post_id INTEGER NOT NULL REFERENCES protoverse_posts (id) ON DELETE CASCADE,
  from_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  reply_id INTEGER REFERENCES protoverse_replies (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  read_at TEXT
);
CREATE INDEX protoverse_news_student ON protoverse_news (student_id, id);
-- A question thanks one person at a time.
CREATE UNIQUE INDEX protoverse_news_thanks ON protoverse_news (post_id) WHERE kind = 'thanks';
