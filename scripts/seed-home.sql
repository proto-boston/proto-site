-- Sample students for the student home, for local development only (npm run seed:home, which writes
-- to the local database and can't reach the real one). Everyone here is made up, and so are the
-- sponsors. Sign in as one of them at /api/auth/google?next=/home&as=maya@bu.edu under npm run dev.

DELETE FROM students WHERE email IN ('maya@bu.edu', 'theo@bu.edu', 'priya@bu.edu', 'sam@bu.edu', 'lucia@bu.edu', 'omar@bu.edu', 'hana@bu.edu', 'felix@bu.edu', 'noor@bu.edu', 'dev@bu.edu');
DELETE FROM teams WHERE NOT EXISTS (SELECT 1 FROM team_members WHERE team_id = teams.id);

INSERT INTO students (email, google_sub, name, year, major, bio, brings, pronouns, icebreaker, answer, skills, discord, linkedin, github) VALUES
  ('maya@bu.edu', 'sample-1', 'Maya Okafor', 'Second year', 'Computer Engineering', 'I like things that move. Built a plant that texts you when it’s dry.', '["Hardware","Backend"]', 'she/her', 'night', 'soldering, and explaining the bug to a stuffed penguin.', '["Soldering without burning myself","Firmware in C","Reading datasheets"]', 'mayabuilds', '', 'https://github.com/example-maya'),
  ('theo@bu.edu', 'sample-2', 'Theo Lindqvist', 'Third year', 'Economics', 'I write, I pitch, and I’ll talk to anyone.', '["Marketing/Business","Design"]', '', 'team', 'find ten people to try it by midnight.', '["Pitching","Talking to users","Slides that aren’t boring"]', 'theol', 'https://linkedin.com/in/example-theo', ''),
  ('priya@bu.edu', 'sample-3', 'Priya Raman', 'First year', 'Data Science', 'First hackathon. I learn fast and I bring snacks.', '["Data Science"]', 'she/her', '', '', '["Python","Cleaning messy data"]', '', '', ''),
  ('sam@bu.edu', 'sample-4', 'Sam Whitfield', 'Fourth year', 'Computer Science', 'Four hackathons, two finals. I care about a demo that works.', '["Frontend","Backend"]', 'he/him', 'night', 'deleting the feature I was proud of at midnight.', '["React","Getting a demo to work","APIs"]', 'samw', '', 'https://github.com/example-sam'),
  ('lucia@bu.edu', 'sample-5', 'Lucía Fernández', 'Second year', 'Graphic Design', 'I make interfaces people get without being told.', '["Design","Frontend"]', 'she/her', 'proud', 'a bus map my grandmother can read.', '["Figma","Type","CSS"]', 'lucia.f', '', ''),
  ('omar@bu.edu', 'sample-6', 'Omar Haddad', 'Grad student', 'Mechanical Engineering', 'Robots, mostly. I own too many motors.', '["Hardware"]', '', 'proud', 'a robot arm that pours cereal, most of the time.', '["CAD","Motors","3D printing"]', 'omarh', '', ''),
  ('hana@bu.edu', 'sample-7', 'Hana Mori', 'Third year', 'Education', 'Taught middle school science for a summer. Now I want to fix the worksheets.', '["Design","Marketing/Business"]', 'they/them', 'whiteboard', 'ask who it’s for before I draw anything.', '["Teaching","Writing","Paper prototypes"]', '', 'https://linkedin.com/in/example-hana', ''),
  ('felix@bu.edu', 'sample-8', 'Felix Adeyemi', 'First year', 'Undecided', '', '["Game Dev","Frontend"]', '', 'proud', 'a platformer I made in high school. I want to make a better one.', '[]', 'felixplays', '', ''),
  ('noor@bu.edu', 'sample-9', 'Noor Siddiqui', 'Third year', 'Computer Science', 'I train small models on small data and get them to behave.', '["AI Architecture","Backend"]', '', 'night', 'watching a loss curve and calling it relaxing.', '["Training small models","Python","Evals"]', 'noor.s', '', 'https://github.com/example-noor'),
  ('dev@bu.edu', 'sample-10', 'Dev Patel', 'Second year', 'Business Administration', '', '["Marketing/Business"]', '', '', '', '[]', '', '', '');

-- MakeMIT is the one with a full directory; two of them are going to Bitcamp as well.
WITH x (hackathon, email, goal, topics, needs, building, looking, applied, why, wants) AS (VALUES
  ('MakeMIT', 'maya@bu.edu', 'win', '["Hardware","AI","Health"]', '["AI Architecture","Design"]', 'A cane that feels the curb before you do.', 3, 1, 'I want to finish something with a real circuit in it, and win with it.', 'Someone who’ll still be awake at 4 AM and tells me when an idea is bad.'),
  ('MakeMIT', 'theo@bu.edu', 'compete', '["Hardware","Climate"]', '["Hardware","Backend"]', '', 3, 0, 'Good people, one good demo, and a track prize if we earn it.', ''),
  ('MakeMIT', 'priya@bu.edu', 'learn', '["AI","Health","Education"]', '[]', '', 3, 0, 'To see what a hackathon is like and finish one small thing.', 'People who don’t mind questions.'),
  ('MakeMIT', 'sam@bu.edu', 'win', '["Software","AI","Hardware"]', '["Hardware","Design"]', '', 2, 1, 'Two finals, no win yet. This is the one.', 'People who start early and cut features late.'),
  ('MakeMIT', 'lucia@bu.edu', 'compete', '["Health","Education","Music and art"]', '["Hardware","Backend"]', 'Something you can hold that isn’t a phone.', 2, 1, 'I’ve only designed for screens. I want to try something you can hold.', 'A hardware person with opinions about buttons.'),
  ('MakeMIT', 'omar@bu.edu', 'win', '["Hardware","Climate"]', '["Frontend","Marketing/Business"]', 'An arm that sorts recycling from a photo.', 3, 1, 'To build the arm for real, with a team this time.', 'Someone who can make it look like a product.'),
  ('MakeMIT', 'hana@bu.edu', 'learn', '["Education","Social good"]', '["Frontend"]', '', 2, 0, '', 'Anyone who has ever hated a worksheet.'),
  ('MakeMIT', 'felix@bu.edu', 'learn', '["Games","AR and VR"]', '[]', '', 3, 0, 'To make a game with other people for once.', ''),
  ('MakeMIT', 'noor@bu.edu', 'win', '["AI","Health"]', '["Hardware","Design"]', '', 2, 1, 'I’d like a model to run on something with a battery.', 'Hardware people. I’ll bring the model.'),
  ('MakeMIT', 'dev@bu.edu', 'compete', '["Finance","Software"]', '["Frontend","Backend"]', '', 0, 0, '', ''),
  ('Bitcamp', 'felix@bu.edu', 'learn', '["Games"]', '[]', '', 3, 0, '', ''),
  ('Bitcamp', 'sam@bu.edu', 'compete', '["Software"]', '["Design"]', '', 3, 0, '', '')
)
INSERT INTO hackathon_entries (hackathon_id, student_id, goal, topics, needs, building, looking, applied, why, wants)
SELECT h.id, s.id, x.goal, x.topics, x.needs, x.building, x.looking, x.applied, x.why, x.wants
FROM x JOIN hackathons h ON h.name = x.hackathon JOIN students s ON s.email = x.email;

UPDATE hackathons SET sponsors = '["Example Robotics: Best use of a sensor","Sample Cloud: Best AI project, credits for the team","Placeholder Labs: Best first hackathon project","Made Up Materials"]'
WHERE name = 'MakeMIT' AND sponsors = '[]';

INSERT INTO events (kind, title, date, time, place, text, placeholder)
SELECT 'Prep night', 'MakeMIT prep night', '2027-02-18', '6:00–8:00 PM', 'Spark!, 665 Commonwealth Ave', 'Who’s sponsoring, what wins, and a table for anyone still looking for a team.', 1
WHERE NOT EXISTS (SELECT 1 FROM events WHERE title = 'MakeMIT prep night');
