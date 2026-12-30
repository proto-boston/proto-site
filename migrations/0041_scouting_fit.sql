-- A version's criteria and weights never change once published.
CREATE TABLE fit_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_key TEXT NOT NULL,
  -- NULL is one of the team's official profiles, which the Head manages. Otherwise a scout's own.
  owner_email TEXT COLLATE NOCASE,
  name TEXT NOT NULL CHECK (trim(name) <> ''),
  description TEXT NOT NULL DEFAULT '',
  track_kind TEXT NOT NULL CHECK (track_kind IN ('builder', 'prospect', 'any')),
  version INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'retired')),
  min_coverage INTEGER NOT NULL DEFAULT 60 CHECK (min_coverage BETWEEN 1 AND 100),
  published_by TEXT COLLATE NOCASE,
  published_at TEXT,
  created_by TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (profile_key, version),
  CHECK (status = 'draft' OR (published_by IS NOT NULL AND published_at IS NOT NULL))
);
CREATE UNIQUE INDEX fit_versions_active ON fit_versions (profile_key) WHERE status = 'active';
CREATE TABLE fit_criteria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fit_version_id INTEGER NOT NULL REFERENCES fit_versions (id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  label TEXT NOT NULL,
  guidance TEXT NOT NULL DEFAULT '',
  weight INTEGER NOT NULL CHECK (weight BETWEEN 0 AND 100),
  required INTEGER NOT NULL DEFAULT 0 CHECK (required IN (0, 1)),
  position INTEGER NOT NULL,
  UNIQUE (fit_version_id, key),
  UNIQUE (id, fit_version_id)
);
CREATE TRIGGER fit_criteria_frozen BEFORE UPDATE ON fit_criteria
WHEN (SELECT status FROM fit_versions WHERE id = OLD.fit_version_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'published criteria cannot change'); END;
CREATE TRIGGER fit_criteria_closed BEFORE INSERT ON fit_criteria
WHEN (SELECT status FROM fit_versions WHERE id = NEW.fit_version_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'published criteria cannot change'); END;
CREATE TRIGGER fit_versions_publish BEFORE UPDATE OF status ON fit_versions
WHEN NEW.status = 'active' AND COALESCE((SELECT SUM(weight) FROM fit_criteria WHERE fit_version_id = NEW.id), 0) = 0
BEGIN SELECT RAISE(ABORT, 'at least one weight must be above zero'); END;
CREATE TABLE fit_assessments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  track_id INTEGER NOT NULL REFERENCES scout_tracks (id) ON DELETE CASCADE,
  fit_version_id INTEGER NOT NULL REFERENCES fit_versions (id) ON DELETE RESTRICT,
  -- Hundredths of a point, 0 to 10000. NULL when there isn't enough evidence.
  score INTEGER CHECK (score BETWEEN 0 AND 10000),
  low INTEGER NOT NULL CHECK (low BETWEEN 0 AND 10000),
  high INTEGER NOT NULL CHECK (high BETWEEN 0 AND 10000),
  coverage INTEGER NOT NULL CHECK (coverage BETWEEN 0 AND 10000),
  formula INTEGER NOT NULL DEFAULT 1,
  supersedes_id INTEGER UNIQUE REFERENCES fit_assessments (id) ON DELETE SET NULL,
  assessed_by TEXT NOT NULL COLLATE NOCASE,
  assessed_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (id, fit_version_id),
  CHECK (low <= high),
  CHECK (score IS NULL OR (score BETWEEN low AND high))
);
CREATE INDEX fit_assessments_track ON fit_assessments (track_id, id);
-- A rating can't be saved without evidence. No rating means unknown, not zero.
CREATE TABLE fit_answers (
  assessment_id INTEGER NOT NULL,
  fit_version_id INTEGER NOT NULL,
  criterion_id INTEGER NOT NULL,
  rating INTEGER CHECK (rating BETWEEN 0 AND 100),
  evidence_kind TEXT CHECK (evidence_kind IN ('artifact', 'conversation', 'participation', 'link')),
  evidence_ref INTEGER,
  evidence_url TEXT,
  evidence_note TEXT NOT NULL DEFAULT '',
  observed_on TEXT CHECK (observed_on IS NULL OR observed_on IS date(observed_on)),
  PRIMARY KEY (assessment_id, criterion_id),
  FOREIGN KEY (assessment_id, fit_version_id) REFERENCES fit_assessments (id, fit_version_id) ON DELETE CASCADE,
  FOREIGN KEY (criterion_id, fit_version_id) REFERENCES fit_criteria (id, fit_version_id) ON DELETE RESTRICT,
  CHECK (rating IS NULL OR (observed_on IS NOT NULL AND evidence_kind IS NOT NULL
    AND ((evidence_kind = 'link' AND evidence_url IS NOT NULL) OR (evidence_kind <> 'link' AND evidence_ref IS NOT NULL))))
);

-- The five official profiles, with the prototype's weights. Published once their criteria are in.
INSERT INTO fit_versions (profile_key, name, track_kind, version, created_by) VALUES ('build_night', 'Build Night recruitment', 'builder', 1, 'setup');
INSERT INTO fit_criteria (fit_version_id, key, label, weight, guidance, position)
  SELECT v.id, c.column1, c.column2, c.column3, c.column4, c.column5 FROM fit_versions v, (VALUES
    ('project_evidence', 'Project evidence', 35, 'A repo, a demo or something they showed us.', 0),
    ('community_fit', 'Community fit', 30, 'Took part in, or asked to join, a community of people who build. Not personality.', 1),
    ('collaboration_interest', 'Stated collaboration interest', 20, 'They said so.', 2),
    ('event_relevance', 'Event relevance', 15, 'This event matches what they’re working on.', 3)) c
  WHERE v.profile_key = 'build_night';
INSERT INTO fit_versions (profile_key, name, track_kind, version, created_by) VALUES ('founder', 'Founder development', 'prospect', 1, 'setup');
INSERT INTO fit_criteria (fit_version_id, key, label, weight, guidance, position)
  SELECT v.id, c.column1, c.column2, c.column3, c.column4, c.column5 FROM fit_versions v, (VALUES
    ('project_evidence', 'Project evidence', 30, 'A working prototype, users or tests.', 0),
    ('venture_relevance', 'Venture relevance', 30, 'They describe it as something to grow.', 1),
    ('support_needs', 'Stated support needs', 25, 'A specific need, in their words.', 2),
    ('opportunity_alignment', 'Opportunity alignment', 15, 'Proto can offer something that fits.', 3)) c
  WHERE v.profile_key = 'founder';
INSERT INTO fit_versions (profile_key, name, track_kind, version, created_by) VALUES ('collaboration', 'Collaboration discovery', 'any', 1, 'setup');
INSERT INTO fit_criteria (fit_version_id, key, label, weight, guidance, position)
  SELECT v.id, c.column1, c.column2, c.column3, c.column4, c.column5 FROM fit_versions v, (VALUES
    ('project_evidence', 'Project evidence', 25, 'A repo, a demo or something they showed us.', 0),
    ('complementary_work', 'Complementary work', 25, 'Two projects or skills that fit together.', 1),
    ('collaboration_interest', 'Stated collaboration interest', 35, 'They said so.', 2),
    ('opportunity_alignment', 'Opportunity alignment', 15, 'A real project or partner exists.', 3)) c
  WHERE v.profile_key = 'collaboration';
INSERT INTO fit_versions (profile_key, name, track_kind, version, created_by) VALUES ('vc_readiness', 'VC introduction readiness', 'prospect', 1, 'setup');
INSERT INTO fit_criteria (fit_version_id, key, label, weight, guidance, position)
  SELECT v.id, c.column1, c.column2, c.column3, c.column4, c.column5 FROM fit_versions v, (VALUES
    ('progress_evidence', 'Project progress evidence', 35, 'Progress over time, with dates.', 0),
    ('investor_relevance', 'Investor relevance', 30, 'Matches a named investor’s stated focus.', 1),
    ('introduction_interest', 'Stated interest in introduction', 25, 'They asked for or agreed to one.', 2),
    ('opportunity_alignment', 'Opportunity alignment', 10, 'Timing and need match.', 3)) c
  WHERE v.profile_key = 'vc_readiness';
INSERT INTO fit_versions (profile_key, name, track_kind, version, created_by) VALUES ('wins', 'Wins discovery', 'any', 1, 'setup');
INSERT INTO fit_criteria (fit_version_id, key, label, weight, guidance, position)
  SELECT v.id, c.column1, c.column2, c.column3, c.column4, c.column5 FROM fit_versions v, (VALUES
    ('achievement_evidence', 'Achievement evidence', 45, 'A result page or an announcement.', 0),
    ('recognition_relevance', 'Recognition relevance', 25, 'Fits the Wins Wall.', 1),
    ('builder_consent', 'Builder consent', 15, 'They agreed to be featured. Publishing needs it recorded as well.', 2),
    ('artifact_completeness', 'Artifact completeness', 15, 'Photo, link and description ready.', 3)) c
  WHERE v.profile_key = 'wins';
UPDATE fit_versions SET status = 'active', published_by = 'setup', published_at = datetime('now');
