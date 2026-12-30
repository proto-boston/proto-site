-- What to look at before Scouting's migrations go on the live database. Reads only, changes nothing.
--   npx wrangler d1 execute DB --remote --file scripts/scouting-preflight.sql

-- 1. Everyone who will be able to open every scouting record, restricted ones too. Owners in ADMIN_EMAILS come on top.
SELECT 'full access' AS look_at, lower(email) AS email, 'Admin on the Access page' AS why FROM admins WHERE level = 'admin'
UNION SELECT 'full access', lower(h.email), 'Holds ' || r.title FROM role_holders h JOIN roles r ON r.id = h.role_id WHERE r.tier = 'president' AND h.email IS NOT NULL
ORDER BY email;

-- 2. Contacts who share an email. They still work, but an event can only hold one of each pair: merge them in Scouting.
SELECT 'same email twice' AS look_at, lower(email) AS email, COUNT(*) AS contacts, group_concat(id) AS ids FROM contacts GROUP BY lower(email) HAVING COUNT(*) > 1;

-- 3. How much there is, to compare with after: the first three numbers mustn't change.
SELECT 'counts' AS look_at, (SELECT COUNT(*) FROM contacts) AS contacts, (SELECT COUNT(*) FROM members) AS members, (SELECT COUNT(*) FROM orgs) AS orgs,
  (SELECT COUNT(*) FROM contacts c JOIN members m ON m.email = c.email) AS contacts_who_are_members;
