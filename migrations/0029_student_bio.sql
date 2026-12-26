-- A student's bio, in their own words. `bio` is their answer to `prompt`, one of PROMPTS
-- (shared/match.ts); `skills` is a JSON list of up to three, typed by them. What they bring stays a
-- pick from a list, since the filters and the matching read it.
ALTER TABLE students ADD COLUMN pronouns TEXT NOT NULL DEFAULT '';
ALTER TABLE students ADD COLUMN prompt TEXT NOT NULL DEFAULT 'about';
ALTER TABLE students ADD COLUMN skills TEXT NOT NULL DEFAULT '[]';

-- Why they're going to this hackathon, and who they'd like to go with.
ALTER TABLE hackathon_entries ADD COLUMN why TEXT NOT NULL DEFAULT '';
ALTER TABLE hackathon_entries ADD COLUMN wants TEXT NOT NULL DEFAULT '';
