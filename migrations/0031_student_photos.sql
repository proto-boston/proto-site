-- A photo a student uploads for their card, one each. Kept apart from `uploads` (the portal's
-- pictures, which anyone can open): these are only served to signed-in students, and go when the
-- student removes them or deletes their account.
CREATE TABLE student_photos (
  student_id INTEGER PRIMARY KEY REFERENCES students (id) ON DELETE CASCADE,
  -- Random, and new with each upload, so an address never changes its picture.
  key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  bytes BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
