CREATE TABLE event_checkins (
  event_id INTEGER PRIMARY KEY REFERENCES events (id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  -- Where people check in: the event's own Google Form, which its QR code opens.
  form_url TEXT NOT NULL DEFAULT '',
  -- The event's code in check-in answers and Luma exports, so an answer can't land on another event.
  code TEXT NOT NULL UNIQUE,
  headcount INTEGER CHECK (headcount IS NULL OR headcount >= 0),
  opened_by TEXT NOT NULL COLLATE NOCASE,
  opened_at TEXT NOT NULL DEFAULT (datetime('now')),
  closed_by TEXT COLLATE NOCASE,
  closed_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  CHECK ((status = 'closed') = (closed_at IS NOT NULL AND closed_by IS NOT NULL))
);
-- What's left of an event once people's own records are cleared or erased: numbers, and nobody in them.
CREATE TABLE event_attendance_totals (
  event_id INTEGER PRIMARY KEY REFERENCES events (id) ON DELETE RESTRICT,
  invited INTEGER NOT NULL DEFAULT 0,
  registered INTEGER NOT NULL DEFAULT 0,
  attended INTEGER NOT NULL DEFAULT 0,
  no_show INTEGER NOT NULL DEFAULT 0,
  came_back INTEGER NOT NULL DEFAULT 0,
  -- When the whole event was cleared for its age. Nothing can be recorded on it after that.
  cleared_at TEXT
);
-- Teammates Community lets run one event's check-in.
CREATE TABLE event_checkin_helpers (
  event_id INTEGER NOT NULL REFERENCES event_checkins (event_id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  added_by TEXT NOT NULL COLLATE NOCASE,
  PRIMARY KEY (event_id, email)
);
-- One row per person per event: invited, answered, attended. A person is always their contact row
-- (a member's is the linked one). A walk-in nobody has identified has no contact and isn't counted as a person.
CREATE TABLE event_participation (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events (id) ON DELETE RESTRICT,
  contact_id INTEGER REFERENCES contacts (id) ON DELETE RESTRICT,
  walk_in_label TEXT NOT NULL DEFAULT '',
  walk_in_email TEXT COLLATE NOCASE,
  invited_by TEXT COLLATE NOCASE,
  invited_on TEXT CHECK (invited_on IS NULL OR invited_on IS date(invited_on)),
  -- 1 when only a prospect's scouts may know about the invitation.
  invite_private INTEGER NOT NULL DEFAULT 0 CHECK (invite_private IN (0, 1)),
  registered_on TEXT CHECK (registered_on IS NULL OR registered_on IS date(registered_on)),
  registered_via TEXT NOT NULL DEFAULT '' CHECK (registered_via IN ('', 'site', 'luma', 'staff')),
  response TEXT NOT NULL DEFAULT '' CHECK (response IN ('', 'declined', 'cancelled')),
  attendance TEXT NOT NULL DEFAULT '' CHECK (attendance IN ('', 'attended', 'no_show')),
  method TEXT NOT NULL DEFAULT '' CHECK (method IN ('', 'staff', 'luma', 'form')),
  evidence TEXT NOT NULL DEFAULT '',
  recorded_by TEXT COLLATE NOCASE,
  recorded_at TEXT,
  -- Whose number an attendance counts toward: who invited them, or their builder track's owner then.
  credited_email TEXT COLLATE NOCASE,
  -- 1 when an earlier attendance of theirs has since been cleared, so they still count as returning.
  attended_before INTEGER NOT NULL DEFAULT 0 CHECK (attended_before IN (0, 1)),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (event_id, contact_id),
  CHECK ((contact_id IS NULL) = (walk_in_label <> '')),
  CHECK (contact_id IS NULL OR walk_in_email IS NULL),
  CHECK ((invited_by IS NULL) = (invited_on IS NULL)),
  CHECK ((registered_on IS NULL) = (registered_via = '')),
  CHECK (attendance = '' OR (recorded_by IS NOT NULL AND recorded_at IS NOT NULL)),
  CHECK (attendance <> 'attended' OR (method <> '' AND evidence <> ''))
);
CREATE INDEX event_participation_person ON event_participation (contact_id, attendance);
CREATE INDEX event_participation_invited ON event_participation (invited_on) WHERE invited_on IS NOT NULL;
CREATE UNIQUE INDEX event_participation_walk_in ON event_participation (event_id, walk_in_email) WHERE walk_in_email IS NOT NULL;
-- Two contact rows for one person (same email, or the member's email) can't both be on an event.
CREATE TRIGGER event_participation_one_person_insert BEFORE INSERT ON event_participation
WHEN NEW.contact_id IS NOT NULL AND EXISTS (
  SELECT 1 FROM event_participation p
  JOIN contacts a ON a.id = p.contact_id LEFT JOIN members ma ON ma.id = a.member_id
  JOIN contacts b ON b.id = NEW.contact_id LEFT JOIN members mb ON mb.id = b.member_id
  WHERE p.event_id = NEW.event_id AND a.id <> b.id AND (a.email = b.email OR a.email = mb.email OR ma.email = b.email))
BEGIN SELECT RAISE(ABORT, 'this person is already on the event'); END;
CREATE TRIGGER event_participation_one_person_update BEFORE UPDATE OF contact_id, event_id ON event_participation
WHEN NEW.contact_id IS NOT NULL AND EXISTS (
  SELECT 1 FROM event_participation p
  JOIN contacts a ON a.id = p.contact_id LEFT JOIN members ma ON ma.id = a.member_id
  JOIN contacts b ON b.id = NEW.contact_id LEFT JOIN members mb ON mb.id = b.member_id
  WHERE p.event_id = NEW.event_id AND p.id <> NEW.id AND a.id <> b.id AND (a.email = b.email OR a.email = mb.email OR ma.email = b.email))
BEGIN SELECT RAISE(ABORT, 'this person is already on the event'); END;

-- Every row an import or the check-in form sent, kept as it was matched. external_id makes the same
-- answer sent twice (a re-import, a retry) land once. Unclear rows wait for a person to settle them.
CREATE TABLE event_import_rows (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES event_checkins (event_id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('site', 'luma', 'google_form')),
  external_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  email TEXT COLLATE NOCASE,
  kind TEXT NOT NULL CHECK (kind IN ('registration', 'checkin')),
  occurred_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('matched', 'walk_in', 'unclear', 'ignored')),
  participation_id INTEGER REFERENCES event_participation (id) ON DELETE SET NULL,
  imported_by TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (event_id, source, external_id)
);
CREATE INDEX event_import_rows_open ON event_import_rows (event_id, status);
