-- Sample students for the student home, for local development only (npm run seed:home, which writes
-- to the local database and can't reach the real one). Everyone here is made up, and so are the
-- sponsors. Sign in as one of them at /api/auth/google?next=/home&as=maya@bu.edu under npm run dev.
-- dev@bu.edu is a draft nobody else can see, and kai@bu.edu hasn't started, so signing in opens the setup.

DELETE FROM students WHERE email IN ('maya@bu.edu', 'theo@bu.edu', 'priya@bu.edu', 'sam@bu.edu', 'lucia@bu.edu', 'omar@bu.edu', 'hana@bu.edu', 'felix@bu.edu', 'noor@bu.edu', 'dev@bu.edu', 'kai@bu.edu');
DELETE FROM teams WHERE NOT EXISTS (SELECT 1 FROM team_members WHERE team_id = teams.id);

INSERT INTO students (email, google_sub, name, year, major, bio, brings, pronouns, skills, discord, linkedin, github) VALUES
  ('maya@bu.edu', 'sample-1', 'Maya Okafor', 'Second year', 'Computer Engineering', 'I like things that move. Built a plant that texts you when it’s dry.', '["Hardware","Backend","Health"]', 'she/her', '["Soldering without burning myself","Firmware in C","Reading datasheets"]', 'mayabuilds', '', 'https://github.com/example-maya'),
  ('theo@bu.edu', 'sample-2', 'Theo Lindqvist', 'Third year', 'Economics', 'I write, I pitch, and I’ll talk to anyone.', '["Marketing/Business","Design/UI","Climate"]', '', '["Pitching","Talking to users","Slides that aren’t boring"]', 'theol', 'https://linkedin.com/in/example-theo', ''),
  ('priya@bu.edu', 'sample-3', 'Priya Raman', 'First year', 'Data Science', 'First hackathon. I learn fast and I bring snacks.', '["Data Science","Health"]', 'she/her', '["Python","Cleaning messy data"]', '', '', ''),
  ('sam@bu.edu', 'sample-4', 'Sam Whitfield', 'Fourth year', 'Computer Science', 'Four hackathons, two finals. I care about a demo that works.', '["Frontend","Backend","Finance"]', 'he/him', '["React","Getting a demo to work","APIs"]', 'samw', '', 'https://github.com/example-sam'),
  ('lucia@bu.edu', 'sample-5', 'Lucía Fernández', 'Second year', 'Graphic Design', 'I make interfaces people get without being told.', '["Design/UI","Frontend"]', 'she/her', '["Figma","Type","CSS"]', 'lucia.f', '', ''),
  ('omar@bu.edu', 'sample-6', 'Omar Haddad', 'Grad student', 'Mechanical Engineering', 'Robots, mostly. I own too many motors.', '["Hardware","Climate"]', '', '["CAD","Motors","3D printing"]', 'omarh', '', ''),
  ('hana@bu.edu', 'sample-7', 'Hana Mori', 'Third year', 'Education & Human Development', 'Taught middle school science for a summer. Now I want to fix the worksheets.', '["Design/UI","Education","Health"]', 'they/them', '["Teaching","Writing","Paper prototypes"]', '', 'https://linkedin.com/in/example-hana', ''),
  ('felix@bu.edu', 'sample-8', 'Felix Adeyemi', 'First year', 'Undecided', 'I like games that are over in five minutes and stay in your head.', '["Game Dev","Frontend","AR/VR"]', '', '["Godot","Pixel art","Level design"]', 'felixplays', '', ''),
  ('noor@bu.edu', 'sample-9', 'Noor Siddiqui', 'Third year', 'Computer Science', 'I train small models on small data and get them to behave.', '["AI","Backend","Health"]', '', '["Training small models","Python","Evals"]', 'noor.s', '', 'https://github.com/example-noor'),
  ('dev@bu.edu', 'sample-10', 'Dev Patel', 'Second year', 'Business Administration', 'Still writing this.', '["Marketing/Business","Finance"]', '', '[]', '', '', '');

-- How each of them goes at one, and who they're after. All but one are set up.
WITH x (email, pace, looking, wants, hopes, instagram, twitter) AS (VALUES
  ('maya@bu.edu', 'all-in', 3, 'Someone who’ll still be awake at 4 AM and tells me when an idea is bad.', 'People to build with after the hackathon is over, and someone to teach me how to sell what I make.', 'example_maya', 'example_maya'),
  ('theo@bu.edu', 'medium', 3, '', 'A team I’d work with twice.', '', 'example_theo'),
  ('priya@bu.edu', 'mild', 3, 'People who don’t mind questions.', 'To finish one small thing, and to know someone in the room next time.', '', ''),
  ('sam@bu.edu', 'all-in', 2, 'People who start early and cut features late.', 'A win. Two finals so far.', '', ''),
  ('lucia@bu.edu', 'medium', 2, 'A hardware person with opinions about buttons.', 'To design something you can hold.', 'example_lucia', ''),
  ('omar@bu.edu', 'all-in', 3, 'Someone who can make it look like a product.', 'A place to test the arm where nobody minds the mess.', 'example_omar', ''),
  ('hana@bu.edu', 'mild', 2, 'Anyone who has ever hated a worksheet.', '', '', ''),
  ('felix@bu.edu', 'any', 3, '', 'To make a game with other people for once.', '', ''),
  ('noor@bu.edu', 'any', 2, 'Hardware people. I’ll bring the model.', 'I’d like a model to run on something with a battery.', '', 'example_noor')
)
UPDATE students SET (pace, looking, wants, hopes, instagram, x) = (SELECT pace, looking, wants, hopes, instagram, twitter FROM x WHERE x.email = students.email),
  saved_at = datetime('now'), published_at = datetime('now'), planned_at = datetime('now'), social = 'joined'
WHERE email IN (SELECT email FROM x);
UPDATE students SET saved_at = datetime('now') WHERE email = 'dev@bu.edu';

-- MakeMIT is the one with a full directory; three of them are going to Bitcamp as well.
WITH x (hackathon, email, looking, application) AS (VALUES
  ('MakeMIT', 'maya@bu.edu', NULL, 'sent'),
  ('MakeMIT', 'theo@bu.edu', NULL, ''),
  ('MakeMIT', 'priya@bu.edu', NULL, ''),
  ('MakeMIT', 'sam@bu.edu', NULL, 'sent'),
  ('MakeMIT', 'lucia@bu.edu', NULL, 'sent'),
  ('MakeMIT', 'omar@bu.edu', NULL, 'sent'),
  ('MakeMIT', 'hana@bu.edu', NULL, ''),
  ('MakeMIT', 'felix@bu.edu', NULL, ''),
  ('MakeMIT', 'noor@bu.edu', 0, 'sent'),
  ('Bitcamp', 'maya@bu.edu', 1, 'accepted'),
  ('HackMIT', 'maya@bu.edu', NULL, 'sent'),
  ('PennApps', 'maya@bu.edu', NULL, ''),
  ('Bitcamp', 'felix@bu.edu', NULL, ''),
  ('Bitcamp', 'sam@bu.edu', NULL, '')
)
INSERT INTO hackathon_entries (hackathon_id, student_id, looking, application)
SELECT h.id, s.id, x.looking, x.application FROM x JOIN hackathons h ON h.name = x.hackathon JOIN students s ON s.email = x.email;

-- One of the sample nights takes sign-ups on Luma, to see that side of it; the link is only Luma's front page.
UPDATE events SET register_url = 'https://luma.com/' WHERE title = 'Spring demo night' AND placeholder = 1;

-- Made-up faces, as if they'd uploaded a photo.
WITH x (email, key, picture) AS (VALUES
  ('maya@bu.edu', '6d617961000000000000000000000000', X'89504e470d0a1a0a0000000d49484452000001400000014004030000003fbeb89900000018504c54453a2f7814202b6052be1b1a22623c28b4534f8050362cdaf58e5df717000001804944415478daedddcdad82401480d18ba1015ab0055ab0056bb1285ab0055aa0055a70c3c2904c0471600ce7db18ff1e27e26272e1618424499224499224499224e98c556bdfd06edc60bff2f597d23f4140404040404040c0ff0656b9d77f5bd7877631202020202020202020202020202020202060b6eaad7fa075bc1810101010101010f054ebc1d6270808080808080808683ef85637ddde173e6e17030202020202020296b91ebc4eb7c3ecfe5ea5b66f17030202020202020266ad4aadc386c4f1e15f5f6f66fcb07dbb1810101010101010306bf570f07c70301f04040404040404043c743db8763e986a9cdd6f62db7162f34140404040404040c0d8f57ad4a9755993f93a33bdf92020202020202020e05f9d3f182be780e3c2e7cd070101010101010101c3f983613e08080808080808081885ce076ff1ddfc2f353f7c9a0f0202020202020202167dfee0636748673e08080808080808081825fd7ff1de990f02020202020202029675fe60f87d12df41404040404040c033005f8ac7371a49cc5c180000000049454e44ae426082'),
  ('felix@bu.edu', '66656c69780000000000000000000000', X'89504e470d0a1a0a0000000d49484452000001400000014004030000003fbeb89900000018504c544514202b78302cb0463cb4534f261c18744a30926040ffb066b5b218b40000019d4944415478daedddd10d82301000d06258801558c1155881151cca1558c1155cc11558c11ffd246d45eb19dffd986aa42fdecfe5386a37a4d8714880808080808080808080808080808080808080808080808080808080801f88bef60bc79d1b5ea5181010101010101030527443a33af0d5ba508a0101010101010101010101010101010101015398fbc5b918339fdfa41810101010101010f0a7ebc1d12f0808080808080808f897f5e0561d787ebc9e0adf1fcd0f020202020202020286ac079fcf95ac1beb77476ebf418a01010101010101015b443716d665d39b375e0aeb422906040404040404046c73deccd0a82e5cf407010101010101010123455f5a97ad95e7091e77de27d61f04040404040404044c21fb83cff55cb9d1a5f2fafa838080808080808080b1e607b7d65361df70d51f04040404040404048c18fdab755ae9ffdcedbdbe140302020202020202a610fdc13953efa5ccbc60da389f507f101010101010101030e6fce0a93164d11f04040404040404044c919e2f6e1dfa838080808080808080b1e6075b87f94140404040404040c0afc41d1e12458a624ff0100000000049454e44ae426082'),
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

-- What a few of them have made. The pictures are drawn, and the links go to example.com.
WITH x (email, title, link, key, picture) AS (VALUES
  ('maya@bu.edu', 'Plant That Texts You', 'https://example.com/plant', '00000000000000000000000000000001', X'89504e470d0a1a0a0000000d49484452000001e00000012c0403000000e9d07d6900000015504c5445fbf98958c98b2cdaf5ff6b5e0f3b4614283314202b9a2e81ca000005e84944415478daed9d3d729c4a14852f0c90bd2a26f03e54e50d107801249d13cda21c4dae8405386003aef2521c6bc6a517f8690a3dfebae9ee7b6f33874065048cf4f99cbefdc30165177aae2d27000318c000063080010c60000318c000063080010c60000318c000063080011c6d2b187fd62b111195ed7300dffa8f7fbc92393ef003f73fa9cdc1dbf067de87bb0f0b3ce11524ce6578e58873215e316206e0def1fba903df9c0fa40d7ceb3706224703ee771e4b15f8b6fb20260f6900f71e475304be791d4e10b8f73c8e36ac1cf8e67d021406b02ae03ec0195018c000063080010c60005b6d6d8033a03080150197de274061e5c02d29ab59b1814b6d8e8e6ee95699c068c3ac9e2e8fd80fb7ba1c1d2ec5b314c22adbc5652b936e6c692d84556a32345176097fcfdbd8dd1237a916adad10d642d6d0a45aa5b74358b3c452593c6f4bcf1b76d3d5462a7fea0b6cd940379af9f424a31578298933116993c6eaff44bc5bb20f619566ddafd3d267142abc12c29a53e807117db3ff24a3af4a070b61f1e54f7315212cc6fca98ee92163fe34d710c2e2cc9fe60a4258acf9d35c41088b357faaa00df3e64ff34385b0d25098377f9aeb7674789be4e2212ce6fc29d6a595393ab8a7a13080890e953f85c2000630e90d61416100fb002b0c6141610a7ae7a1ed03d4acb6df2e7d6f57a7dfeb120b982b84f5ddf5fcaa8b64699e10d65bd02bc4dbf0a60fdeaf413d91ab0f61fdde73d13592c22142581be7bd076e067ec02bd90413ccd3aafae11021ac36bca3573c9d474a16862ad1ef14b8b4fb0207086195690d2d0384b058f3a7fefdf00cf1395ce9bbeefdb5aef1061e93dff74c037fe9e39c2d95668c7c3e93bad2173c3e3c0e61dd07a2bbb3497aaefc69b080b8f9f48943e3485cff4e22a735bb35e42ef13dab99f2b64a563c069a109b649678fe7adaf9b2eccbb8441993d0ab5a1be7b275ffdb140c435eba88f5994e656bf8b8ca3cc7aae5fda3d6a5ba4ceb5aa7074a7c5d7a4fd92a925e88779398d3d12adaf0c0f926f39cc43ded227039ee9f9777f815de33bcb49c56b5163bfcc0451c4797e339f2f28e541b1e823bba1d4f9297772480ed3ded28f043c8e51d1160ebb275277ac21be2cd01806d3d3d30fffd949c643d7d671638a2a5ed247612f836fabab273a0504b4fa3b0e9f28e0cb095a71d1d7d1bcbb8bc23a4b08da75d4b563f96717947661a6ab1d2e35cb26eaf563b6adbf040874ae2d9d5e9e238c09b658bbd138e6de92d89077e8145dbb084c071810ba1c224a7f0baa7251c1d19b850e7688e363c68123836f08aa7ef877c0460ab6c354ff4cc838ca3a3032f7a5aa664c5075ef4b490c0f12dddc8d527556d58cad1f181173c6debe86eefcfedc4149ef5b498c00cc0b3120fcff8eca1558dae767e7825083ce369074777619b3007f08ca7a53a61264b4f247629595558472770aba50b7b514e029e767274b583f8225ca5ffe769c74eb80a686826e0c26fdee0fa36d94ba762ddff7197c96b2a517594c2c063da15379c258c1ff853d972ee84dffc075e92dd92cfbcc1dbd06cc0234ffb8cb2ba64260f616eba5494ce6ce921f10e475fc3195aa00d7b38ba4b693e5cf8f7491525b500d090e79b5a82189a11b8f01ddd75e92ef1347286e6046ebc040e64e82893873fbfd68ffff373fefb5fd77aa52ec155cbdae3da0ba5bb4c9b0936e038c0a775d2daf1b2b79086e655b8de2bf085d204ce8888640dcddd86b37a4fe9ea48f923f1cb9ece76a87cbd9076855f563c5d3b5f55d193bdb9b4c3ab5a012c0d7c62bb080a0318c0008e3af2087c0d14063080012c35d43a416100035811f00b691d774061000318c021861127280c6000035812f885940eb4a03080011c63207182c20006308065815f48e7b8030a0318c000f61f3b9da03080010c60cb2dfb16e983df1dfe70f0190a0318c0ea80338afeb40b14063080014c124fcfd65018c00006b03c70461a075a5018c0000e3e9ea8a13080010c600dc019291c7740e1c36f31dfd47286c200063080010c60000318c000063080010c60000318c000063080010c60000318c000063080010c60000318c000063080a7dbbf68602f58ee0ed7fc0000000049454e44ae426082'),
  ('maya@bu.edu', 'Curb-Finding Cane', 'https://example.com/cane', '00000000000000000000000000000002', X'89504e470d0a1a0a0000000d49484452000001e00000012c0403000000e9d07d690000000f504c5445fffffffbf9898fa5ff5b6fce14283357d67203000005914944415478daed9dcb6d1b3110862743de53428c5440c00dec4165e7c00602b082c01db881a5919391d85ac9147748ce4b87245610405ffe6ff898dda5be5dc0d60bc1811dd8811dd8811d98cd2bf6ffd33d0380b869fcdbe50c2ec843c6b3bcf0cb04f03f5e69c4789a5718711f70befba33ee0fd8b9fd501e72fdfd005bc37bca30a3837bda507786f7c4f0d706e7e53d95a1a2e9f27649d09bfdb1b2fefbf8872ba7f7bb87df84d71c2f9e326296eb28a184fd77e549ef0fee0fb5a12de0effa8173812cd6cdec4e3077c3d1aff12d5da8aa74b78ff6f6e32a17436d688df0dec876fb7f30c0067030d80a3d16b37370f67e5c059e8d6a1037813ee3452ad5c94ef8777005b77005cc43a8d5d0a5fe43a8d27f31517f1e3c09bbca9e864c29ff782b29cc6d3bcc29ca66cf1642bc0d15c134f92d348d918cbdea6d50a2cc86904634e13292d2762af61ed4e53252cc669575abbd364094b711ac158c45ec3da9d4630e634bdd2bb19e0cd5a4f4b86d3944a8b18b67c5ad2ee3469c2129c463016b1d7b076a7118c393d46e9dd0cf066ada7c5df696aa5d90f5b3e2d69779a3c61ee4e23188bd86b58bbd308c69c1ea7f46e0678b3d6d3e2edf408a5590f5b3e2d69777a48c29c9d463016b1d7b076a7118c39ed4a6b771ac198d3a394661bb1d7b076a78725ccd5e9e14a672bc0d15c9b96a9d338fc1ca7ecd39256609e4e2318737aa4d22c23f61ad6eef4d084393a3d45e96c05389a6bd332741aa71c139a7d5ad20acccf6904634e8f569a5dc45ec3da9d1e9e3037a7a7299dad004773975a98398dd34ea1cf3e2d6905e6e5348231a76728cd2a62af61ed4e4f499893d35395ce5680a3b94b2d8c9cc6a95f72947d5ad20adcef749109dced74ad4295ee8db85047ccbc862b409509dce97421afe26909f70f5bd592d2897ca04660ed7448d411cf4bb8cfe9401d3102ef88813a62f64b4bea882702778ed3c4112370779a38e2054af7442cb386b7534b4c81c02c9c9eaa3487614b42c723885d4bf7b60112a1d373133ed1bdac2281cf0c5ba6ba96844e4f066e75bafebe8ab88a046e759abc77b75ae9fdc1418acee9d9c05bf3905cc6383d1bb8cde942debb5ba774d3b075ddbb23731af92e26ab8e84db9c4e47ff055566c24d4e8711170e1701b7475c4714311a6956ae046e5b5ea6411b8805c06d4e1f8d5255b6d2fb63f73b24b96be9adbb3b5b6402f7391d04ef96da87ad62fc3ead2a14b8cfe92438e1eeee65110adcbebc2cd4a316b31a2ec3ae382c06bee1f4f58d865509f00da7cb759b839a1fb9df68588887e955c0874ed3df68c807f8e638fdc56ab28855fa28e2e7fb8baba06f5a4a63b6842c809b9c56f590c791d361fc430feb95ce0fad26ab5ce0d8dac9a22de98509af795c6d2170bce5f4d0418c63c7a38c9c975602b78ed36a80973c82b954e9a388d39daa0d04d3b23f5dcacbe920f7c9342e53310fa5f3c84c390147738fc4cf777a31709c9e348b1a8e9b1de06df6b79dae068eb387aee54a6f93bfce96410d5f6c9dd412a3b5a36936e367f1d431fd77bbdbc3f887d35ef5697cdede0080f52dcb30b2be3d61f9f7dac94b388d3b2f8d1f7019fb7cb8d73087120e430f046478eb61ba3784055dc075f8412dcc80c3f8eb87cc947efe9868d13f0fa73b455b35028770bfa493ba793881f1d387a9d799ac8147ac33d1d2494bdc81abb51afe729d6960b79434037fde3915830907d5c045ddbd968f195db5039731eb4e14332817e5091f75b78266e0a0e298c707754ea69696e163c8549354640b7cf824a29d9556d5f9b025d8fa3a33f8fe7af3affe00c08f574f582df01bd9471502fc02004f7e7d582f309dd14280e98c9601fc66f11e0fb4044c68b408e0376ba3f40be5e79400fc4468b40860a4fc982206ad9f5ab787b7a5369630e5a7f4cd83033bb0033bb0033bb0033bb0033bb0033bb0033bb0033bb0033bb0033bb0033bb0033bb003b7befe0277f62c243c4741c90000000049454e44ae426082'),
  ('maya@bu.edu', 'Bus Map for My Grandmother', '', '00000000000000000000000000000003', X'89504e470d0a1a0a0000000d49484452000001e00000012c0403000000e9d07d690000000f504c5445f6f7e9ff6b5e2c9a78133cdc14283393726c0d000005504944415478daed9d4b6edb4810864b8f85bd8ab99ac08b814727084617100639b617be00313e01c7c8c6413674760a2089b3f04379b09bd592d255627fdf4652f08346b18a4d5677f38f08000000000000000000000000000000000000000000000000000000000000804b26838af94ae4567124adce7bc01f45446473772a9d35d3a1bcfdf071bcce7dc0ab9f3e8fd5790f78fecb97e374eeafe18f22722bf3d5d0d5a9d5d9d39b91eaf5cb4c446e4536772b995791a30cea5a3701cffafef1f2f5cbdf2f779adda71bf9e373f82883bacb8bf5990c5a27bb74aa330978f3c3c731baea0c029e0d167f8aaeba3a870cdffdf4798cce45594fb3fe3507499e66beed5785056c3f76650fd8baac0d9a07dbb28e06bc0dfe384ce721c936fdb06192a7467fb7f2d93c7c792f8be665beeadfc851b43a07ed443cc3dbe75677be1ab834b53a07653d199e8a7ce6f608dd243048754feeaee1cd2f5f0ed175ad9f24676a1e5a3763d73c533fdc06caba8a9775d2ecbe4a9c71e52194cdf644b3fb3af1f093c24679860775e9494e7a9a518a6739af9ff5657f955d066ec9ffbc7cfef9a038b8529cf7492b6dec4a9addd78a279297945b72d2ecbe569c3be0843bd1ecc3f328385f89d40789fbcee22c7bc0eb6f173aa1761520225ebbe896bab6ac299e849526ed534f8ad8a61f6e9f121bd7d9c9c4461300bab2d63ec8a788ad663c54491ed3148fd9d86517b0d12ab965c026656d1af05059af24616b90526c1b702cc949b3fb7ab175c0d124ff8e7ed83ce0dc63d7cc3ee0503b9134bbdf2f5ebbccb048d776c7ceeeabc513f18b761520493c751cb076152049ec39e071350f56fdb0e76bf8b7ac3c0000000000000000082e0f82cb83e0f280cb032e0fb83cd806bcfc7eefebeb96cd76608f6c54578b6b97876bd9ef7c7ddbb2197bb16a50773db83b746c9b5a66cbe25c1e966710f04439bce974cb0fa5b93cb828ebbcebc30e929c7941dc3ec9d977002c8b7379302e6b83e6c1b6aca30177c11f87e93c24d9a61f364cb2d5b6a5a5cfe6e1dbc57ecb666cf7ba56e7a09d8867b8db6fd9ec4ea17350d6595c1e6681416a7b3f5297876ded27c9999a87dacdd895cbe5a10e94f5325ed667edf210ca663d569787f4249fbbcb43f778dd3f8e5c3fca485d1ed2c6ae51b83ca4dc9247e2f2b04c71c0d0ac0284c57d6731ff8b5a8f5fde8bd6ff42b50a1016779f5d744bdbba389787ba389787fa3eb1ad999c4c6c3401a02bebbb31bda855df97e6f260347659be8a5717e7f250df97e6f23050d62b199fcb4338c949b3fb7ab1f9ebb4b1248fd4e5a12ecee521d04e24cdeef78a9d340f7d65bd3d76765f2dc6e5417079105c1e7079c0e50100000000000000407079c0e5417079c0e50197075c1eb4012fdef27fb3dfb2d9c4ea6448d7886b9787b7ffd6ecafefb66cbe8bacd10eeaaa774f85b93c4c17c5b93c2cce20e0a952a9d32d6e4a73797051d679d7871d2439f382b87d92b3ef005814e7f2605cd606cd836d594703de057f1ca6f390649b7ed830c956db96163e9b87af57fb2d9bff458ea2d5396827e219deedb76cee4ea17350d6595c1ea681416af7305297875de327c9999a87c6cdd895cbe5a10994f5225ed667edf210ca6633569787f4249fbdcb435bf55759d58ed5e5216dec1a85cb43ca2d79242e0f8b9473a35905088bfbce62fe17b5daaf573aa17615202cee9e5c744bbba6389787a6389787e6213115d393898d260074657d37a617b534491ed72bf1466397e5ab784d712e0fcd43692e0f0365bd92f1b93c84939c34bbaf179bbf4e1b4bf2485d1e9ae25c1e02ed44d2ec7eafd849f3d057d6bb6367f7d5625c1e049707c1e50197075c1e000000000000000000000000000000000000a054fe0719032e13d188d5e40000000049454e44ae426082'),
  ('omar@bu.edu', 'Cereal Arm', 'https://example.com/arm', '00000000000000000000000000000004', X'89504e470d0a1a0a0000000d49484452000001e00000012c0403000000e9d07d6900000015504c5445f6f7e9fbf989ffb0662cdaf57b2f2b142833401f22d0ab3414000004c84944415478daeddd416eda4014c6f1c7e064ed4a3d0852f6d52c7c0036d967d543f50ad97000165c20524e902b84bd43e922092534818267c6efbdf9239506aaa4f9e9b3c7f39ec766f253ea7a04010c183060c0800103060c183060c0800103060c183060c0800103060c183060c0800103060c183060c0800103060c183060c0800103060c183060c0800103065ccfa351fb9b3d8bc8a4ad27e1671191edba1af0f3eb5fe9c541b53783582778fbe9978ec1eb2fbef60ade7ef9c229787de415130f07e0edd197246c7c6ab914b939dca55bafe097554d092fdfbf989ed8a73d804b44ab07bcac69d02a18ad02f0522a3a2c958f764cf0527c4d3c8e76a3468b361ff8ad1bd52a8b361b78d78d6a2f8c7673f8c6443578af1bd55e16edb7a7c377a633bde04fba5163efb579c1eb832a6729e2ba3cfcd88d52a74ddf00f8d87f9ad1e2f1063ea85ca7243cfe64b7c9b80b8bcc1ecffc019d883cd4d2c46ba2b90de89fe6d3f4ac68ab69d39689560bb8aba9115f34dad1c15d4da75ac688763c702752cfc9b411a31d01dc89389bb94ebe6e4f8d1f6dc9843b11a7b5497b503d3c2a8a360b7835d31b6d967a7893b1a14c8b4701f8453e16fcadff8437dab7e8e49bf4a3f280d382571f229ed4b1f470d7829bb4eec12ffb62a5de1c87a50711914d5bd15acb07a593ace409af2c5c0fc54c6be89855eb8af8c826ed0f6c62cc2261c0970dd29184fd816d8c595ca8a5e071632361236316831660678334097b1fb34818b0b3318b845d37f072251c291ece7ddccbd55c77c269c7ac5ea4af6ad05abcfda905dcef9ed482d34e2c177bcf1c877580cdccb34818f018c5f07cefb98a84af764fb56cd2f37c01a701a71ea4aff205acf42072ab7bd032d3c033304d485f27ea3e0e67a81383ea8965863a31280f3879c44173032f479d983ae148f1e00f6ca8182661854544ea3222689e58e6a813756fd219eac4a07accca50272a1f566f19a547079b2a864918b0b78925eba5158d5999963d848ada59bac1b9963d04a563562f99963d04c501678938d4b2022f47c29199963fb0b579d6f0dff24644368fe97faff922d3b28790e02ab2e9ccd0b28790e2431d5ec5d1c4b28790e4432c32649c6bd94393e676d2d3f463d6adbe517aadfc130e5283b7da6ff89f7a933ef8108beff4b49c810d7c8805090f02af4fbc2661e3e0ade4fc485512060c38cb4cebd75e35333ff28fd777240c1830605de0fee41b246c1cbc38f19a84ad837b93bb30095fbc132ffc837b8b5bf4a04d7a6130e041e0de60c0c3ce08ddbf9fffe98704fcebb26fbbb0040d0357cb0df7da3a2cdd5bf30e3ec9794f79081870ede0bba2df46c28001031ef8b82ef85d240c58ed81f88e8401ab055f4bb941bac2250f4f397eeaeff37e6a5c9dfd3ffc782ad2f1e8d88747ea33358cd2b6c0518a5df547c22676e2c6fc4c2b16bb8e954ddac236dd38281e62a92bb383c1735c8d8bf23016baf43ed83b8dd9386900c432f75608e6ce54376e5a3cb1c8cd3382b5c5088da3265e2c717794606cbd49e3aa4d7bba83d4445f7de998ff763fbac0a702ecdc9d79382eee1c9e6a6972df47575d03a0cb386089884cf4f5d65f56394f02286cf17c9e64e7f87469d3fdcf5b7e3669111159a6df7b7583ff9a536a758385250f800103060c183060c0800103060c183060c0800103060c183060c080477dfc01a5a8c6e65728c8ca0000000049454e44ae426082'),
  ('lucia@bu.edu', 'A Bus Map That Reads', 'https://example.com/map', '00000000000000000000000000000005', X'89504e470d0a1a0a0000000d49484452000001e00000012c0403000000e9d07d690000000f504c5445f6f7e9ff6b5e2c9a78133cdc14283393726c0d000005504944415478daed9d4b6edb4810864b8f85bd8ab99ac08b814727084617100639b617be00313e01c7c8c6413674760a2089b3f04379b09bd592d255627fdf4652f08346b18a4d5677f38f08000000000000000000000000000000000000000000000000000000000000804b26838af94ae4567124adce7bc01f45446473772a9d35d3a1bcfdf071bcce7dc0ab9f3e8fd5790f78fecb97e374eeafe18f22722bf3d5d0d5a9d5d9d39b91eaf5cb4c446e4536772b995791a30cea5a3701cffafef1f2f5cbdf2f779adda71bf9e373f82883bacb8bf5990c5a27bb74aa330978f3c3c731baea0c029e0d167f8aaeba3a870cdffdf4798cce45594fb3fe3507499e66beed5785056c3f76650fd8baac0d9a07dbb28e06bc0dfe384ce721c936fdb06192a7467fb7f2d93c7c792f8be665beeadfc851b43a07ed443cc3dbe75677be1ab834b53a07653d199e8a7ce6f608dd243048754feeaee1cd2f5f0ed175ad9f24676a1e5a3763d73c533fdc06caba8a9775d2ecbe4a9c71e52194cdf644b3fb3af1f093c24679860775e9494e7a9a518a6739af9ff5657f955d066ec9ffbc7cfef9a038b8529cf7492b6dec4a9addd78a279297945b72d2ecbe569c3be0843bd1ecc3f328385f89d40789fbcee22c7bc0eb6f173aa1761520225ebbe896bab6ac299e849526ed534f8ad8a61f6e9f121bd7d9c9c4461300bab2d63ec8a788ad663c54491ed3148fd9d86517b0d12ab965c026656d1af05059af24616b90526c1b702cc949b3fb7ab175c0d124ff8e7ed83ce0dc63d7cc3ee0503b9134bbdf2f5ebbccb048d776c7ceeeabc513f18b761520493c751cb076152049ec39e071350f56fdb0e76bf8b7ac3c0000000000000000082e0f82cb83e0f280cb032e0fb83cd806bcfc7eefebeb96cd76608f6c54578b6b97876bd9ef7c7ddbb2197bb16a50773db83b746c9b5a66cbe25c1e966710f04439bce974cb0fa5b93cb828ebbcebc30e929c7941dc3ec9d977002c8b7379302e6b83e6c1b6aca30177c11f87e93c24d9a61f364cb2d5b6a5a5cfe6e1dbc57ecb666cf7ba56e7a09d8867b8db6fd9ec4ea17350d6595c1e6681416a7b3f5297876ded27c9999a87dacdd895cbe5a10e94f5325ed667edf210ca663d569787f4249fbbcb43f778dd3f8e5c3fca485d1ed2c6ae51b83ca4dc9247e2f2b04c71c0d0ac0284c57d6731ff8b5a8f5fde8bd6ff42b50a1016779f5d744bdbba389787ba389787fa3eb1ad999c4c6c3401a02bebbb31bda855df97e6f260347659be8a5717e7f250df97e6f23050d62b199fcb4338c949b3fb7ab1f9ebb4b1248fd4e5a12ecee521d04e24cdeef78a9d340f7d65bd3d76765f2dc6e5417079105c1e7079c0e50100000000000000407079c0e5417079c0e50197075c1eb4012fdef27fb3dfb2d9c4ea6448d7886b9787b7ffd6ecafefb66cbe8bacd10eeaaa774f85b93c4c17c5b93c2cce20e0a952a9d32d6e4a73797051d679d7871d2439f382b87d92b3ef005814e7f2605cd606cd836d594703de057f1ca6f390649b7ed830c956db96163e9b87af57fb2d9bff458ea2d5396827e219deedb76cee4ea17350d6595c1ea681416af7305297875de327c9999a87c6cdd895cbe5a10994f5225ed667edf210ca6633569787f4249fbdcb435bf55759d58ed5e5216dec1a85cb43ca2d79242e0f8b9473a35905088bfbce62fe17b5daaf573aa17615202cee9e5c744bbba6389787a6389787e6213115d393898d260074657d37a617b534491ed72bf1466397e5ab784d712e0fcd43692e0f0365bd92f1b93c84939c34bbaf179bbf4e1b4bf2485d1e9ae25c1e02ed44d2ec7eafd849f3d057d6bb6367f7d5625c1e049707c1e50197075c1e000000000000000000000000000000000000a054fe0719032e13d188d5e40000000049454e44ae426082'),
  ('sam@bu.edu', 'Splitter', 'https://example.com/splitter', '00000000000000000000000000000006', X'89504e470d0a1a0a0000000d49484452000001e00000012c0403000000e9d07d6900000015504c5445f6f7e9fbf9892cdaf58fa5ffff6b5e0f5c66142833a3b98ff4000003784944415478daedda3d72e23018c6f1d77cb836376072026672018a1c8086de15874ae57e1b0eb00517d8194eb0c30da0361fde6e9399046c4df44aafc4df45062b92e0c723cb4ea4622dcf758c043060c0800103060c183060c0800103060c183060c08001473c266a3dcf7ed4ba3b259670318bdb3e74c21e3eee4c27649d840b339d84011795956112085c19eb471b5c98eb48195c19ec49135c98ec4a115c19ed8b67698bc3b048005c19ee8d210d38fa55579030e0c8e0ca787f240c183060c0800103060c18306089bb3e2c2222bf9d3fcf32e9849dbd72d9a50cbe046a6306bc0bd6c806f812b015b3740cf02e683312060c183060c0800103060c183060c0800103563896419b917078f0440c2efea826bcb437a275c1137b012b5fc36f626ef550f90b7d13e13e0c183060c0800103060c183060c080014be6fba5ff3cfef5789159c23d5eb9eef3025f3dd4480abcf752251df0d5531d6669abe0bdb74a240c183060c0800103060c183060c0800103061c09bcf05689846d82c79eeaa493f0c2de88d6058fed05ac7c0dbf8ab9d543e5e5d25711eec3800103060c183060c0800103060c18b064be5ffaefd0ef7d9e47c243bd723b6401bea954350c3e28d5b50abea9556696b6013e28d62661c0800103060c183060c0800103060c1830e020e0b9626d12b6001e59fce655df676e6f44eb8247062f2ddd377a1173ab87cacba52f22dc870103060c183060c0800103060c183060c97cbff4af2f25d355ce097ff5ca799b31f83cb83013f0d6a13407f0d9a998593a3df0d6b19c840103060c183060c0800103060c183060c080cd81578ee5249c1a78ea549c43c22b7b235a173cb517b0f235bc1673ab87cacba56beec3800103060c183060c0800103060c18b064bf5ffadef12e2265fd3409b7ef1f3f9f01dc369f727e0670f3cdab9cc1edb72f330637775ee70a6eef9e640a6e1e9ce5086e1f9e66086e7ace79b44c1cdcf6169030e0a4c0cd801212060c183060c080017b39ea0125246c1a7c32de5fe884cbde0286b47170e7386bd53febce7ec265dc111d6148d7316f4a1ae0934bc465e8495a01dcb9445c4be04b38c62c5d46bc8255c0a7e111d7c147b406b87718fedfebb091e0235a6548f7c6526e3e7e060e586553cb805c36be3ab231699dc4e61f0e6ae0cecf273da6f3a4d599e924d4c6b4635199cc57efc1a33bc66d1f61ebe151847fe201060c183060c0803f1fff008ddf700c3ab99ec00000000049454e44ae426082')
)
INSERT INTO student_projects (student_id, title, link, key, content_type, bytes)
SELECT s.id, x.title, x.link, x.key, 'image/png', x.picture FROM x JOIN students s ON s.email = x.email;

-- Maya's Devpost, as if it had been read: made-up projects and wins, with the hackathons' real icons.
-- One of her projects has no picture, and one is on her Devpost but not on her card.
UPDATE student_projects SET link = 'https://devpost.com/software/plant-that-texts-you' WHERE title = 'Plant That Texts You';
UPDATE student_projects SET link = 'https://github.com/example/curb-finding-cane' WHERE title = 'Curb-Finding Cane';
UPDATE student_projects SET link = 'https://example.com/bus-map' WHERE title = 'Bus Map for My Grandmother';
UPDATE students SET devpost = 'https://devpost.com/maya-example', devpost_read_at = datetime('now') WHERE email = 'maya@bu.edu';
INSERT INTO student_projects (student_id, title, link) SELECT id, 'Quiet Hours', 'https://devpost.com/software/quiet-hours' FROM students WHERE email = 'maya@bu.edu';
WITH x (url, title, position) AS (VALUES
  ('https://devpost.com/software/plant-that-texts-you', 'Plant That Texts You', 0),
  ('https://devpost.com/software/quiet-hours', 'Quiet Hours', 1),
  ('https://devpost.com/software/two-minute-choir', 'Two-Minute Choir', 2),
  ('https://devpost.com/software/umbrella-lending-library', 'Umbrella Lending Library', 3)
)
INSERT INTO student_devpost_projects (student_id, url, title, position) SELECT s.id, x.url, x.title, x.position FROM x JOIN students s ON s.email = 'maya@bu.edu';
WITH x (email, hackathon, prize, icon, project, link, day, source) AS (VALUES
  ('maya@bu.edu', 'TreeHacks 2026', 'Best Hardware Hack (1st Place)', 'https://d112y698adiu2z.cloudfront.net/photos/production/challenge_thumbnails/004/240/803/datas/medium_square.png', 'Plant That Texts You', 'https://devpost.com/software/plant-that-texts-you', '2026-02-15', 'devpost'),
  ('maya@bu.edu', 'HackHarvard 2024', 'Second Place Overall', 'https://d112y698adiu2z.cloudfront.net/photos/production/challenge_thumbnails/003/010/436/datas/medium_square.png', 'Quiet Hours', 'https://devpost.com/software/quiet-hours', '2024-10-13', 'devpost'),
  ('maya@bu.edu', 'TreeHacks 2024', 'Most Creative Use of a Text Message', 'https://d112y698adiu2z.cloudfront.net/photos/production/challenge_thumbnails/002/747/405/datas/medium_square.png', 'Two-Minute Choir', 'https://devpost.com/software/two-minute-choir', '2024-02-18', 'devpost'),
  ('maya@bu.edu', 'Charles River Hack Day', 'Third Place', '', 'Bus Map for My Grandmother', '', '2023-11-12', 'self'),
  ('omar@bu.edu', 'HackHarvard 2023', 'Best Use of Motors', 'https://d112y698adiu2z.cloudfront.net/photos/production/challenge_thumbnails/002/580/396/datas/medium_square.png', 'Cereal Arm', '', '2023-10-22', 'self')
)
INSERT INTO student_awards (student_id, hackathon, prize, icon, project, link, day, source)
SELECT s.id, x.hackathon, x.prize, x.icon, x.project, x.link, x.day, x.source FROM x JOIN students s ON s.email = x.email;

-- Where Maya stands at MakeMIT: on a team with Lucía, waiting on Omar, and asked by Theo.
WITH x (sender, receiver, note, status) AS (VALUES
  ('lucia@bu.edu', 'maya@bu.edu', 'Your cane idea needs a handle people want to hold. I can do that.', 'accepted'),
  ('maya@bu.edu', 'omar@bu.edu', 'I have the sensors if you have the motors.', 'pending'),
  ('theo@bu.edu', 'maya@bu.edu', 'I can find ten people to try it by midnight.', 'pending')
)
INSERT INTO team_requests (hackathon_id, from_id, to_id, note, status, answered_at)
SELECT h.id, a.id, b.id, x.note, x.status, CASE x.status WHEN 'accepted' THEN datetime('now') END
FROM x JOIN hackathons h ON h.name = 'MakeMIT' JOIN students a ON a.email = x.sender JOIN students b ON b.email = x.receiver;

-- Felix asks about Bitcamp, and leaves no message.
INSERT INTO team_requests (hackathon_id, from_id, to_id)
SELECT h.id, a.id, b.id FROM hackathons h JOIN students a ON a.email = 'felix@bu.edu' JOIN students b ON b.email = 'maya@bu.edu' WHERE h.name = 'Bitcamp';

INSERT INTO teams (hackathon_id, request_id, size_goal)
SELECT r.hackathon_id, r.id, 4 FROM team_requests r JOIN students a ON a.id = r.from_id JOIN students b ON b.id = r.to_id
WHERE r.status = 'accepted' AND a.email = 'lucia@bu.edu' AND b.email = 'maya@bu.edu';

INSERT INTO team_members (team_id, student_id, hackathon_id)
SELECT t.id, s.id, t.hackathon_id FROM teams t JOIN team_requests r ON r.id = t.request_id JOIN students s ON s.id IN (r.from_id, r.to_id)
WHERE s.email IN ('lucia@bu.edu', 'maya@bu.edu');

-- One that's over, where Maya, Sam and Hana were a team. Hana isn't going to Bitcamp yet; Sam is.
INSERT INTO hackathons (name, starts, ends, location, apply_by, team_max, placeholder)
SELECT 'Sample Fall Hacks', '2026-10-17', '2026-10-18', 'Boston, MA', '2026-10-01', 4, 1
WHERE NOT EXISTS (SELECT 1 FROM hackathons WHERE name = 'Sample Fall Hacks');
WITH x (sender, receiver) AS (VALUES ('maya@bu.edu', 'sam@bu.edu'), ('sam@bu.edu', 'hana@bu.edu'))
INSERT INTO team_requests (hackathon_id, from_id, to_id, status, answered_at)
SELECT h.id, a.id, b.id, 'accepted', datetime('now') FROM x JOIN hackathons h ON h.name = 'Sample Fall Hacks' JOIN students a ON a.email = x.sender JOIN students b ON b.email = x.receiver;
INSERT INTO hackathon_entries (hackathon_id, student_id)
SELECT h.id, s.id FROM hackathons h JOIN students s ON s.email IN ('maya@bu.edu', 'sam@bu.edu', 'hana@bu.edu') WHERE h.name = 'Sample Fall Hacks';
INSERT INTO teams (hackathon_id, request_id, size_goal)
SELECT hackathon_id, MIN(id), 4 FROM team_requests WHERE hackathon_id = (SELECT id FROM hackathons WHERE name = 'Sample Fall Hacks') GROUP BY hackathon_id;
INSERT INTO team_members (team_id, student_id, hackathon_id)
SELECT t.id, s.id, t.hackathon_id FROM teams t JOIN hackathons h ON h.id = t.hackathon_id JOIN students s ON s.email IN ('maya@bu.edu', 'sam@bu.edu', 'hana@bu.edu') WHERE h.name = 'Sample Fall Hacks';

UPDATE hackathons SET sponsors = '["Example Robotics: Best use of a sensor","Sample Cloud: Best AI project, credits for the team","Placeholder Labs: Best first hackathon project","Made Up Materials"]'
WHERE name = 'MakeMIT' AND sponsors = '[]';

INSERT INTO events (kind, title, date, time, place, text, placeholder)
SELECT 'Prep night', 'MakeMIT prep night', '2027-02-18', '6:00–8:00 PM', 'Spark!, 665 Commonwealth Ave', 'Who’s sponsoring, what wins, and a table for anyone still looking for a team.', 1
WHERE NOT EXISTS (SELECT 1 FROM events WHERE title = 'MakeMIT prep night');

-- News from the board: one for everyone, read by nobody yet, and one only for people going to MakeMIT.
DELETE FROM announcements;
INSERT INTO announcements (title, body, link, hackathon_id, created_by)
SELECT 'MakeMIT’s hardware list is out', 'MakeMIT has posted the parts it will lend out over the weekend, and there are more this year than last. This is a sample announcement.

What’s on it: microcontrollers, motors and drivers, sensors, a few cameras, and time on the 3D printers and the laser cutter.

What isn’t: batteries over a certain size, and anything you want to keep. Bring your own if your project depends on it.

Look through the list before the prep night, so your team knows what it can borrow and what to order. Parts go out first come, first served on Saturday morning.', '/hackathons', id, 'sample' FROM hackathons WHERE name = 'MakeMIT';
INSERT INTO announcements (title, body, picture, link, created_by) VALUES
  ('Pick your spring hackathons', 'Applications for the spring ones close soon, so it’s time to decide where you’re going. This is a sample announcement.

Go to Events, filter to hackathons, and select the ones you want. Your card goes up in the directory of each, where people looking for a team can find you.

Then apply on the hackathon’s own site and tick I’ve applied. When you hear back, tick the answer on Home.

Not sure which to pick? If it’s your first, start with one close to Boston.', '/wins/pixx-ar.jpg', '/home/events?show=hackathon', 'sample');

-- A report for the portal's list, so there's one to look at.
INSERT INTO student_reports (student_id, reporter_id, reason, note)
SELECT a.id, b.id, 'spam', 'Sample report. A project’s link goes to a shop.' FROM students a JOIN students b ON b.email = 'priya@bu.edu' WHERE a.email = 'sam@bu.edu';

-- The Protoverse. Deleting the students above took their posts, replies, likes and reports with them.

-- A few have changed their person. Felix only shows to signed-in students.
UPDATE students SET look = '{"hair":1,"outfit":2,"skin":1,"locks":0,"top":3,"trim":0,"legs":1,"shoes":0}' WHERE email = 'maya@bu.edu';
UPDATE students SET look = '{"hair":3,"outfit":0,"skin":2,"locks":1,"top":1,"trim":0,"legs":0,"shoes":0}' WHERE email = 'omar@bu.edu';
UPDATE students SET look = '{"hair":2,"outfit":1,"skin":0,"locks":1,"top":2,"trim":0,"legs":1,"shoes":0}' WHERE email = 'lucia@bu.edu';
UPDATE students SET public = 0 WHERE email = 'felix@bu.edu';

-- One of each kind, a solved question, and one that reports have hidden. All over an hour old, so
-- nobody starts at their limit.
WITH x (email, kind, text, project, topics, ago) AS (VALUES
  ('maya@bu.edu', 'update', 'The plant sent its first text. It was not polite about being dry.', 'Plant That Texts You', '["Hardware"]', '-2 hours'),
  ('omar@bu.edu', 'help', 'The arm drops the box halfway up. More motor, or a lighter arm?', 'Cereal Arm', '["Hardware"]', '-5 hours'),
  ('priya@bu.edu', 'help', 'How do you clean a column that has three kinds of dates in it?', NULL, '["Data Science"]', '-1 day'),
  ('lucia@bu.edu', 'talk', 'Anyone want to walk over to the prep night together?', NULL, '[]', '-2 days'),
  ('sam@bu.edu', 'talk', 'Selling my old keyboard, link in my profile.', NULL, '[]', '-3 days')
)
INSERT INTO protoverse_posts (student_id, kind, text, project_id, topics, created_at)
SELECT s.id, x.kind, x.text, (SELECT id FROM student_projects WHERE student_id = s.id AND title = x.project), x.topics, datetime('now', x.ago)
FROM x JOIN students s ON s.email = x.email ORDER BY datetime('now', x.ago);

-- A drawing: a sun over the sea.
WITH RECURSIVE n (i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 1535),
  square (ink) AS (SELECT CASE
    WHEN (i % 48 - 24) * (i % 48 - 24) + (i / 48 - 20) * (i / 48 - 20) < 90 AND i / 48 < 21 THEN '5'
    WHEN i / 48 >= 21 THEN CASE WHEN (i % 48 + i / 48 * 3) % 11 < 3 THEN '3' ELSE '2' END
    ELSE '0' END FROM n ORDER BY i)
INSERT INTO protoverse_posts (student_id, kind, text, drawing, created_at)
SELECT s.id, 'drawing', 'From the river this morning', (SELECT group_concat(ink, '') FROM square), datetime('now', '-90 minutes') FROM students s WHERE s.email = 'hana@bu.edu';

WITH x (asker, start, email, text) AS (VALUES
  ('omar@bu.edu', 'The arm drops%', 'maya@bu.edu', 'Lighter arm first. Cardboard will tell you in an hour.'),
  ('omar@bu.edu', 'The arm drops%', 'sam@bu.edu', 'Or a counterweight at the back.'),
  ('priya@bu.edu', 'How do you clean%', 'noor@bu.edu', 'Parse each kind on its own, then check what is left over.'),
  ('maya@bu.edu', 'The plant sent%', 'theo@bu.edu', 'I would pay for a rude plant.')
)
INSERT INTO protoverse_replies (post_id, student_id, text, created_at)
SELECT p.id, s.id, x.text, datetime('now', '-70 minutes') FROM x JOIN students a ON a.email = x.asker JOIN protoverse_posts p ON p.student_id = a.id AND p.text LIKE x.start JOIN students s ON s.email = x.email;

UPDATE protoverse_posts SET solved_at = datetime('now', '-1 hour'), helper_id = (SELECT id FROM students WHERE email = 'noor@bu.edu')
WHERE student_id = (SELECT id FROM students WHERE email = 'priya@bu.edu') AND kind = 'help';

INSERT INTO protoverse_news (student_id, kind, post_id, from_id, reply_id)
SELECT p.student_id, 'reply', p.id, r.student_id, r.id FROM protoverse_replies r JOIN protoverse_posts p ON p.id = r.post_id;
INSERT INTO protoverse_news (student_id, kind, post_id, from_id)
SELECT helper_id, 'thanks', id, student_id FROM protoverse_posts WHERE helper_id IS NOT NULL;

-- Three people reported the keyboard, so it's hidden until the board looks.
INSERT INTO protoverse_reports (post_id, reporter_id, reason, note)
SELECT p.id, s.id, 'spam', 'Sample report.' FROM protoverse_posts p JOIN students s ON s.email IN ('maya@bu.edu', 'theo@bu.edu', 'priya@bu.edu') WHERE p.text LIKE 'Selling my old%';
UPDATE protoverse_posts SET hidden_at = datetime('now') WHERE text LIKE 'Selling my old%';

-- Enough likes on the plant for the world to show it, and one on the arm.
INSERT INTO protoverse_likes (project_id, student_id)
SELECT p.id, s.id FROM student_projects p JOIN students s ON s.email IN ('theo@bu.edu', 'sam@bu.edu', 'hana@bu.edu', 'omar@bu.edu') WHERE p.title = 'Plant That Texts You';
INSERT INTO protoverse_likes (project_id, student_id)
SELECT p.id, s.id FROM student_projects p JOIN students s ON s.email = 'maya@bu.edu' WHERE p.title = 'Cereal Arm';
