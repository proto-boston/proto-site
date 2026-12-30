-- Contacts may have no email; an explicit, verified link to a member.
DROP INDEX contacts_email;
ALTER TABLE contacts ADD COLUMN email_next TEXT COLLATE NOCASE;
UPDATE contacts SET email_next = email;
ALTER TABLE contacts DROP COLUMN email;
ALTER TABLE contacts RENAME COLUMN email_next TO email;
CREATE INDEX contacts_email ON contacts (email);
ALTER TABLE contacts ADD COLUMN member_id INTEGER REFERENCES members (id) ON DELETE SET NULL;
ALTER TABLE contacts ADD COLUMN member_linked_by TEXT COLLATE NOCASE;
ALTER TABLE contacts ADD COLUMN member_linked_at TEXT;
CREATE UNIQUE INDEX contacts_member ON contacts (member_id) WHERE member_id IS NOT NULL;
