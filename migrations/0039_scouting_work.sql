-- Conversations and private notes. Never edited: a correction is a new row that supersedes the old one.
CREATE TABLE scout_conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  track_id INTEGER REFERENCES scout_tracks (id) ON DELETE CASCADE,
  campus_id INTEGER REFERENCES campus_relationships (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('call', 'meeting', 'coffee', 'email', 'visit', 'note')),
  happened_on TEXT NOT NULL CHECK (happened_on IS date(happened_on)),
  body TEXT NOT NULL,
  -- Set only when a builder or campus conversation was also added to the shared CRM.
  shared_interaction_id INTEGER UNIQUE REFERENCES interactions (id) ON DELETE SET NULL,
  supersedes_id INTEGER UNIQUE REFERENCES scout_conversations (id) ON DELETE SET NULL,
  created_by TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK ((track_id IS NOT NULL) + (campus_id IS NOT NULL) = 1)
);
CREATE INDEX scout_conversations_track ON scout_conversations (track_id, happened_on);
CREATE INDEX scout_conversations_campus ON scout_conversations (campus_id, happened_on);
-- A month's numbers read that month, not every conversation there's been.
CREATE INDEX scout_conversations_day ON scout_conversations (happened_on);
CREATE TRIGGER scout_conversations_private BEFORE INSERT ON scout_conversations
WHEN NEW.shared_interaction_id IS NOT NULL AND EXISTS (SELECT 1 FROM scout_tracks t WHERE t.id = NEW.track_id AND t.kind = 'prospect')
BEGIN SELECT RAISE(ABORT, 'prospect conversations stay in Scouting'); END;
CREATE TRIGGER scout_conversations_private_update BEFORE UPDATE OF shared_interaction_id, track_id ON scout_conversations
WHEN NEW.shared_interaction_id IS NOT NULL AND EXISTS (SELECT 1 FROM scout_tracks t WHERE t.id = NEW.track_id AND t.kind = 'prospect')
BEGIN SELECT RAISE(ABORT, 'prospect conversations stay in Scouting'); END;
-- Next steps, independent tasks and finished work. Kept here, not in follow_ups, so Today and Activity can't reveal a prospect.
CREATE TABLE scout_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  track_id INTEGER REFERENCES scout_tracks (id) ON DELETE CASCADE,
  campus_id INTEGER REFERENCES campus_relationships (id) ON DELETE CASCADE,
  opportunity_id INTEGER REFERENCES scout_opportunities (id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (trim(title) <> ''),
  detail TEXT NOT NULL DEFAULT '',
  -- trov and meeting: work that lives elsewhere. Trov stays the source of truth for its tickets;
  -- this is only a link to one.
  source TEXT NOT NULL DEFAULT 'scouting' CHECK (source IN ('scouting', 'trov', 'meeting')),
  source_ref TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  due_on TEXT CHECK (due_on IS NULL OR due_on IS date(due_on)),
  owner_email TEXT NOT NULL COLLATE NOCASE,
  done_at TEXT,
  done_by TEXT COLLATE NOCASE,
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK ((track_id IS NOT NULL) + (campus_id IS NOT NULL) + (opportunity_id IS NOT NULL) <= 1),
  CHECK (source <> 'trov' OR source_ref <> ''),
  CHECK ((done_at IS NULL) = (done_by IS NULL))
);
-- One person's queue holds a Trov ticket once.
CREATE UNIQUE INDEX scout_tasks_trov ON scout_tasks (owner_email, source_ref) WHERE source = 'trov' AND done_at IS NULL;
CREATE INDEX scout_tasks_open ON scout_tasks (owner_email, due_on) WHERE done_at IS NULL;
CREATE INDEX scout_tasks_track ON scout_tasks (track_id);
CREATE INDEX scout_tasks_campus ON scout_tasks (campus_id);
CREATE INDEX scout_tasks_opportunity ON scout_tasks (opportunity_id);
CREATE TABLE scout_targets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  month TEXT NOT NULL CHECK (length(month) = 7 AND (month || '-01') IS date(month || '-01')),
  metric TEXT NOT NULL CHECK (metric IN ('builders_discovered', 'conversations', 'event_invitations', 'connections_made',
    'verified_attendance', 'returning_participants', 'campus_connected', 'content_published')),
  -- '' is the whole team.
  scout_email TEXT NOT NULL DEFAULT '' COLLATE NOCASE,
  target INTEGER CHECK (target BETWEEN 0 AND 100000),
  -- What a scout asked for, waiting on the Head. Only for their own target.
  proposed INTEGER CHECK (proposed BETWEEN 0 AND 100000),
  proposed_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  set_by TEXT NOT NULL COLLATE NOCASE,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (month, metric, scout_email),
  CHECK (target IS NOT NULL OR proposed IS NOT NULL),
  CHECK ((proposed IS NULL) = (proposed_at IS NULL)),
  CHECK (proposed IS NULL OR scout_email <> '')
);
-- Assigned objectives, and the team's monthly focus (no owner).
CREATE TABLE scout_objectives (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  month TEXT NOT NULL CHECK (length(month) = 7 AND (month || '-01') IS date(month || '-01')),
  owner_email TEXT COLLATE NOCASE,
  title TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  due_on TEXT CHECK (due_on IS NULL OR due_on IS date(due_on)),
  position INTEGER NOT NULL DEFAULT 0,
  done_at TEXT,
  archived_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX scout_objectives_month ON scout_objectives (month, owner_email);
CREATE TABLE scout_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK (type IN ('review', 'handoff', 'exchange', 'introduction', 'collaboration', 'content_support', 'general')),
  title TEXT NOT NULL CHECK (trim(title) <> ''),
  context TEXT NOT NULL DEFAULT '',
  from_email TEXT NOT NULL COLLATE NOCASE,
  to_email TEXT NOT NULL COLLATE NOCASE,
  due_on TEXT CHECK (due_on IS NULL OR due_on IS date(due_on)),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'accepted', 'declined', 'done', 'cancelled', 'expired')),
  track_id INTEGER REFERENCES scout_tracks (id) ON DELETE CASCADE,
  campus_id INTEGER REFERENCES campus_relationships (id) ON DELETE CASCADE,
  opportunity_id INTEGER REFERENCES scout_opportunities (id) ON DELETE CASCADE,
  content_id INTEGER REFERENCES content_items (id) ON DELETE CASCADE,
  objective_id INTEGER REFERENCES scout_objectives (id) ON DELETE CASCADE,
  -- A handoff moves the record from one owner to another; an exchange also moves a second record
  -- the other way. Who owned it when it was asked, so an old request can't move it later.
  from_owner TEXT COLLATE NOCASE,
  new_owner TEXT COLLATE NOCASE,
  swap_track_id INTEGER REFERENCES scout_tracks (id) ON DELETE CASCADE,
  swap_campus_id INTEGER REFERENCES campus_relationships (id) ON DELETE CASCADE,
  -- Either the recipient or the Head settles a transfer. Which one, and when.
  decided_by TEXT COLLATE NOCASE,
  decided_as TEXT CHECK (decided_as IN ('recipient', 'head')),
  decided_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (from_email <> to_email),
  CHECK ((track_id IS NOT NULL) + (campus_id IS NOT NULL) + (opportunity_id IS NOT NULL) + (content_id IS NOT NULL) + (objective_id IS NOT NULL) <= 1),
  CHECK (type NOT IN ('handoff', 'exchange') OR ((track_id IS NOT NULL) + (campus_id IS NOT NULL) + (objective_id IS NOT NULL) = 1
    AND from_owner IS NOT NULL AND new_owner IS NOT NULL AND from_owner <> new_owner)),
  CHECK ((type = 'exchange') = ((swap_track_id IS NOT NULL) + (swap_campus_id IS NOT NULL) = 1)),
  CHECK (swap_track_id IS NULL OR swap_track_id IS NOT track_id),
  CHECK (swap_campus_id IS NULL OR swap_campus_id IS NOT campus_id),
  CHECK (type NOT IN ('handoff', 'exchange') OR status NOT IN ('in_progress', 'accepted')),
  -- A transfer is only ever finished by a recorded decision that isn't the asker's own acceptance.
  CHECK (type NOT IN ('handoff', 'exchange') OR status <> 'done' OR (decided_by IS NOT NULL AND decided_as IS NOT NULL AND decided_at IS NOT NULL
    AND (decided_as = 'head' OR (decided_by = to_email AND decided_by <> from_email))))
);
CREATE UNIQUE INDEX scout_requests_track_handoff ON scout_requests (track_id) WHERE type IN ('handoff', 'exchange') AND status = 'open';
CREATE UNIQUE INDEX scout_requests_campus_handoff ON scout_requests (campus_id) WHERE type IN ('handoff', 'exchange') AND status = 'open';
CREATE UNIQUE INDEX scout_requests_objective_handoff ON scout_requests (objective_id) WHERE type IN ('handoff', 'exchange') AND status = 'open';
CREATE INDEX scout_requests_to ON scout_requests (to_email, status);
CREATE INDEX scout_requests_from ON scout_requests (from_email, status);
CREATE TRIGGER scout_requests_start BEFORE INSERT ON scout_requests
WHEN NEW.status <> 'open' OR NEW.decided_by IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'a request starts open'); END;
CREATE TRIGGER scout_requests_step BEFORE UPDATE OF status ON scout_requests
WHEN NEW.status <> OLD.status AND NOT (
     (OLD.status = 'open' AND NEW.status IN ('in_progress', 'accepted', 'declined', 'done', 'cancelled', 'expired'))
  OR (OLD.status = 'in_progress' AND NEW.status IN ('done', 'declined', 'cancelled', 'open'))
  OR (OLD.status = 'accepted' AND NEW.status IN ('done', 'cancelled', 'in_progress')))
BEGIN SELECT RAISE(ABORT, 'request step not allowed'); END;
CREATE TABLE scout_request_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL REFERENCES scout_requests (id) ON DELETE CASCADE,
  author_email TEXT NOT NULL COLLATE NOCASE,
  body TEXT NOT NULL CHECK (trim(body) <> ''),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX scout_request_messages_list ON scout_request_messages (request_id, id);
-- Announcements (everyone with Scouting access and the board view) and team notes (scouts only).
CREATE TABLE scout_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('announcement', 'team_note')),
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL CHECK (trim(body) <> ''),
  important INTEGER NOT NULL DEFAULT 0 CHECK (important IN (0, 1)),
  author_email TEXT NOT NULL COLLATE NOCASE,
  publish_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT,
  archived_at TEXT,
  supersedes_id INTEGER UNIQUE REFERENCES scout_posts (id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (kind <> 'announcement' OR trim(title) <> '')
);
CREATE INDEX scout_posts_list ON scout_posts (kind, archived_at, publish_at);
-- No text: what it says is built when read, after checking access again.
CREATE TABLE notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipient_email TEXT NOT NULL COLLATE NOCASE,
  type TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  dedupe_key TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  read_at TEXT,
  UNIQUE (recipient_email, dedupe_key)
);
CREATE INDEX notifications_unread ON notifications (recipient_email, id) WHERE read_at IS NULL;
