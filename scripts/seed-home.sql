-- Sample students for the student home, for local development only (npm run seed:home, which writes
-- to the local database and can't reach the real one). Everyone here is made up, and so are the
-- sponsors. Sign in as one of them at /api/auth/google?next=/home&as=maya@bu.edu under npm run dev.

DELETE FROM students WHERE email IN ('maya@bu.edu', 'theo@bu.edu', 'priya@bu.edu', 'sam@bu.edu', 'lucia@bu.edu', 'omar@bu.edu', 'hana@bu.edu', 'felix@bu.edu', 'noor@bu.edu', 'dev@bu.edu');
DELETE FROM teams WHERE NOT EXISTS (SELECT 1 FROM team_members WHERE team_id = teams.id);

INSERT INTO students (email, google_sub, name, year, major, bio, brings, discord, linkedin, github) VALUES
  ('maya@bu.edu', 'sample-1', 'Maya Okafor', 'Second year', 'Computer Engineering', 'I like things that move. Built a plant that texts you when it’s dry.', '["Hardware","Backend"]', 'mayabuilds', '', 'https://github.com/example-maya'),
  ('theo@bu.edu', 'sample-2', 'Theo Lindqvist', 'Third year', 'Economics', 'I write, I pitch, and I’ll find ten people to try it by midnight.', '["Pitch and business","Design"]', 'theol', 'https://linkedin.com/in/example-theo', ''),
  ('priya@bu.edu', 'sample-3', 'Priya Raman', 'First year', 'Data Science', 'First hackathon. I learn fast and I bring snacks.', '["AI and data"]', '', '', ''),
  ('sam@bu.edu', 'sample-4', 'Sam Whitfield', 'Fourth year', 'Computer Science', 'Four hackathons, two finals. I care about a demo that works.', '["Frontend","Backend"]', 'samw', '', 'https://github.com/example-sam'),
  ('lucia@bu.edu', 'sample-5', 'Lucía Fernández', 'Second year', 'Graphic Design', 'I make interfaces people get without being told.', '["Design","Frontend"]', 'lucia.f', '', ''),
  ('omar@bu.edu', 'sample-6', 'Omar Haddad', 'Grad student', 'Mechanical Engineering', 'Robots, mostly. I own too many motors.', '["Hardware"]', 'omarh', '', ''),
  ('hana@bu.edu', 'sample-7', 'Hana Mori', 'Third year', 'Education', 'Taught middle school science for a summer. Now I want to fix the worksheets.', '["Design","Pitch and business"]', '', 'https://linkedin.com/in/example-hana', ''),
  ('felix@bu.edu', 'sample-8', 'Felix Adeyemi', 'First year', 'Undecided', 'Made a platformer in high school. Want to make a better one.', '["Frontend"]', 'felixplays', '', ''),
  ('noor@bu.edu', 'sample-9', 'Noor Siddiqui', 'Third year', 'Computer Science', 'I train small models on small data and get them to behave.', '["AI and data","Backend"]', 'noor.s', '', 'https://github.com/example-noor'),
  ('dev@bu.edu', 'sample-10', 'Dev Patel', 'Second year', 'Business Administration', '', '["Pitch and business"]', '', '', '');

-- MakeMIT is the one with a full directory; two of them are going to Bitcamp as well.
WITH x (hackathon, email, goal, topics, needs, building, looking, applied) AS (VALUES
  ('MakeMIT', 'maya@bu.edu', 'win', '["Hardware","AI","Health"]', '["AI and data","Design"]', 'A cane that feels the curb before you do.', 3, 1),
  ('MakeMIT', 'theo@bu.edu', 'compete', '["Hardware","Climate"]', '["Hardware","Backend"]', '', 3, 0),
  ('MakeMIT', 'priya@bu.edu', 'learn', '["AI","Health","Education"]', '[]', '', 3, 0),
  ('MakeMIT', 'sam@bu.edu', 'win', '["Software","AI","Hardware"]', '["Hardware","Design"]', '', 2, 1),
  ('MakeMIT', 'lucia@bu.edu', 'compete', '["Health","Education","Music and art"]', '["Hardware","Backend"]', 'Something you can hold that isn’t a phone.', 2, 1),
  ('MakeMIT', 'omar@bu.edu', 'win', '["Hardware","Climate"]', '["Frontend","Pitch and business"]', 'An arm that sorts recycling from a photo.', 3, 1),
  ('MakeMIT', 'hana@bu.edu', 'learn', '["Education","Social good"]', '["Frontend"]', '', 2, 0),
  ('MakeMIT', 'felix@bu.edu', 'learn', '["Games","AR and VR"]', '[]', '', 3, 0),
  ('MakeMIT', 'noor@bu.edu', 'win', '["AI","Health"]', '["Hardware","Design"]', '', 2, 1),
  ('MakeMIT', 'dev@bu.edu', 'compete', '["Finance","Software"]', '["Frontend","Backend"]', '', 0, 0),
  ('Bitcamp', 'felix@bu.edu', 'learn', '["Games"]', '[]', '', 3, 0),
  ('Bitcamp', 'sam@bu.edu', 'compete', '["Software"]', '["Design"]', '', 3, 0)
)
INSERT INTO hackathon_entries (hackathon_id, student_id, goal, topics, needs, building, looking, applied)
SELECT h.id, s.id, x.goal, x.topics, x.needs, x.building, x.looking, x.applied
FROM x JOIN hackathons h ON h.name = x.hackathon JOIN students s ON s.email = x.email;

UPDATE hackathons SET sponsors = '["Example Robotics: Best use of a sensor","Sample Cloud: Best AI project, credits for the team","Placeholder Labs: Best first hackathon project","Made Up Materials"]'
WHERE name = 'MakeMIT' AND sponsors = '[]';

INSERT INTO events (kind, title, date, time, place, text, placeholder)
SELECT 'Prep night', 'MakeMIT prep night', '2027-02-18', '6:00–8:00 PM', 'Spark!, 665 Commonwealth Ave', 'Who’s sponsoring, what wins, and a table for anyone still looking for a team.', 1
WHERE NOT EXISTS (SELECT 1 FROM events WHERE title = 'MakeMIT prep night');
