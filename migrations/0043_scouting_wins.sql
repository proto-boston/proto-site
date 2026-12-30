-- Checking a win and letting it onto the site are two things. A win can be verified and stay a draft for
-- good. To go out it needs the consent of everyone named, a scout's approval, then an admin's
-- (worker/lib/scouting/wins.ts). Kept apart from wins, so the public site can't be sent any of it.
-- No existing win starts out verified, and ones already on the site stay there.
CREATE TABLE win_reviews (
  win_id INTEGER PRIMARY KEY REFERENCES wins (id) ON DELETE CASCADE,
  -- Goes up with every change to what the win says, so nobody approves words they haven't seen.
  version INTEGER NOT NULL DEFAULT 0,
  verified_by TEXT COLLATE NOCASE,
  verified_at TEXT,
  verified_evidence TEXT NOT NULL DEFAULT '',
  scout_by TEXT COLLATE NOCASE,
  scout_at TEXT,
  admin_by TEXT COLLATE NOCASE,
  admin_at TEXT,
  CHECK ((verified_by IS NULL) = (verified_at IS NULL) AND (verified_by IS NULL) = (verified_evidence = '')),
  CHECK ((scout_by IS NULL) = (scout_at IS NULL)),
  CHECK ((admin_by IS NULL) = (admin_at IS NULL)),
  -- The admin's is the last word, on top of someone else's.
  CHECK (admin_by IS NULL OR (scout_by IS NOT NULL AND admin_by <> scout_by))
);
-- One answer per person named on a win.
CREATE TABLE win_consents (
  win_id INTEGER NOT NULL REFERENCES wins (id) ON DELETE CASCADE,
  person_name TEXT NOT NULL COLLATE NOCASE CHECK (person_name <> ''),
  contact_id INTEGER REFERENCES contacts (id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('given', 'refused', 'withdrawn')),
  evidence TEXT NOT NULL DEFAULT '',
  recorded_by TEXT NOT NULL COLLATE NOCASE,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (win_id, person_name),
  CHECK (status <> 'given' OR evidence <> '')
);
CREATE INDEX win_consents_contact ON win_consents (contact_id);

-- Whichever part of the portal changes a win, the approvals were for the old words.
CREATE TRIGGER wins_edited AFTER UPDATE ON wins
WHEN NEW.kind IS NOT OLD.kind OR NEW.project IS NOT OLD.project OR NEW.blurb IS NOT OLD.blurb OR NEW.event IS NOT OLD.event OR NEW.date IS NOT OLD.date
  OR NEW.placement IS NOT OLD.placement OR NEW.track IS NOT OLD.track OR NEW.team IS NOT OLD.team OR NEW.photo IS NOT OLD.photo OR NEW.gallery IS NOT OLD.gallery
  OR NEW.description IS NOT OLD.description OR NEW.stack IS NOT OLD.stack OR NEW.github IS NOT OLD.github OR NEW.devpost IS NOT OLD.devpost
  OR NEW.funding IS NOT OLD.funding OR NEW.next_steps IS NOT OLD.next_steps
BEGIN
  INSERT INTO win_reviews (win_id, version) VALUES (NEW.id, 1)
    ON CONFLICT (win_id) DO UPDATE SET version = version + 1, scout_by = NULL, scout_at = NULL, admin_by = NULL, admin_at = NULL;
  -- What was checked was who won what, where and when.
  UPDATE win_reviews SET verified_by = NULL, verified_at = NULL, verified_evidence = '' WHERE win_id = NEW.id AND verified_by IS NOT NULL
    AND (NEW.kind IS NOT OLD.kind OR NEW.project IS NOT OLD.project OR NEW.event IS NOT OLD.event OR NEW.date IS NOT OLD.date OR NEW.placement IS NOT OLD.placement
      OR NEW.track IS NOT OLD.track OR NEW.team IS NOT OLD.team OR NEW.funding IS NOT OLD.funding);
END;
-- Someone who said no is never put on the site, whatever code asks.
CREATE TRIGGER wins_consent BEFORE UPDATE OF published, placeholder ON wins
WHEN NEW.published = 1 AND NEW.placeholder = 0 AND (OLD.published = 0 OR OLD.placeholder = 1)
 AND EXISTS (SELECT 1 FROM win_consents c WHERE c.win_id = NEW.id AND c.status <> 'given')
BEGIN SELECT RAISE(ABORT, 'publication consent missing'); END;
