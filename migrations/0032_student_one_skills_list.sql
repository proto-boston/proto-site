-- What people want to build in isn't asked for each hackathon any more. It's part of the one list
-- they pick from on their profile (students.brings, from DOMAINS in shared/match.ts).
ALTER TABLE hackathon_entries DROP COLUMN topics;
