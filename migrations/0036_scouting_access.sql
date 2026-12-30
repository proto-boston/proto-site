-- What holding a role allows in Scouting. Everyone starts with nothing; presidents assign it.
ALTER TABLE roles ADD COLUMN scouting TEXT NOT NULL DEFAULT '' CHECK (scouting IN ('', 'scout', 'head'));
ALTER TABLE roles ADD COLUMN content_access TEXT NOT NULL DEFAULT '' CHECK (content_access IN ('', 'reviewer', 'publisher'));

-- Team totals, kept until anything in Scouting changes (worker/lib/scouting/cache.ts). Numbers only.
CREATE TABLE scout_totals (key TEXT PRIMARY KEY, stamp TEXT NOT NULL, value TEXT NOT NULL CHECK (json_valid(value))) WITHOUT ROWID;

-- What leadership can change without a deploy: who may do what, which opportunities need a review,
-- the dashboard's main cards. A missing row means the default in shared/scouting.ts.
CREATE TABLE scout_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL CHECK (json_valid(value)),
  version INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT NOT NULL COLLATE NOCASE,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
