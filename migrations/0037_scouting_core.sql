-- One scouting profile per person; one builder and one prospect track at most.
CREATE TABLE scout_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contact_id INTEGER NOT NULL UNIQUE REFERENCES contacts (id) ON DELETE RESTRICT,
  headline TEXT NOT NULL DEFAULT '',
  project TEXT NOT NULL DEFAULT '',
  profile_url TEXT NOT NULL DEFAULT '',
  interests TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(interests)),
  do_not_contact INTEGER NOT NULL DEFAULT 0 CHECK (do_not_contact IN (0, 1)),
  -- How whoever linked them to a member knew it was the same person.
  member_evidence TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE scout_tracks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_id INTEGER NOT NULL REFERENCES scout_profiles (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('builder', 'prospect')),
  -- The last stage reached. Closing keeps it; the screen shows "Closed".
  stage TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'paused', 'closed')),
  close_reason TEXT NOT NULL DEFAULT '' CHECK (close_reason IN ('', 'declined', 'inactive', 'completed', 'other')),
  owner_email TEXT COLLATE NOCASE,
  -- team: every scout sees the summary · restricted: only its scouts and leadership know it exists.
  visibility TEXT NOT NULL DEFAULT 'team' CHECK (visibility IN ('team', 'restricted')),
  archived_at TEXT,
  -- Where this track came from. Per track: who referred a founder isn't builder information.
  source TEXT NOT NULL DEFAULT '',
  venture TEXT NOT NULL DEFAULT '',
  support_needs TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (profile_id, kind),
  CHECK ((state = 'closed') = (close_reason <> '')),
  -- Closing puts a record in the archive. Nothing closed sits among the work still going on.
  CHECK (state <> 'closed' OR archived_at IS NOT NULL),
  CHECK ((kind = 'builder' AND stage IN ('discovered', 'contacted', 'conversation', 'invited', 'engaged'))
      OR (kind = 'prospect' AND stage IN ('identified', 'researching', 'conversation', 'opportunity_identified', 'referral_review', 'connected')))
);
CREATE INDEX scout_tracks_list ON scout_tracks (kind, state, stage, id);
CREATE INDEX scout_tracks_owner ON scout_tracks (owner_email, state);
CREATE TABLE scout_collaborators (
  track_id INTEGER NOT NULL REFERENCES scout_tracks (id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  added_by TEXT NOT NULL COLLATE NOCASE,
  added_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (track_id, email)
);
CREATE INDEX scout_collaborators_email ON scout_collaborators (email);
-- Belongs to a track, so prospect links follow the prospect track's access.
CREATE TABLE scout_artifacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  track_id INTEGER NOT NULL REFERENCES scout_tracks (id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  url TEXT NOT NULL,
  added_by TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  removed_at TEXT,
  UNIQUE (track_id, url)
);
-- Every change to scouting data. Codes, dates, numbers, teammates and ids only: never note text.
CREATE TABLE scout_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  change_id TEXT NOT NULL UNIQUE,
  track_id INTEGER REFERENCES scout_tracks (id) ON DELETE CASCADE,
  entity TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  action TEXT NOT NULL,
  from_value TEXT NOT NULL DEFAULT '',
  to_value TEXT NOT NULL DEFAULT '',
  reason_code TEXT NOT NULL DEFAULT '',
  actor_email TEXT NOT NULL COLLATE NOCASE,
  credited_email TEXT COLLATE NOCASE,
  occurred_on TEXT NOT NULL CHECK (occurred_on IS date(occurred_on)),
  recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
  reverses_id INTEGER REFERENCES scout_history (id) ON DELETE SET NULL
);
CREATE INDEX scout_history_entity ON scout_history (entity, entity_id, id);
CREATE INDEX scout_history_metric ON scout_history (entity, action, to_value, occurred_on);
CREATE INDEX scout_history_track ON scout_history (track_id, id);
-- Giving someone a part in Scouting happens on the portal's Roles page. Written down here, whichever code does it.
CREATE TRIGGER scout_access_given AFTER INSERT ON role_holders
WHEN NEW.email IS NOT NULL AND EXISTS (SELECT 1 FROM roles WHERE id = NEW.role_id AND (scouting <> '' OR content_access <> ''))
BEGIN INSERT INTO scout_history (change_id, entity, entity_id, action, to_value, actor_email, occurred_on)
  VALUES ('access:' || lower(hex(randomblob(16))), 'access', NEW.role_id, 'given', NEW.email, NEW.created_by, date('now')); END;
CREATE TRIGGER scout_access_linked AFTER UPDATE OF email ON role_holders
WHEN NEW.email IS NOT OLD.email AND EXISTS (SELECT 1 FROM roles WHERE id = NEW.role_id AND (scouting <> '' OR content_access <> ''))
BEGIN INSERT INTO scout_history (change_id, entity, entity_id, action, from_value, to_value, actor_email, occurred_on)
  VALUES ('access:' || lower(hex(randomblob(16))), 'access', NEW.role_id, 'given', COALESCE(OLD.email, ''), COALESCE(NEW.email, ''), '', date('now')); END;
CREATE TRIGGER scout_access_taken AFTER DELETE ON role_holders
WHEN OLD.email IS NOT NULL AND EXISTS (SELECT 1 FROM roles WHERE id = OLD.role_id AND (scouting <> '' OR content_access <> ''))
BEGIN INSERT INTO scout_history (change_id, entity, entity_id, action, from_value, actor_email, occurred_on)
  VALUES ('access:' || lower(hex(randomblob(16))), 'access', OLD.role_id, 'taken', OLD.email, '', date('now')); END;
CREATE TRIGGER scout_access_role AFTER UPDATE OF scouting, content_access ON roles
WHEN NEW.scouting <> OLD.scouting OR NEW.content_access <> OLD.content_access
BEGIN INSERT INTO scout_history (change_id, entity, entity_id, action, from_value, to_value, actor_email, occurred_on)
  VALUES ('access:' || lower(hex(randomblob(16))), 'access', NEW.id, 'role', trim(OLD.scouting || ' ' || OLD.content_access), trim(NEW.scouting || ' ' || NEW.content_access), '', date('now')); END;
-- What erasing a person took out of past totals. No link to the person.
CREATE TABLE scout_metric_adjustments (
  month TEXT NOT NULL CHECK ((month || '-01') IS date(month || '-01')),
  metric TEXT NOT NULL,
  scout_email TEXT NOT NULL DEFAULT '' COLLATE NOCASE,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  PRIMARY KEY (month, metric, scout_email)
);
