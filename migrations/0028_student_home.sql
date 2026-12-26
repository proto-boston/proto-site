-- The student home (/home): sign in, say which hackathon you're going to and what you want out of
-- it, find teammates, and plan the weekend together. shared/home.ts has the API, shared/match.ts
-- how people are matched, worker/lib/teams.ts how two people become a team.

-- Who's sponsoring, one line each ("Anthropic: Best use of Claude"), and the most people the
-- hackathon lets on a team. Both are edited in the portal.
ALTER TABLE hackathons ADD COLUMN sponsors TEXT NOT NULL DEFAULT '[]';
ALTER TABLE hackathons ADD COLUMN team_max INTEGER NOT NULL DEFAULT 4;

-- Someone who signed in to the student home, with the profile they carry to every hackathon.
-- Separate from `members` (the mailing list) and `admins` (the portal): signing in here gives no
-- access to either.
CREATE TABLE students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  -- Google's stable account id and picture. Google's tokens are never stored.
  google_sub TEXT NOT NULL,
  avatar_url TEXT,
  show_photo INTEGER NOT NULL DEFAULT 1,
  name TEXT NOT NULL,
  year TEXT NOT NULL DEFAULT '',
  major TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  -- JSON list of PARTS (shared/match.ts): what they bring to a team.
  brings TEXT NOT NULL DEFAULT '[]',
  discord TEXT NOT NULL DEFAULT '',
  linkedin TEXT NOT NULL DEFAULT '',
  github TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Signed-in students. The cookie holds a random token; only its SHA-256 is stored here.
CREATE TABLE student_sessions (
  token_hash TEXT PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);
CREATE INDEX student_sessions_student ON student_sessions (student_id);

-- One student's card in one hackathon's directory: what they want out of that weekend.
CREATE TABLE hackathon_entries (
  hackathon_id INTEGER NOT NULL REFERENCES hackathons (id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  goal TEXT NOT NULL CHECK (goal IN ('learn', 'compete', 'win')),
  -- JSON lists: TOPICS they want to build in, and PARTS they want in a teammate.
  topics TEXT NOT NULL DEFAULT '[]',
  needs TEXT NOT NULL DEFAULT '[]',
  building TEXT NOT NULL DEFAULT '',
  -- How many teammates they want, while they have no team. A team has its own size_goal.
  looking INTEGER NOT NULL DEFAULT 3,
  -- Off keeps the card out of the directory: going, but not looking to be found.
  visible INTEGER NOT NULL DEFAULT 1,
  -- They've sent the hackathon's own application.
  applied INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (hackathon_id, student_id)
);
CREATE INDEX hackathon_entries_student ON hackathon_entries (student_id);

-- One person asking another to team up. A team only ever comes from one of these being accepted.
CREATE TABLE team_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hackathon_id INTEGER NOT NULL REFERENCES hackathons (id) ON DELETE CASCADE,
  from_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  to_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  note TEXT NOT NULL DEFAULT '',
  -- closed: the team filled up before it was answered.
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'withdrawn', 'closed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  answered_at TEXT,
  CHECK (from_id <> to_id)
);
-- One open ask at a time in each direction.
CREATE UNIQUE INDEX team_requests_open ON team_requests (hackathon_id, from_id, to_id) WHERE status = 'pending';
CREATE INDEX team_requests_to ON team_requests (to_id, status);

CREATE TABLE teams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hackathon_id INTEGER NOT NULL REFERENCES hackathons (id) ON DELETE CASCADE,
  -- The request that made the team. Unique, so accepting twice can't make two.
  request_id INTEGER NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  idea TEXT NOT NULL DEFAULT '',
  -- JSON list of the sponsors' names whose prizes the team is going for.
  prizes TEXT NOT NULL DEFAULT '[]',
  -- How many people the team wants to be, up to the hackathon's team_max.
  size_goal INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE team_members (
  team_id INTEGER NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  hackathon_id INTEGER NOT NULL REFERENCES hackathons (id) ON DELETE CASCADE,
  -- What they're doing that weekend, in their words.
  part TEXT NOT NULL DEFAULT '',
  -- They've said yes to the roster and the plan as they stand. Any change to either clears it.
  confirmed INTEGER NOT NULL DEFAULT 0,
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (team_id, student_id),
  -- One team each per hackathon, whatever two people accept at the same moment.
  UNIQUE (hackathon_id, student_id)
);

CREATE TABLE team_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  owner_id INTEGER REFERENCES students (id) ON DELETE SET NULL,
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX team_tasks_team ON team_tasks (team_id);
