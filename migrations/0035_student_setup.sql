-- Setting up an account in three steps (.plans/student-platform-spec.md): a profile, which hackathons
-- and how, then the Discord. A profile is a draft, seen by nobody else, until it's published.

-- How hard they go at a hackathon, one of PACES (shared/match.ts), how many teammates they want and
-- who: said once, for every hackathon.
ALTER TABLE students ADD COLUMN pace TEXT NOT NULL DEFAULT 'any' CHECK (pace IN ('any', 'mild', 'medium', 'all-in'));
ALTER TABLE students ADD COLUMN looking INTEGER NOT NULL DEFAULT 2;
ALTER TABLE students ADD COLUMN wants TEXT NOT NULL DEFAULT '';
-- What they hope to get out of Proto.
ALTER TABLE students ADD COLUMN hopes TEXT NOT NULL DEFAULT '';
ALTER TABLE students ADD COLUMN instagram TEXT NOT NULL DEFAULT '';
ALTER TABLE students ADD COLUMN x TEXT NOT NULL DEFAULT '';

-- When each step was done, or null. Saved even once, they can look around; published, others see them.
ALTER TABLE students ADD COLUMN saved_at TEXT;
ALTER TABLE students ADD COLUMN published_at TEXT;
ALTER TABLE students ADD COLUMN planned_at TEXT;
-- The Discord is on trust: joining it, being in it already and skipping it all finish the step.
ALTER TABLE students ADD COLUMN social TEXT NOT NULL DEFAULT '' CHECK (social IN ('', 'joined', 'already', 'skipped'));

-- The pace they gave their latest hackathon becomes the one they have.
UPDATE students SET saved_at = updated_at WHERE year <> '' AND major <> '' AND brings <> '[]';
UPDATE students SET (pace, looking, wants, planned_at) = (
  SELECT CASE e.goal WHEN 'learn' THEN 'mild' WHEN 'compete' THEN 'medium' ELSE 'all-in' END, e.looking, e.wants, e.updated_at
  FROM hackathon_entries e WHERE e.student_id = students.id ORDER BY e.updated_at DESC, e.hackathon_id DESC LIMIT 1
) WHERE EXISTS (SELECT 1 FROM hackathon_entries e WHERE e.student_id = students.id);

ALTER TABLE hackathon_entries DROP COLUMN goal;
ALTER TABLE hackathon_entries DROP COLUMN building;
ALTER TABLE hackathon_entries DROP COLUMN why;
ALTER TABLE hackathon_entries DROP COLUMN wants;
-- How many they want at this one, when it isn't the number above.
ALTER TABLE hackathon_entries DROP COLUMN looking;
ALTER TABLE hackathon_entries ADD COLUMN looking INTEGER;

-- A headshot is one they upload. The Google picture isn't asked for or kept any more, so there's
-- nothing to switch off either.
ALTER TABLE students DROP COLUMN avatar_url;
ALTER TABLE students DROP COLUMN show_photo;

-- Up to three things they've made, for their card: a picture, what it is, and where to see it.
CREATE TABLE student_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  link TEXT NOT NULL DEFAULT '',
  -- Random, and new with each upload, as student_photos has it.
  key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  bytes BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX student_projects_student ON student_projects (student_id);
