-- Sample students for the student home, for local development only (npm run seed:home, which writes
-- to the local database and can't reach the real one). Everyone here is made up, and so are the
-- sponsors. Sign in as one of them at /api/auth/google?next=/home&as=maya@bu.edu under npm run dev.

DELETE FROM students WHERE email IN ('maya@bu.edu', 'theo@bu.edu', 'priya@bu.edu', 'sam@bu.edu', 'lucia@bu.edu', 'omar@bu.edu', 'hana@bu.edu', 'felix@bu.edu', 'noor@bu.edu', 'dev@bu.edu');
DELETE FROM teams WHERE NOT EXISTS (SELECT 1 FROM team_members WHERE team_id = teams.id);

INSERT INTO students (email, google_sub, name, year, major, bio, brings, pronouns, icebreaker, answer, skills, discord, linkedin, github) VALUES
  ('maya@bu.edu', 'sample-1', 'Maya Okafor', 'Second year', 'Computer Engineering', 'I like things that move. Built a plant that texts you when it’s dry.', '["Hardware","Backend","Health"]', 'she/her', 'night', 'soldering, and explaining the bug to a stuffed penguin.', '["Soldering without burning myself","Firmware in C","Reading datasheets"]', 'mayabuilds', '', 'https://github.com/example-maya'),
  ('theo@bu.edu', 'sample-2', 'Theo Lindqvist', 'Third year', 'Economics', 'I write, I pitch, and I’ll talk to anyone.', '["Marketing/Business","Design/UI","Climate"]', '', 'team', 'find ten people to try it by midnight.', '["Pitching","Talking to users","Slides that aren’t boring"]', 'theol', 'https://linkedin.com/in/example-theo', ''),
  ('priya@bu.edu', 'sample-3', 'Priya Raman', 'First year', 'Data Science', 'First hackathon. I learn fast and I bring snacks.', '["Data Science","Health"]', 'she/her', '', '', '["Python","Cleaning messy data"]', '', '', ''),
  ('sam@bu.edu', 'sample-4', 'Sam Whitfield', 'Fourth year', 'Computer Science', 'Four hackathons, two finals. I care about a demo that works.', '["Frontend","Backend","Finance"]', 'he/him', 'night', 'deleting the feature I was proud of at midnight.', '["React","Getting a demo to work","APIs"]', 'samw', '', 'https://github.com/example-sam'),
  ('lucia@bu.edu', 'sample-5', 'Lucía Fernández', 'Second year', 'Graphic Design', 'I make interfaces people get without being told.', '["Design/UI","Frontend"]', 'she/her', 'proud', 'a bus map my grandmother can read.', '["Figma","Type","CSS"]', 'lucia.f', '', ''),
  ('omar@bu.edu', 'sample-6', 'Omar Haddad', 'Grad student', 'Mechanical Engineering', 'Robots, mostly. I own too many motors.', '["Hardware","Climate"]', '', 'proud', 'a robot arm that pours cereal, most of the time.', '["CAD","Motors","3D printing"]', 'omarh', '', ''),
  ('hana@bu.edu', 'sample-7', 'Hana Mori', 'Third year', 'Education & Human Development', 'Taught middle school science for a summer. Now I want to fix the worksheets.', '["Design/UI","Education","Health"]', 'they/them', 'whiteboard', 'ask who it’s for before I draw anything.', '["Teaching","Writing","Paper prototypes"]', '', 'https://linkedin.com/in/example-hana', ''),
  ('felix@bu.edu', 'sample-8', 'Felix Adeyemi', 'First year', 'Undecided', '', '["Game Dev","Frontend","AR/VR"]', '', 'proud', 'a platformer I made in high school. I want to make a better one.', '[]', 'felixplays', '', ''),
  ('noor@bu.edu', 'sample-9', 'Noor Siddiqui', 'Third year', 'Computer Science', 'I train small models on small data and get them to behave.', '["AI","Backend","Health"]', '', 'night', 'watching a loss curve and calling it relaxing.', '["Training small models","Python","Evals"]', 'noor.s', '', 'https://github.com/example-noor'),
  ('dev@bu.edu', 'sample-10', 'Dev Patel', 'Second year', 'Business Administration', '', '["Marketing/Business","Finance"]', '', '', '', '[]', '', '', '');

-- MakeMIT is the one with a full directory; two of them are going to Bitcamp as well.
WITH x (hackathon, email, goal, needs, building, looking, applied, why, wants) AS (VALUES
  ('MakeMIT', 'maya@bu.edu', 'win', '["AI","Design/UI"]', 'A cane that feels the curb before you do.', 3, 1, 'I want to finish something with a real circuit in it, and win with it.', 'Someone who’ll still be awake at 4 AM and tells me when an idea is bad.'),
  ('MakeMIT', 'theo@bu.edu', 'compete', '["Hardware","Backend"]', '', 3, 0, 'Good people, an odd idea, and one demo that works.', ''),
  ('MakeMIT', 'priya@bu.edu', 'learn', '[]', '', 3, 0, 'To see what a hackathon is like and finish one small thing.', 'People who don’t mind questions.'),
  ('MakeMIT', 'sam@bu.edu', 'win', '["Hardware","Design/UI"]', '', 2, 1, 'Two finals, no win yet. This is the one.', 'People who start early and cut features late.'),
  ('MakeMIT', 'lucia@bu.edu', 'compete', '["Hardware","Backend"]', 'Something you can hold that isn’t a phone.', 2, 1, 'I’ve only designed for screens. I want to try something you can hold.', 'A hardware person with opinions about buttons.'),
  ('MakeMIT', 'omar@bu.edu', 'win', '["Frontend","Marketing/Business"]', 'An arm that sorts recycling from a photo.', 3, 1, 'To build the arm for real, with a team this time.', 'Someone who can make it look like a product.'),
  ('MakeMIT', 'hana@bu.edu', 'learn', '["Frontend"]', '', 2, 0, '', 'Anyone who has ever hated a worksheet.'),
  ('MakeMIT', 'felix@bu.edu', 'learn', '[]', '', 3, 0, 'To make a game with other people for once.', ''),
  ('MakeMIT', 'noor@bu.edu', 'win', '["Hardware","Design/UI"]', '', 2, 1, 'I’d like a model to run on something with a battery.', 'Hardware people. I’ll bring the model.'),
  ('MakeMIT', 'dev@bu.edu', 'compete', '["Frontend","Backend"]', '', 0, 0, '', ''),
  ('Bitcamp', 'felix@bu.edu', 'learn', '[]', '', 3, 0, '', ''),
  ('Bitcamp', 'sam@bu.edu', 'compete', '["Design/UI"]', '', 3, 0, '', '')
)
INSERT INTO hackathon_entries (hackathon_id, student_id, goal, needs, building, looking, application, why, wants)
SELECT h.id, s.id, x.goal, x.needs, x.building, x.looking, CASE x.applied WHEN 1 THEN 'sent' ELSE '' END, x.why, x.wants
FROM x JOIN hackathons h ON h.name = x.hackathon JOIN students s ON s.email = x.email;

-- One of the sample nights takes sign-ups on Luma, to see that side of it; the link is only Luma's front page.
UPDATE events SET register_url = 'https://luma.com/' WHERE title = 'Spring demo night' AND placeholder = 1;

-- Made-up faces for most of them, as if they'd uploaded a photo. The rest show their initials.
WITH x (email, key, picture) AS (VALUES
  ('theo@bu.edu', '7468656f000000000000000000000000', X'89504e470d0a1a0a0000000d49484452000001400000014004030000003fbeb89900000018504c544514202b1d3f8f2b56b8b4534fc98a3cd9a67cf0c39af7ef7ac92f4eb7000001704944415478daedd8cd0d83300c065056e80a5da12bb042576005d6ef052e4851fe9c2ab4efbb191cf2c4c9f2f2983c0b20202020202020202020202020202020202020202020202020202020e014c0b533808080808080808080f704aec101040404040404040404040404040404040404fc3de096092020202020202020e0bd815b67000101010101010101ef094c5db81c297d7e061010101010101010702ee0f348aa8e06e6ee3b6b4040404040404040c0b1c0d2c62d38a53f061010101010101010702cb0b4310a5a7b1f2020202020202020e0586069636e91f9baa47771593d5103020202020202020236016b07c81c340ad63c510302020202020202020edd0f5eeb7726bddf0704040404040404041c0b6c3d78d63960eff7010101010101010101c7024b1bf744728bcbd4b9f0891a1010101010101010b009987ab17f39d5133520202020202020206008b076401d95ea891a1010101010101010300468a20604040404040404fc6be0075264c0cacb4d60430000000049454e44ae426082'),
  ('priya@bu.edu', '70726979610000000000000000000000', X'89504e470d0a1a0a0000000d49484452000001400000014004030000003fbeb89900000018504c54450f5c6614202b1782901b1a229c6440b4534fb97a4effb066c8fb534d0000014f4944415478daeddbb10d833010405156c80a598115b242566005d6a7a142b28ce1cec2c9fb1d20c413d5e910d32449922449922449922449d289e69b0102020202020202028e059c93030404040404040404040404040404040404041c17b834060808080808080808383670b9192020202020202020e06f015f7b67cf0302020202020202023e13f8de3b1ef702969e0f0808080808080808980bacc9b3179897df1c20202020202020206008f0eec01af5413b6da2060404040404040404ecb21ffc1e7adc440d080808080808080818b21f8cfaf1396da20604040404040404044cdd0f1efb54aadd1f3e5103020202020202020276d90f4601d3266a4040404040404040c0d0fde05aa8b6b82cdd173e510302020202020202025e02962eac9d6b7e9380808080808080808021c0d285dec0e6891a1010101010101010300468a20604040404040404fc6be006a927890e86b76b770000000049454e44ae426082'),
  ('sam@bu.edu', '73616d00000000000000000000000000', X'89504e470d0a1a0a0000000d49484452000001400000014004030000003fbeb89900000018504c544514202b17151a2fd6f55a26306f452b7d34408a5a3ab4534ffaa631c8000001704944415478daedd8cb0d83301005405aa0055a480b69212dd002ede7021724cbdf8d80ccbb196c3ce2f4b4d3ebe2990001010101010101012f0d9c330104040404040404047c1670ee0c2020202020202020e0bd8073700001010101010101010101010101010101010101010101010101010101ef015c3b03080808080808080808080808080808080808f81ce0b4a7f4392020202020202020e035819f3da975aa80d6028fe4ee3bd6808080808080808080b1c0d28debe094fe184040404040404040c05860e9c651d0dafb0001010101010101016381a51b7383cced94dec16575a30604040404040404046c02d616c81c7414acb95103020202020202020286ce07cfeb7726bddf0704040404040404048c05b61e3cd63960eff70101010101010101016381a51b97447283cbd4b9e18d1a1010101010101010b009987ab1fc38d58d1a10101010101010107008b0b6a046a5ba510302020202020202020e016ad480808080808080807f0dfc0254c2b395094ec1b30000000049454e44ae426082'),
  ('lucia@bu.edu', '6c756369610000000000000000000000', X'89504e470d0a1a0a0000000d49484452000001400000014004030000003fbeb89900000018504c544514202b2b2f7a3d43a65b2f22b4534fc98f66e3ad82ff6f61d89ac62d0000016a4944415478daedd9cb0d83301005405a480b698116d2425a480bb49f0b5c902ce3cf5a26997733607b8e4fcbf2983c0b20202020202020202020202020202020202020202020202020202020e014c0b531808080808080808080f702aec101040404040404040404040404040404040404bc2ff053184040404040404040c07b033f8d010404040404040404fc2de0b2e7ea734040404040404040c03981cf3de7f52860ea7e4040404040404040c05860eac5a80166ee7e4040404040404040c058606b61edf5433bac510302020202020202020e990fbe4e99ae5103020202020202020256cd0753ebd2a25a7afee5460d0808080808080808d804acdd78acdf99b49e0f0808080808080808180bacdd78ac73c0d6f30101010101010101016381573fdc12c90d2e53fbba376a4040404040404040c02a60eac53638c58d1a1010101010101010b00bb0b4a046a5b85103020202020202020276016ad480808080808080807f0dfc02deb77cca63bc3dfd0000000049454e44ae426082'),
  ('omar@bu.edu', '6f6d6172000000000000000000000000', X'89504e470d0a1a0a0000000d49484452000001400000014004030000003fbeb89900000018504c544514202b201a186b3b1c8f52268f9bffa97149c4706ac98d60e2eee4c9000001754944415478daeddcc90d83301405405aa085b4901668212da485b49f0bbe58b2bcfe089479378397393e5982ed71f16c80808080808080808080808080808080808080808080808080808080809700ee93010404040404040404bc27705f1c404040404040404040404040404040404040c0fb013f9301040404040404040404040404040404040404bc1fb074e076a6f5790a2020202020202020e0b580cf33a571a9b0f602d33eb5f3d21810101010101010103016d83a31ea02b3763e2020202020202020602cb0b7b0965203e5096bd480808080808080808021f78335e83bcb2cacbb510302020202020202020e015b27e61799b33fc259dea80101010101010101018780bd05321fbf2a99dd1f1010101010101010301638ba308d6bc0d9fd0101010101010101016381ad138f426a1fb894d62d6fd480808080808080808043c0d28be3c7e96ed48080808080808080804b80bd05352add8d1a1010101010101010700950a30604040404040404fc6be0176de206bbc39a1a360000000049454e44ae426082'),
  ('hana@bu.edu', '68616e61000000000000000000000000', X'89504e470d0a1a0a0000000d49484452000001400000014004030000003fbeb89900000018504c54450f5c6614202b17829023202ab4534fdbb088f2cfa8f2f5f7cd1dfe51000001664944415478daedd8c10d83300c055056e80a5da12b7485aec00aacdf0b5c90a2106207aabe7f3304f9e153e469eaccab92e9ea00020202020202020202020202020202020202020202020202020202020e015d0e060404040404040404bc252c1d0a080808080808080808080808080808080808980e9c3b03080808080808080808080808080808080808f87bc052c3c79aa3cfb7000202020202020202de0bf85c53aaa381b57efb1a1010101010101010300778f4e01c9cb0c9010202020202020202760147435bfb010202020202020202e6025bffa4d4f8bdcbb0cd2a20202020202020206017301a1a054b9b24202020202020202060d77e705f7f2a193e394040404040404040c021fbc1adae01a30601080808080808080898033c7a7029a4b6b82c7d173e394040404040404040c053c0d28b65709a2709080808080808080818026cbda066a5f9460d0808080808080808180274a30604040404040404fc6be017daad56ff2ef2f35b0000000049454e44ae426082'),
  ('noor@bu.edu', '6e6f6f72000000000000000000000000', X'89504e470d0a1a0a0000000d49484452000001400000014004030000003fbeb89900000018504c544514202b2a1b173fc7b05a26307d3440b07d53b4534fcf9a6d6d623230000001634944415478daeddbc10d8330100440b7400bb49016d2425a480bb49f0f2f4b9603dc592699fdc1c9f23c5787288fc9530001010101010101010101010101010101010101010101010101010101a7002e17030808080808080808782fe0921c404040404040404040404040404040404040c0fb02b783010404040404040404bc3770bb184040404040404040c0df02963ddfbe0704040404040404049c13f8dc533f8f02b6ee070404040404040404cc05b606a31698bdfb0101010101010101017381570b6bd407edb4460d080808080808080838643ff8ae325da30604040404040404040cd90f46fdf89cd6a801010101010101010153f783755e9df4ce87376a4040404040404040c021fbc128605aa30604040404040404040cdd0fae8df41697ad73e18d1a1010101010101010f014b0355807e770a30604040404040404040c01b606a381871b352020202020202020600850a30604040404040404fc6be007843af1e8cf854b760000000049454e44ae426082')
)
INSERT INTO student_photos (student_id, key, content_type, bytes)
SELECT s.id, x.key, 'image/png', x.picture FROM x JOIN students s ON s.email = x.email;

-- Where Maya stands at MakeMIT: on a team with Lucía, waiting on Omar, and asked by Theo.
WITH x (sender, receiver, note, status) AS (VALUES
  ('lucia@bu.edu', 'maya@bu.edu', 'Your cane idea needs a handle people want to hold. I can do that.', 'accepted'),
  ('maya@bu.edu', 'omar@bu.edu', 'I have the sensors if you have the motors.', 'pending'),
  ('theo@bu.edu', 'maya@bu.edu', 'I can find ten people to try it by midnight.', 'pending')
)
INSERT INTO team_requests (hackathon_id, from_id, to_id, note, status, answered_at)
SELECT h.id, a.id, b.id, x.note, x.status, CASE x.status WHEN 'accepted' THEN datetime('now') END
FROM x JOIN hackathons h ON h.name = 'MakeMIT' JOIN students a ON a.email = x.sender JOIN students b ON b.email = x.receiver;

INSERT INTO teams (hackathon_id, request_id, size_goal)
SELECT r.hackathon_id, r.id, 4 FROM team_requests r JOIN students a ON a.id = r.from_id JOIN students b ON b.id = r.to_id
WHERE r.status = 'accepted' AND a.email = 'lucia@bu.edu' AND b.email = 'maya@bu.edu';

INSERT INTO team_members (team_id, student_id, hackathon_id)
SELECT t.id, s.id, t.hackathon_id FROM teams t JOIN team_requests r ON r.id = t.request_id JOIN students s ON s.id IN (r.from_id, r.to_id)
WHERE s.email IN ('lucia@bu.edu', 'maya@bu.edu');

UPDATE hackathons SET sponsors = '["Example Robotics: Best use of a sensor","Sample Cloud: Best AI project, credits for the team","Placeholder Labs: Best first hackathon project","Made Up Materials"]'
WHERE name = 'MakeMIT' AND sponsors = '[]';

INSERT INTO events (kind, title, date, time, place, text, placeholder)
SELECT 'Prep night', 'MakeMIT prep night', '2027-02-18', '6:00–8:00 PM', 'Spark!, 665 Commonwealth Ave', 'Who’s sponsoring, what wins, and a table for anyone still looking for a team.', 1
WHERE NOT EXISTS (SELECT 1 FROM events WHERE title = 'MakeMIT prep night');
