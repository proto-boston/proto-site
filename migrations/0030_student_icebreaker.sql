-- The bio is its own thing again, and the line to finish sits under it with an answer of its own.
-- `icebreaker` is one of PROMPTS (shared/match.ts), or empty for none.
ALTER TABLE students ADD COLUMN icebreaker TEXT NOT NULL DEFAULT '';
ALTER TABLE students ADD COLUMN answer TEXT NOT NULL DEFAULT '';
UPDATE students SET icebreaker = prompt, answer = bio, bio = '' WHERE prompt <> 'about' AND bio <> '';
ALTER TABLE students DROP COLUMN prompt;
