-- Where someone's own application to a hackathon stands, not only whether they sent it: '' not yet,
-- sent, then what they heard back. Only they see it.
ALTER TABLE hackathon_entries ADD COLUMN application TEXT NOT NULL DEFAULT '' CHECK (application IN ('', 'sent', 'accepted', 'rejected'));
UPDATE hackathon_entries SET application = 'sent' WHERE applied = 1;
ALTER TABLE hackathon_entries DROP COLUMN applied;
