-- Campus organizations and collaborations share one relationship view, as in the prototype.
CREATE TABLE campus_relationships (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('organization', 'collaboration')),
  org_id INTEGER UNIQUE REFERENCES orgs (id) ON DELETE RESTRICT,
  title TEXT NOT NULL DEFAULT '',
  project TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL DEFAULT 'identified' CHECK (stage IN ('identified', 'contacted', 'talking', 'introductions_pending', 'connected')),
  state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'paused', 'closed')),
  owner_email TEXT COLLATE NOCASE,
  archived_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (state <> 'closed' OR archived_at IS NOT NULL),
  CHECK ((kind = 'organization' AND org_id IS NOT NULL) OR (kind = 'collaboration' AND org_id IS NULL AND title <> ''))
);
CREATE INDEX campus_relationships_list ON campus_relationships (kind, state, stage, id);
-- Scouts who look after it together with its owner.
CREATE TABLE campus_scouts (
  relationship_id INTEGER NOT NULL REFERENCES campus_relationships (id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  added_by TEXT NOT NULL COLLATE NOCASE,
  PRIMARY KEY (relationship_id, email)
);
-- The organizations in a collaboration.
CREATE TABLE campus_orgs (
  relationship_id INTEGER NOT NULL REFERENCES campus_relationships (id) ON DELETE CASCADE,
  org_id INTEGER NOT NULL REFERENCES orgs (id) ON DELETE RESTRICT,
  PRIMARY KEY (relationship_id, org_id)
);
CREATE INDEX campus_orgs_org ON campus_orgs (org_id);
-- An organization's representatives, or the people in a collaboration.
CREATE TABLE campus_people (
  relationship_id INTEGER NOT NULL REFERENCES campus_relationships (id) ON DELETE CASCADE,
  contact_id INTEGER NOT NULL REFERENCES contacts (id) ON DELETE CASCADE,
  part TEXT NOT NULL,
  ended_on TEXT CHECK (ended_on IS NULL OR ended_on IS date(ended_on)),
  PRIMARY KEY (relationship_id, contact_id)
);
CREATE INDEX campus_people_contact ON campus_people (contact_id);
CREATE TABLE campus_events (
  relationship_id INTEGER NOT NULL REFERENCES campus_relationships (id) ON DELETE CASCADE,
  event_id INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  PRIMARY KEY (relationship_id, event_id)
);
CREATE TABLE scout_opportunities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  track_id INTEGER NOT NULL REFERENCES scout_tracks (id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('mentorship', 'vc_introduction', 'founders_circle', 'private_event', 'technical_collaborator', 'other')),
  title TEXT NOT NULL,
  context TEXT NOT NULL DEFAULT '',
  owner_email TEXT NOT NULL COLLATE NOCASE,
  status TEXT NOT NULL DEFAULT 'needs_discussion'
    CHECK (status IN ('needs_discussion', 'review_requested', 'approved', 'arranged', 'connected', 'closed')),
  -- Informal help (mentorship, a collaborator) can go ahead without leadership; which types need a
  -- review is a setting. Kept on the row so a later change of policy doesn't rewrite the past.
  review_required INTEGER NOT NULL DEFAULT 1 CHECK (review_required IN (0, 1)),
  interest TEXT NOT NULL DEFAULT 'not_confirmed' CHECK (interest IN ('not_confirmed', 'confirmed', 'declined', 'withdrawn')),
  interest_scope TEXT NOT NULL DEFAULT '',
  interest_on TEXT CHECK (interest_on IS NULL OR interest_on IS date(interest_on)),
  interest_by TEXT COLLATE NOCASE,
  withdrawn_on TEXT CHECK (withdrawn_on IS NULL OR withdrawn_on IS date(withdrawn_on)),
  org_id INTEGER REFERENCES orgs (id) ON DELETE SET NULL,
  target_contact_id INTEGER REFERENCES contacts (id) ON DELETE SET NULL,
  requested_by TEXT COLLATE NOCASE,
  requested_at TEXT,
  approved_by TEXT COLLATE NOCASE,
  approved_at TEXT,
  arranged_by TEXT COLLATE NOCASE,
  arranged_at TEXT,
  -- How it was fulfilled. What's acceptable depends on the type.
  evidence_kind TEXT NOT NULL DEFAULT '' CHECK (evidence_kind IN ('', 'intro', 'meeting', 'application', 'attendance', 'collaboration', 'statement')),
  evidence_ref INTEGER,
  evidence_text TEXT NOT NULL DEFAULT '',
  connected_on TEXT CHECK (connected_on IS NULL OR connected_on IS date(connected_on)),
  connected_by TEXT COLLATE NOCASE,
  -- Whose number it counts toward: the owner when it connected. A later transfer doesn't move it.
  credited_email TEXT COLLATE NOCASE,
  outcome TEXT NOT NULL DEFAULT '',
  next_step TEXT NOT NULL DEFAULT '',
  due_on TEXT CHECK (due_on IS NULL OR due_on IS date(due_on)),
  close_reason TEXT NOT NULL DEFAULT '' CHECK (close_reason IN ('', 'not_approved', 'interest_withdrawn', 'declined', 'not_proceeding', 'other')),
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (interest <> 'confirmed' OR (interest_on IS NOT NULL AND interest_by IS NOT NULL AND interest_scope <> '')),
  CHECK ((interest = 'withdrawn') = (withdrawn_on IS NOT NULL)),
  CHECK (status NOT IN ('review_requested', 'approved') AND (status NOT IN ('arranged', 'connected') OR review_required = 0) OR (requested_by IS NOT NULL AND requested_at IS NOT NULL)),
  CHECK (status <> 'approved' AND (status NOT IN ('arranged', 'connected') OR review_required = 0) OR (approved_by IS NOT NULL AND approved_at IS NOT NULL)),
  CHECK (approved_by IS NULL OR requested_by IS NULL OR approved_by <> requested_by),
  CHECK (status NOT IN ('arranged', 'connected') OR (arranged_by IS NOT NULL AND arranged_at IS NOT NULL)),
  CHECK (status <> 'connected' OR (connected_on IS NOT NULL AND connected_by IS NOT NULL AND outcome <> '')),
  CHECK (status <> 'connected'
    OR (evidence_kind = 'statement' AND evidence_text <> '' AND type IN ('mentorship', 'technical_collaborator', 'other'))
    OR (evidence_kind = 'meeting' AND evidence_text <> '' AND type IN ('mentorship', 'vc_introduction', 'technical_collaborator', 'other'))
    OR (evidence_kind = 'intro' AND evidence_ref IS NOT NULL AND type IN ('mentorship', 'vc_introduction', 'technical_collaborator', 'other'))
    OR (evidence_kind = 'application' AND evidence_ref IS NOT NULL AND type = 'founders_circle')
    OR (evidence_kind = 'attendance' AND evidence_ref IS NOT NULL AND type = 'private_event')
    OR (evidence_kind = 'collaboration' AND evidence_ref IS NOT NULL AND type = 'technical_collaborator')),
  CHECK ((status = 'closed') = (close_reason <> ''))
);
CREATE INDEX scout_opportunities_track ON scout_opportunities (track_id);
CREATE INDEX scout_opportunities_queue ON scout_opportunities (status, owner_email);
CREATE TRIGGER scout_opportunities_start BEFORE INSERT ON scout_opportunities
WHEN NEW.status <> 'needs_discussion'
BEGIN SELECT RAISE(ABORT, 'opportunity must start at needs_discussion'); END;
CREATE TRIGGER scout_opportunities_step BEFORE UPDATE OF status ON scout_opportunities
WHEN NEW.status <> OLD.status AND NOT (
     (OLD.status = 'needs_discussion' AND NEW.status IN ('review_requested', 'closed'))
  OR (OLD.status = 'needs_discussion' AND NEW.status = 'arranged' AND NEW.review_required = 0)
  OR (OLD.status = 'review_requested' AND NEW.status IN ('approved', 'needs_discussion', 'closed'))
  OR (OLD.status = 'approved' AND NEW.status IN ('arranged', 'needs_discussion', 'closed'))
  OR (OLD.status = 'arranged' AND NEW.status IN ('connected', 'closed'))
  OR (OLD.status = 'closed' AND NEW.status = 'needs_discussion'))
BEGIN SELECT RAISE(ABORT, 'opportunity step not allowed'); END;
CREATE TRIGGER scout_opportunities_interest BEFORE UPDATE OF status ON scout_opportunities
WHEN NEW.status IN ('review_requested', 'approved', 'arranged', 'connected') AND NEW.status <> OLD.status
 AND NEW.interest <> 'confirmed'
 AND NOT (NEW.status = 'connected' AND NEW.interest = 'withdrawn' AND NEW.connected_on IS NOT NULL AND NEW.connected_on <= NEW.withdrawn_on)
BEGIN SELECT RAISE(ABORT, 'confirmed interest required'); END;
-- Reopening starts the approval again; the old approval stays in scout_history.
CREATE TRIGGER scout_opportunities_reopen BEFORE UPDATE OF status ON scout_opportunities
WHEN NEW.status = 'needs_discussion' AND OLD.status <> 'needs_discussion'
 AND (NEW.requested_by IS NOT NULL OR NEW.approved_by IS NOT NULL OR NEW.arranged_by IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'clear the earlier approval first'); END;
CREATE TABLE content_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('video', 'photo', 'photo_copy', 'copy', 'win_nomination')),
  purpose TEXT NOT NULL DEFAULT 'social' CHECK (purpose IN ('social', 'spotlight', 'win', 'event_recap')),
  channel TEXT NOT NULL CHECK (channel IN ('instagram', 'linkedin', 'wins_wall', 'other')),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'in_review', 'changes_requested', 'ready', 'scheduled', 'published', 'withdrawn')),
  owner_email TEXT NOT NULL COLLATE NOCASE,
  contact_id INTEGER REFERENCES contacts (id) ON DELETE SET NULL,
  event_id INTEGER REFERENCES events (id) ON DELETE SET NULL,
  campus_id INTEGER REFERENCES campus_relationships (id) ON DELETE SET NULL,
  win_id INTEGER UNIQUE REFERENCES wins (id) ON DELETE SET NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  approved_revision INTEGER,
  -- Whether anyone identifiable appears, decided by the reviewer.
  consent_needed INTEGER CHECK (consent_needed IN (0, 1)),
  publish_authorized_by TEXT COLLATE NOCASE,
  publish_authorized_at TEXT,
  scheduled_for TEXT,
  published_by TEXT COLLATE NOCASE,
  published_at TEXT,
  published_url TEXT NOT NULL DEFAULT '',
  takedown_needed INTEGER NOT NULL DEFAULT 0 CHECK (takedown_needed IN (0, 1)),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (id, approved_revision) REFERENCES content_revisions (item_id, revision) DEFERRABLE INITIALLY DEFERRED,
  CHECK (status NOT IN ('ready', 'scheduled', 'published') OR (approved_revision IS revision AND consent_needed IS NOT NULL)),
  CHECK (status NOT IN ('scheduled', 'published') OR (publish_authorized_by IS NOT NULL AND publish_authorized_at IS NOT NULL)),
  CHECK (status <> 'scheduled' OR scheduled_for IS NOT NULL),
  CHECK (kind <> 'win_nomination' OR channel = 'wins_wall'),
  CHECK (status <> 'published' OR (published_by IS NOT NULL AND published_at IS NOT NULL))
);
CREATE INDEX content_items_list ON content_items (status, id);
-- Each submitted version, exactly as reviewed, with its one decision.
CREATE TABLE content_revisions (
  item_id INTEGER NOT NULL REFERENCES content_items (id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  assets TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(assets)),
  created_by TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  decision TEXT CHECK (decision IN ('approved', 'changes_requested')),
  comment TEXT NOT NULL DEFAULT '',
  reviewer_email TEXT COLLATE NOCASE,
  reviewed_at TEXT,
  PRIMARY KEY (item_id, revision),
  CHECK (decision IS NULL OR (reviewer_email IS NOT NULL AND reviewed_at IS NOT NULL AND reviewer_email <> created_by))
);
CREATE TABLE content_assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES content_items (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('trov', 'link', 'file')),
  label TEXT NOT NULL DEFAULT '',
  trov_slug TEXT,
  trov_ticket INTEGER,
  url TEXT,
  object_key TEXT UNIQUE,
  content_type TEXT,
  size INTEGER,
  upload_state TEXT NOT NULL DEFAULT 'ready' CHECK (upload_state IN ('pending', 'ready', 'removed')),
  added_by TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK ((kind = 'trov' AND (trov_slug IS NOT NULL OR trov_ticket IS NOT NULL) AND url IS NULL AND object_key IS NULL)
      OR (kind = 'link' AND url IS NOT NULL AND object_key IS NULL)
      OR (kind = 'file' AND object_key IS NOT NULL AND content_type IS NOT NULL AND size IS NOT NULL AND size > 0))
);
CREATE INDEX content_assets_item ON content_assets (item_id);
CREATE TABLE content_consents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES content_items (id) ON DELETE CASCADE,
  contact_id INTEGER REFERENCES contacts (id) ON DELETE SET NULL,
  person_name TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('instagram', 'linkedin', 'wins_wall', 'other')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'given', 'refused', 'withdrawn')),
  evidence TEXT NOT NULL DEFAULT '',
  recorded_by TEXT NOT NULL COLLATE NOCASE,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (item_id, person_name, channel),
  CHECK (status <> 'given' OR evidence <> '')
);
CREATE TRIGGER content_items_start BEFORE INSERT ON content_items
WHEN NEW.status NOT IN ('draft', 'submitted')
BEGIN SELECT RAISE(ABORT, 'content starts as a draft or submission'); END;
CREATE TRIGGER content_items_step BEFORE UPDATE OF status ON content_items
WHEN NEW.status <> OLD.status AND NOT (
     (OLD.status = 'draft' AND NEW.status IN ('submitted', 'withdrawn'))
  OR (OLD.status = 'submitted' AND NEW.status IN ('in_review', 'draft', 'withdrawn'))
  OR (OLD.status = 'in_review' AND NEW.status IN ('ready', 'changes_requested', 'withdrawn'))
  OR (OLD.status = 'changes_requested' AND NEW.status IN ('submitted', 'withdrawn'))
  OR (OLD.status = 'ready' AND NEW.status IN ('scheduled', 'published', 'submitted', 'withdrawn'))
  OR (OLD.status = 'scheduled' AND NEW.status IN ('published', 'ready', 'submitted', 'withdrawn'))
  OR (OLD.status = 'published' AND NEW.status = 'withdrawn'))
BEGIN SELECT RAISE(ABORT, 'content step not allowed'); END;
CREATE TRIGGER content_items_approved BEFORE UPDATE OF status ON content_items
WHEN NEW.status IN ('ready', 'scheduled', 'published') AND NEW.status <> OLD.status AND NOT EXISTS (
  SELECT 1 FROM content_revisions r WHERE r.item_id = NEW.id AND r.revision = NEW.revision AND r.decision = 'approved')
BEGIN SELECT RAISE(ABORT, 'current revision is not approved'); END;
CREATE TRIGGER content_items_consent BEFORE UPDATE OF status ON content_items
WHEN NEW.status IN ('scheduled', 'published') AND NEW.status <> OLD.status AND (
     EXISTS (SELECT 1 FROM content_consents c WHERE c.item_id = NEW.id AND c.channel = NEW.channel AND c.status <> 'given')
  OR (NEW.consent_needed = 1 AND NOT EXISTS (SELECT 1 FROM content_consents c WHERE c.item_id = NEW.id AND c.channel = NEW.channel AND c.status = 'given')))
BEGIN SELECT RAISE(ABORT, 'publication consent missing'); END;
