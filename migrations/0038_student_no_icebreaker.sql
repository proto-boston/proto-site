-- Profiles no longer have a line to finish, so what was picked and written goes too.
ALTER TABLE students DROP COLUMN icebreaker;
ALTER TABLE students DROP COLUMN answer;
