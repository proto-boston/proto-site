// Every word beside the Protoverse's world: the forum, the composer, and what opens for a post, a
// project, a person or a place in the world (src/protoverse/Board.tsx).

import type { ReportReason } from '../../shared/match'
import type { PostKind } from '../../shared/protoverse'

const people = (count: number) => (count === 1 ? '1 person' : `${count} people`)
const first = (name: string) => name.trim().split(/\s+/)[0]

export const BOARD = {
  label: 'Beside the world',
  close: 'Close',
  /** Said to a screen reader before where Back goes. */
  back: 'Back to',
  forum: 'Forum',
  post: { update: 'Update', help: 'Question', drawing: 'Drawing', talk: 'Post' } satisfies Record<PostKind, string>,
  you: 'You',
  signIn: 'Sign In to Join',
  finish: 'Finish Your Profile to Join',
  stopped: 'Proto has stopped you from posting. You can still look around.',
  alone: 'This browser can’t draw the world, so here’s the forum by itself.',
  more: (count: number) => `Show ${count} More`,
  cancel: 'Cancel',
  send: 'Send',
  sending: 'Sending…',
  someone: 'Someone who’s left',
} as const

/** Something in the address that isn't there. */
export const GONE = {
  post: ['This Post Is Gone', 'Whoever wrote it may have taken it down.'],
  person: ['Nobody Here by That Link', 'They may have left, or only show themselves to students who are signed in.'],
  project: ['This Project Is Gone', 'It may have come off its owner’s profile.'],
  place: ['Nothing Here', 'This place goes once a hackathon is over.'],
  hackathon: ['Sign In to See This One', 'Who’s going to a hackathon is only shown to students who are signed in.'],
  toForum: 'See the Forum',
} as const

export const LIST = {
  title: 'Forum',
  latest: 'Latest Posts',
  show: 'Show',
  all: 'All',
  kinds: { update: 'Updates', help: 'Questions', drawing: 'Drawings', talk: 'Talk' } satisfies Record<PostKind, string>,
  empty: {
    all: 'Nobody’s posted yet. The first one starts the whole thing.',
    update: 'No updates yet. Tell everyone how yours is going.',
    help: 'No questions yet. Ask the first one.',
    drawing: 'No drawings yet. You could be the first.',
    talk: 'Nobody’s talking yet. Say something.',
  } satisfies Record<PostKind | 'all', string>,
  start: { all: 'Write a Post', update: 'Write an Update', help: 'Ask a Question', drawing: 'Draw Something', talk: 'Write a Post' } satisfies Record<PostKind | 'all', string>,
  replies: (count: number) => (count === 1 ? '1 reply' : `${count} replies`),
  answers: (count: number) => (count === 1 ? '1 answer' : `${count} answers`),
  unanswered: 'No answers yet',
  solved: 'Solved',
} as const

/** What you could do next, each one beginning with the doing of it. */
export const STEP = {
  title: 'For You',
  answers: (count: number, name: string) => (count === 1 ? `Read ${first(name)}’s answer to your question` : `Read ${count} answers to your question`),
  answer: (name: string, topic: string) => `Help ${name} with ${topic}`,
  team: (name: string, hackathon: string) => `Ask ${name} to join you at ${hackathon}`,
  first: 'Write your first post',
} as const

export const POST = {
  answers: (count: number) => (count === 0 ? 'Answers' : LIST.answers(count).replace('a', 'A')),
  replies: (count: number) => (count === 0 ? 'Replies' : LIST.replies(count).replace('r', 'R')),
  noAnswers: 'Nobody’s answered yet.',
  noReplies: 'No replies yet.',
  /** After who's asking, and after You. */
  asks: 'asks',
  ask: 'ask',
  about: 'About',
  answer: 'Your answer',
  reply: 'Your reply',
  signIn: { help: 'Sign In to Answer', other: 'Sign In to Reply' },
  helped: 'Solved it',
  thanks: (name: string) => `${name} solved it`,
  alone: 'Solved',
  solve: 'Mark as Solved',
  who: 'Who helped you?',
  nobody: 'I Worked It Out Myself',
  unsolve: 'Open It Again',
  saving: 'Saving…',
  remove: 'Delete',
  sure: { post: 'Delete this for everyone?', reply: 'Delete this reply for everyone?' },
  keep: 'Keep It',
  removing: 'Deleting…',
  empty: 'Write something first',
} as const

export const REPORTING = {
  open: 'Report',
  /** Said to a screen reader, after the button's own word. */
  of: (name: string) => ` what ${name} wrote`,
  why: 'What’s wrong with it?',
  note: 'What happened (optional)',
  send: 'Send Report',
  sending: 'Sending…',
  sent: 'Thanks. Someone at Proto will take a look. We won’t say it was you.',
  reasons: {
    fake: 'Pretending to be someone',
    offensive: 'Offensive words or pictures',
    harassment: 'Harassment',
    spam: 'Spam or selling something',
    other: 'Something else',
  } satisfies Record<ReportReason, string>,
} as const

export const WRITING = {
  title: 'New Post',
  kind: 'What kind?',
  kinds: { update: 'Project Update', help: 'Ask for Help', drawing: 'Drawing', talk: 'Open Talk' } satisfies Record<PostKind, string>,
  text: { update: 'What’s new with it?', help: 'What do you need a hand with?', drawing: 'Say something about it (optional)', talk: 'What’s on your mind?' } satisfies Record<PostKind, string>,
  project: 'Which project?',
  noProjects: 'Updates are about a project on your profile, and you haven’t added one yet.',
  toProfile: 'Add a Project',
  topics: 'What’s it about? Pick up to 3',
  reaches: (count: number, topics: string) => (count === 0 ? `Nobody’s into ${topics} yet, but everyone can see it.` : count === 1 ? `1 person is into ${topics}.` : `${count} people are into ${topics}.`),
  post: { update: 'Post Update', help: 'Post Question', drawing: 'Post Drawing', talk: 'Post' } satisfies Record<PostKind, string>,
  posting: 'Posting…',
  needs: { text: 'Write something first', project: 'Pick the project it’s about', topics: 'Pick what it’s about, so the right people see it', drawing: 'Draw something first' },
  signIn: 'Anyone can read along. Posting takes an account, so people know who they’re talking to.',
} as const

export const DRAWING_BOARD = {
  canvas: 'Drawing, 48 squares across and 32 down',
  keys: 'Arrow keys move and Space draws. P is the pencil, E the eraser, F fills, M mirrors, and 1 to 8 pick an ink.',
  at: (x: number, y: number, ink: string) => `${x + 1} across, ${y + 1} down, ${ink}`,
  tools: 'Tools',
  pencil: 'Pencil',
  eraser: 'Eraser',
  fill: 'Fill',
  mirror: 'Mirror',
  size: 'Pencil size',
  sizes: ['Small', 'Medium', 'Large'],
  undo: 'Undo',
  redo: 'Redo',
  wipe: 'Start Over',
  ink: 'Ink',
  /** By their place in DRAWING_INKS, the paper first. */
  inks: ['Paper', 'Night', 'Blue', 'Sky', 'Iris', 'Sun', 'Amber', 'Rose', 'Green'],
  idea: 'Give Me an Idea',
  another: 'Another Idea',
  ideas: [
    'What you ate today, but it has legs',
    'The T, if it were an animal',
    'Your project as a superhero',
    'The last thing that broke',
    'Your desk right now, honestly',
    'A robot on its day off',
    'The Charles at night',
    'Your laptop’s real face',
    'A bug you fixed, waving goodbye',
    'What 3 AM looks like',
    'Something tiny, made enormous',
    'Your team as vegetables',
  ],
} as const

export const PROJECT = {
  visit: 'Open Project',
  like: 'Upvote',
  liked: 'Upvoted',
  upvote: (title: string) => `Upvote ${title}`,
  upvotes: (count: number) => (count === 1 ? '1 upvote' : `${count} upvotes`),
  comments: (count: number) => (count === 1 ? '1 comment' : `${count} comments`),
  together: (name: string, more: number) => (more === 0 ? `${first(name)} is looking at this too.` : `${first(name)} and ${more === 1 ? '1 other' : `${more} others`} are looking at this too.`),
  by: 'Made By',
  posts: 'Updates and Feedback',
  none: 'No updates yet.',
  noneMine: 'No updates yet. People would like to hear how it’s going.',
  update: 'Post an Update',
  give: 'Give Feedback',
  label: (title: string) => `Your feedback on ${title}`,
  /** How feedback starts when it can't be tied to the project itself. */
} as const

export const PERSON = {
  into: 'Into',
  making: 'Making',
  posts: 'Latest Posts',
  going: 'Going To',
  noProjects: 'Looking for something to work on.',
  looking: 'Looking for a team',
  onTeam: (team: string) => (team ? `On ${team}` : 'On a team'),
  full: 'On a full team',
  profile: 'See Full Profile',
  you: 'Change How You Look',
} as const

export const ASK = {
  open: 'Ask to Team Up',
  forOne: (hackathon: string) => `Ask to Team Up for ${hackathon}`,
  which: 'For which hackathon?',
  note: 'Say why (optional)',
  send: 'Send Request',
  sending: 'Sending…',
  sent: (name: string, hackathon: string) => `You asked ${first(name)} about ${hackathon}. The answer comes to Mail.`,
  teamed: (name: string, hackathon: string) => `${first(name)} had already asked you, so you’re a team for ${hackathon}.`,
  together: (hackathon: string) => `You’re on a team together for ${hackathon}.`,
} as const

export const PLACE = {
  /** What the places for everyone who fits nowhere else are called. */
  others: { projects: 'Open to Ideas', interests: 'Still Choosing', hackathons: 'Not Going Yet' },
  into: (count: number, making: number) => (count === 0 ? 'Nobody’s here yet.' : `${count === 1 ? '1 person is' : `${count} people are`} into this${making === 0 ? '' : making === count ? ', all building something' : `, ${making} building something`}.`),
  going: (when: string, count: number) => `${when}. ${count === 0 ? 'Nobody’s going yet.' : count === 1 ? '1 person is going.' : `${count} people are going.`}`,
  here: (count: number) => (count === 0 ? 'Nobody’s here.' : `${people(count)} here.`),
  read: (count: number) => (count === 1 ? 'Read the Answer' : 'Read the Answers'),
  yourQuestion: 'Your question has an answer',
  answer: (name: string) => `Answer ${first(name)}`,
  asksYou: (name: string) => `${name} asks`,
  ask: 'Ask a Question',
  askToo: 'Ask Your Own',
  askWhy: (count: number, topic: string) => (count === 0 ? `Be the first to ask about ${topic}.` : count === 1 ? `There’s 1 person into ${topic} to ask.` : `There are ${count} people into ${topic} to ask.`),
  go: (name: string) => `Say You’re Going to ${name}`,
  goWhy: 'Then you can ask people here to team up.',
  pickWhy: 'Pick a hackathon, and you’ll stand with everyone else who’s going.',
  pick: 'See the Hackathons',
  team: (name: string) => `Ask ${first(name)} to Team Up`,
  brings: (list: string) => `Brings ${list}`,
  shares: (list: string) => `Also into ${list}`,
  bringsYou: (name: string, list: string) => `${name} brings ${list}, which you don’t have yet.`,
  sharesYou: (name: string) => `${name} is into the same things as you.`,
  teamed: 'See Your Team',
  teamedWhy: 'Your team is set.',
  nobody: 'See Everyone Going',
  nobodyWhy: 'Nobody’s free to ask right now.',
  write: 'Write a Post',
  start: 'Tell people here what you’re looking for.',
  signIn: 'Sign In to Join In',
  signInWhy: { interests: 'Answer a question here, or ask your own.', hackathons: 'Find a team here, or start one.', projects: 'Say what you’re looking for, or what you’re making.' },
  questions: 'Open Questions',
  people: 'People Here',
  teams: 'Teams',
  yourTeam: 'Your team',
  unnamed: (name: string) => `${first(name)}’s Team`,
  room: (count: number) => (count === 0 ? 'Full' : count === 1 ? '1 open spot' : `${count} open spots`),
  looking: 'Looking for a Team',
  everyone: 'Everyone Going',
  recent: 'Recent Posts',
  making: (title: string) => `Making ${title}`,
  ask1: 'Ask',
  was: 'Asked',
  askThem: (name: string) => `Ask ${name} to team up`,
} as const
