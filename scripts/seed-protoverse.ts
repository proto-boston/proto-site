// Fills the local Protoverse with a crowd, for development only (npm run seed:protoverse, which
// writes to the local database and can't reach the real one). Everyone and everything here is made
// up. Run it again to start over; it only touches students whose address is at crowd.example.
// How many: node scripts/seed-protoverse.ts 1000, and then the second half of the npm script.

import { mkdirSync, writeFileSync } from 'node:fs'
import { DOMAINS } from '../shared/match.ts'
import { seeded } from '../src/student/skyline.ts'

const COUNT = Number(process.argv[2]) || 210

const NAMES = 'Maya Theo Lucia Sam Hana Omar Priya Kai Zoe Mateo Aisha Jonah Mei Diego Nora Tariq Ines Leo Amara Felix Yuki Rosa Eli Thandi Marco Sofia Arjun Freya Malik Ivy Hugo Leila Finn Naomi Rafael Suki Dara Emre Clara Kofi Anya Joon Talia Bruno Wren Samir Elena Otis Farah Milo Nia Pavel June Hassan Vera Luca Imani Theo Greta Rohan Bea Tomas Lena Idris Paloma Kenji Asha Nico Salma Jude Ada Ravi Celia Dev Marisol Tyler Yara Ezra Minh Noor'.split(' ')
const SURNAMES = 'Abbott Bakshi Castellano Dubois Eriksen Farrow Gallo Hossain Ibarra Jansen Kowalski Lindgren Mbeki Novak Ortega Petrov Quigley Rossi Sandoval Tanaka Ueda Vargas Whitlock Xu Yilmaz Zapata'.split(' ')

const PROJECTS: readonly (readonly [string, string, readonly string[]])[] = [
  ['Plant That Texts You', 'A pot that messages you before the fern gives up.', ['Hardware', 'Climate']],
  ['Splitter', 'Point your phone at a receipt and it works out who owes what.', ['AI', 'Finance']],
  ['Green Line Oracle', 'Guesses when the B train will really come.', ['Data Science', 'Backend']],
  ['Lecture Rewind', 'Search everything your professor said by asking a question.', ['AI', 'Education']],
  ['Quiet Corners', 'A live map of empty study seats on campus.', ['Hardware', 'Frontend']],
  ['Pill Pal', 'A box that lights up the right door at the right time.', ['Health', 'Hardware']],
  ['Terrier Tycoon', 'Run a tiny university and try not to go broke.', ['Game Dev', 'Finance']],
  ['Second Closet', 'Swap clothes with people in your building.', ['Climate', 'Design/UI']],
  ['Sign Bridge', 'Turns signing into captions on a video call.', ['AI', 'Health']],
  ['Charles River Cleanup', 'A little boat that finds floating trash.', ['Hardware', 'Climate']],
  ['Phish Tank', 'Practise spotting scam emails, with a leaderboard.', ['Security', 'Education']],
  ['Night Walk', 'The best lit way home, drawn on the pavement.', ['AR/VR', 'Data Science']],
  ['Beat Kitchen', 'Cook to a rhythm. Burn the onions, lose the beat.', ['Game Dev', 'Design/UI']],
  ['Rent Radar', 'Tells you if that Allston flat is a bad deal.', ['Data Science', 'Finance']],
  ['Dorm Dash', 'Someone on your floor is already going to the shop.', ['Marketing/Business', 'Backend']],
  ['Skeleton Crew', 'Learn anatomy by building the body around you.', ['AR/VR', 'Health']],
  ['Commit Garden', 'Your code history grows into a garden.', ['Frontend', 'Design/UI']],
  ['Low Tide', 'A game where the sea takes one square every turn.', ['Game Dev', 'Climate']],
  ['Mock Me', 'Interview practice that asks the follow-up question.', ['AI', 'Marketing/Business']],
  ['Breath Print', 'Hears a cough coming on before you do.', ['Health', 'AI']],
  ['Lockbox', 'Share a password with a friend for one hour only.', ['Security', 'Backend']],
  ['Field Notes', 'A lab notebook you can talk to with gloves on.', ['Education', 'Health']],
  ['Pocket Synth', 'A musical instrument made from eight buttons and a battery.', ['Hardware', 'Design/UI']],
  ['Carbon Copy', 'Scans your shopping and says what each thing cost the air.', ['Climate', 'Data Science']],
  ['Study Buddy System', 'Finds someone stuck on the same problem right now.', ['Education', 'Backend']],
  ['Ghost Kitchen', 'A cooking game with one honest ghost.', ['Game Dev', 'AR/VR']],
  ['Tiny Turbine', 'A desk fan that makes power, a very small amount.', ['Hardware', 'Climate']],
  ['Zine Machine', 'Drop in photos and get a printed zine.', ['Design/UI', 'Frontend']],
  ['Red Team Rookie', 'Break into a pretend company, one lesson at a time.', ['Security', 'Education']],
  ['Coin Jar', 'Saves the change from every coffee and shows it pile up.', ['Finance', 'Frontend']],
  ['Whale Hello', 'Sorts hours of ocean sound into who is talking.', ['Data Science', 'AI']],
  ['Room Tone', 'Rearrange your dorm before you move the bed.', ['AR/VR', 'Design/UI']],
  ['Pitch Slap', 'Thirty seconds, one idea, brutal feedback.', ['Marketing/Business', 'AI']],
  ['Braille Bot', 'Prints labels you can read with a finger.', ['Hardware', 'Education']],
  ['Shift Swap', 'Trade campus job shifts without a group chat.', ['Marketing/Business', 'Frontend']],
  ['Maze Runner Mouse', 'It is a real mouse shaped robot and it is fast.', ['Hardware', 'Game Dev']],
  ['Sleep Debt', 'Finally, a debt you can pay back by lying down.', ['Health', 'Data Science']],
  ['Open Tab', 'Club budgets that treasurers do not hate.', ['Finance', 'Backend']],
  ['Kite Cam', 'Maps from a camera tied to a kite.', ['Climate', 'Hardware']],
  ['Plot Hole', 'Finds the bit of your essay that makes no sense.', ['Education', 'AI']],
  ['Key Party', 'Encrypted chat rooms that vanish at midnight.', ['Security', 'Frontend']],
  ['Bug Hunt', 'Turn your app’s bugs into monsters and go catch them.', ['Game Dev', 'Backend']],
  ['Muse', 'Finds a museum painting that looks like your outfit.', ['AI', 'Design/UI']],
  ['Side Quest', 'One small dare a day from people near you.', ['Game Dev', 'Marketing/Business']],
  ['Steady Hands', 'A spoon that cancels out a tremor.', ['Health', 'Hardware']],
  ['Heat Map', 'Finds the coldest classroom in August.', ['Data Science', 'Climate']],
]

const HACKATHONS = ['MakeMIT', 'Bitcamp', 'HackMIT', 'PennApps'] as const

const UPDATES = [
  'It works on the second try, every time. Never the first.',
  'We threw out half the code and now it’s faster.',
  'First person who isn’t us used it today!',
  'Soldered at 2 AM. Do not look at the soldering.',
  'New logo. My roommate drew it on a napkin.',
  'Finally fixed the thing I broke on Tuesday.',
  'The demo is in four days and we are calm.',
  'Turns out the sensor was upside down.',
  'We have users. Three of them. Two are my cousins.',
  'Rewrote the whole screen and it fits now.',
  'It runs on a battery! For eleven minutes!',
  'Showed it at build night and got great notes.',
  'Down from nine seconds to one.',
  'Added sound. Took the sound out again.',
  'My mom understood it, so the copy is done.',
  'Learned more this weekend than all of October.',
] as const

/** What someone asks, what it's about, and two answers. */
const QUESTIONS: readonly (readonly [string, readonly string[], readonly [string, string]])[] = [
  ['Does anyone have a spare motor driver? Mine let the smoke out.', ['Hardware'], ['I have two in my desk. Come by build night.', 'Check it isn’t the wiring first, mine was.']],
  ['How do you make a login that isn’t awful?', ['Security', 'Backend'], ['Don’t. Use the university’s sign-in and keep nothing.', 'Email a link instead of asking for a password.']],
  ['Can someone test this on an old phone?', ['Frontend'], ['I have an iPhone 8 that refuses to die. Send it over.', 'The buttons were too small on mine, the rest was fine.']],
  ['Anyone good with batteries? Asking for safety.', ['Hardware', 'Climate'], ['Put a fuse on it before anything else.', 'Buy a pack with protection built in. It’s four dollars more.']],
  ['Who wants to try our game for ten minutes? I’ll watch and say nothing.', ['Game Dev'], ['Me. I’ll break it for you.', 'Played it. I didn’t know I could jump until the end.']],
  ['What do you use for charts when there are ten thousand points?', ['Data Science', 'Frontend'], ['Canvas. Draw them yourself, it’s one loop.', 'Do people need to see all ten thousand?']],
  ['My model is right 94% of the time and useless. What am I missing?', ['AI', 'Data Science'], ['How many of the rows are the boring answer? I bet 94%.', 'Look at the ones it gets wrong, in a list, by hand.']],
  ['How do you price something nobody has paid for yet?', ['Finance', 'Marketing/Business'], ['Say a number out loud to five people and watch their faces.', 'Charge anything. It changes what they tell you.']],
  ['Is there a nice way to show loading that isn’t a spinner?', ['Design/UI', 'Frontend'], ['Show the page’s shape and fill it in.', 'Make it faster and show nothing.']],
  ['Would a nurse really use this? I don’t know any nurses.', ['Health'], ['My mom is one. I’ll ask her tonight.', 'Ask at the Sargent building, they’re kind about it.']],
  ['How do I teach recursion without a tree diagram?', ['Education'], ['Two mirrors facing each other.', 'Let them stack cups. The last cup on is the first off.']],
  ['My headset app makes people sick after a minute. Ideas?', ['AR/VR', 'Game Dev'], ['Never move the camera for them. Fade instead.', 'Add something still at the edge of what they see.']],
]

const random = seeded(20261230)
const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]
const some = <T>(list: readonly T[], chance: number) => list.filter(() => random() < chance)
const text = (value: string) => `'${value.replaceAll("'", "''")}'`
const email = (person: number) => `crowd-${person}@crowd.example`
const student = (person: number) => `(SELECT id FROM students WHERE email = '${email(person)}')`
const ago = (hours: number) => `datetime('now', '-${Math.round(hours * 60)} minutes')`

const sql: string[] = [
  '-- Written by scripts/seed-protoverse.ts.',
  `DELETE FROM students WHERE email LIKE '%@crowd.example';`,
  'DELETE FROM teams WHERE NOT EXISTS (SELECT 1 FROM team_members WHERE team_id = teams.id);',
]
const people: { interests: readonly string[]; project: number; mate: boolean }[] = []
for (const [index, [, , interests]] of PROJECTS.entries()) {
  const team = 1 + Math.floor(random() * 4)
  for (let i = 0; i < team && people.length < COUNT; i++) people.push({ interests: [...interests, ...some(DOMAINS, 0.05)].slice(0, 5), project: index, mate: i > 0 })
}
while (people.length < COUNT) people.push({ interests: some(DOMAINS, 0.16).slice(0, 4), project: -1, mate: false })

for (const [i, person] of people.entries()) {
  const interests = [...new Set(person.interests.length ? person.interests : [pick(DOMAINS)])]
  person.interests = interests
  sql.push(
    `INSERT INTO students (email, google_sub, name, year, major, bio, brings, skills, pace, looking, social, saved_at, published_at, planned_at) VALUES ('${email(i)}', 'crowd-${i}', ${text(`${pick(NAMES)} ${pick(SURNAMES)}`)}, 'Second year', 'Computer Science', 'Made up, for trying the Protoverse.', ${text(JSON.stringify(interests))}, '["Showing up","Trying things"]', 'any', ${1 + Math.floor(random() * 3)}, 'joined', datetime('now'), datetime('now'), datetime('now'));`,
  )
  if (person.project >= 0) {
    const [title] = PROJECTS[person.project]
    sql.push(`INSERT INTO student_projects (student_id, title, link) VALUES (${student(i)}, ${text(title)}, ${text(`https://example.com/${title.toLowerCase().replaceAll(' ', '-')}`)});`)
  }
  for (const name of some(HACKATHONS, 0.28)) sql.push(`INSERT INTO hackathon_entries (hackathon_id, student_id) SELECT id, ${student(i)} FROM hackathons WHERE name = '${name}' LIMIT 1;`)
}

// Everyone with a project has said something about it, some more than once.
for (const [i, { project }] of people.entries()) {
  if (project < 0 || random() < 0.25) continue
  const about = `(SELECT id FROM student_projects WHERE student_id = ${student(i)} LIMIT 1)`
  const line = people.findIndex((person) => person.project === project) === i ? PROJECTS[project][1] : pick(UPDATES)
  sql.push(`INSERT INTO protoverse_posts (student_id, kind, text, project_id, created_at) VALUES (${student(i)}, 'update', ${text(line)}, ${about}, ${ago(2 + random() * 300)});`)
}
// Questions from people into the subject, some answered, some solved, some still waiting.
for (const [index, [question, topics, answers]] of QUESTIONS.entries()) {
  const into = people.flatMap((person, i) => (person.interests.some((interest) => topics.includes(interest)) ? [i] : []))
  const [asker, ...helpers] = into.toSorted(() => random() - 0.5)
  if (asker === undefined) continue
  sql.push(`INSERT INTO protoverse_posts (student_id, kind, text, topics, created_at) VALUES (${student(asker)}, 'help', ${text(question)}, ${text(JSON.stringify(topics))}, ${ago(1 + random() * 60)});`)
  const post = `(SELECT id FROM protoverse_posts WHERE student_id = ${student(asker)} AND kind = 'help' ORDER BY id DESC LIMIT 1)`
  for (const [at, answer] of answers.slice(0, index % 3).entries()) if (helpers[at] !== undefined) sql.push(`INSERT INTO protoverse_replies (post_id, student_id, text, created_at) VALUES (${post}, ${student(helpers[at])}, ${text(answer)}, ${ago(0.2 + random())});`)
  if (index % 5 === 2 && helpers.length) sql.push(`UPDATE protoverse_posts SET solved_at = datetime('now'), helper_id = ${student(helpers[0])} WHERE id = ${post};`)
}
// A few projects are well liked, some of them this week and some long ago, and most have an upvote or two.
for (let project = 0; project < PROJECTS.length; project++) {
  const owner = people.findIndex((person) => person.project === project)
  if (owner >= 0) sql.push(`INSERT OR IGNORE INTO protoverse_likes (project_id, student_id, created_at) SELECT p.id, s.id, ${ago(project % 4 === 0 ? 30 : 24 * 40)} FROM student_projects p, (SELECT id FROM students WHERE email LIKE '%@crowd.example' ORDER BY (id * ${7 + project * 2}) % 211 LIMIT ${project % 6 === 0 ? 12 + ((project * 7) % 31) : project % 3}) s WHERE p.student_id = ${student(owner)};`)
}
// And at each hackathon a few are on teams already, most with room for more.
for (const name of HACKATHONS) {
  for (let team = 0; team < 4; team++) {
    const goal = 3 + (team % 2)
    const free = `SELECT e.student_id FROM hackathon_entries e JOIN students s ON s.id = e.student_id JOIN hackathons h ON h.id = e.hackathon_id WHERE h.name = '${name}' AND s.email LIKE '%@crowd.example' AND NOT EXISTS (SELECT 1 FROM team_members m WHERE m.student_id = e.student_id AND m.hackathon_id = e.hackathon_id) ORDER BY e.student_id LIMIT ${2 + (team % 3 === 2 ? 1 : 0)}`
    sql.push(
      `INSERT INTO teams (hackathon_id, request_id, name, size_goal) SELECT id, ${-1000 - sql.length}, ${text(`${pick(['Late', 'Loud', 'Tiny', 'Second', 'Honest', 'Paper'])} ${pick(['Lobsters', 'Breakfast', 'Robots', 'Attempt', 'Trolley', 'Lanterns'])}`)}, ${goal} FROM hackathons WHERE name = '${name}' LIMIT 1;`,
      `INSERT INTO team_members (team_id, student_id, hackathon_id) SELECT (SELECT MAX(id) FROM teams), f.student_id, (SELECT id FROM hackathons WHERE name = '${name}' LIMIT 1) FROM (${free}) f;`,
    )
  }
}
mkdirSync('.wrangler', { recursive: true })
writeFileSync('.wrangler/seed-protoverse.sql', `${sql.join('\n')}\n`)
console.log(`${people.length} people`)
