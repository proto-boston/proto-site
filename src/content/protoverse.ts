// Every word on the Protoverse's page.

import type { PostKind } from '../../shared/protoverse'

export const PROTOVERSE_PATH = '/protoverse'

const people = (count: number) => (count === 1 ? '1 person' : `${count} people`)

export const PROTOVERSE = {
  title: 'Protoverse',
  description: 'Walk through everyone at Proto and see what they’re building.',
  home: 'Home',
  world: 'The Protoverse: a crowd of students and their projects',
  group: 'Group everyone by',
  groups: { projects: 'Projects', interests: 'Interests', hackathons: 'Hackathons' },
  search: 'Find people building…',
  clear: 'Clear search',
  found: (count: number, words: string) => (count === 0 ? `Nobody yet for “${words}”` : `${people(count)} for “${words}”`),
  /** The places for people who fit nowhere else. */
  others: { projects: 'Open to Ideas', interests: 'Still Choosing', hackathons: 'Not Going Yet' },
  rooms: { building: 'Building Something', open: 'Open to Ideas', looking: 'Looking for a Team', gave: 'Gave Feedback', team: (name: string) => `${name}’s Team` },
  back: 'Back to Everyone',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  keys: 'to walk',
  space: 'Space',
  jump: 'to jump',
  drag: 'Drag to look around',
  you: 'You',
  noProject: 'Looking for a project',
  asks: 'Needs a hand',
  close: 'Close',
  people: 'People near the middle',
  react: 'React',
  reactions: { wave: 'Wave', cheer: 'Cheer', laugh: 'Laugh', point: 'Point', dance: 'Dance' },
  failed: 'This browser can’t draw the world, so here’s the forum by itself.',
  empty: 'Nobody’s here yet. Publish your profile and be the first.',
  error: 'That didn’t go through. Try again.',
} as const

export const FORUM = {
  open: 'Forum',
  waiting: 'You have answers to read',
  title: 'Forum',
  forYou: 'For You',
  latest: 'Latest Posts',
  filter: 'Show',
  all: 'Everything',
  kinds: { update: 'Updates', help: 'Questions', drawing: 'Drawings', talk: 'Open Talk' } satisfies Record<PostKind, string>,
  kind: { update: 'Update', help: 'Question', drawing: 'Drawing', talk: 'Open talk' } satisfies Record<PostKind, string>,
  none: 'Nothing here yet.',
  back: 'All Posts',
  replies: (count: number) => (count === 0 ? 'Reply' : count === 1 ? '1 reply' : `${count} replies`),
  noReplies: 'No replies yet.',
  solved: 'Solved',
  thanks: (name: string) => `${name} helped solve this.`,
  solve: 'Mark as Solved',
  solveWith: (name: string) => `${name} Solved It`,
  unsolve: 'Open It Again',
  who: 'Who helped?',
  alone: 'Solved It Myself',
  reply: 'Your reply',
  answer: 'Your answer',
  send: 'Send',
  sending: 'Sending…',
  remove: 'Delete',
  removeSure: 'Delete This?',
  report: 'Report',
  reported: 'Thanks. Someone at Proto will take a look.',
  why: 'What’s wrong with it?',
  find: (name: string) => `Walk to ${name}`,
  look: (name: string) => `Show ${name}`,
} as const

export const WRITE = {
  open: 'New Post',
  title: 'New Post',
  kind: 'What kind?',
  words: { update: 'What’s new with it?', help: 'What do you need a hand with?', drawing: 'Say something about it', talk: 'What’s on your mind?' } satisfies Record<PostKind, string>,
  project: 'Which project?',
  noProjects: 'Add a project to your profile first, then tell everyone how it’s going.',
  toProfile: 'Add a Project',
  topics: 'What’s it about? Up to 3',
  reaches: (count: number) => (count === 0 ? 'Nobody into that has joined yet. Everyone can still see it.' : `${people(count)} into that will see it first.`),
  post: 'Post',
  posting: 'Posting…',
  draw: 'Draw here',
  ink: 'Ink',
  inks: ['Eraser', 'Black', 'Blue', 'Sky', 'Iris', 'Sun', 'Amber', 'Rose', 'Green'],
  undo: 'Undo',
  wipe: 'Start Over',
  keys: 'Arrow keys move, Space draws',
} as const

/** Being there at the same time as other people. */
export const TOGETHER = {
  heard: 'Just said nearby',
  say: 'Say something to everyone here',
  placeholder: 'Press Enter to talk',
  send: 'Say It',
  report: 'Report',
  reportOf: (name: string) => `Report what ${name} said`,
  why: 'What’s wrong with it?',
  reported: 'Thanks. Someone at Proto will take a look.',
  unreported: 'That didn’t go through. It may have been too long ago.',
  unsaid: { soon: 'Give it a second, then try again.', unkind: 'That has a word we don’t allow here.', stopped: 'Proto has stopped you from posting, so you can’t speak here either.' },
  you: 'You',
} as const

/** What it suggests you do next. */
export const STEPS = {
  answers: (count: number) => (count === 1 ? 'Someone answered your question' : `${count} people answered your question`),
  answer: (name: string) => `${name} needs a hand`,
  ask: (topic: string | null) => (topic ? `Ask everyone into ${topic}` : 'Ask them all something'),
  go: (name: string) => `Say you’re going to ${name}`,
  team: (name: string) => `Team up with ${name}`,
  brings: (list: string) => `Brings ${list}`,
  shares: 'Into the same things as you',
  at: (hackathon: string) => `For ${hackathon}`,
  teamed: 'See your team',
  first: 'Say hello or show what you’re making',
} as const

export const ISLAND = {
  here: people,
  questions: 'Open Questions',
  people: 'People Here',
  teams: 'Teams',
  room: (count: number) => (count === 0 ? 'Full' : count === 1 ? '1 open spot' : `${count} open spots`),
  next: 'Next for You',
  more: (count: number) => `Show ${count} More`,
  signIn: 'Sign In to Join',
  finish: 'Finish Your Profile to Join',
} as const

export const TEAM_UP = {
  open: 'Ask to Team Up',
  which: 'Which hackathon?',
  note: 'Add a note (optional)',
  send: 'Send Request',
  sent: (name: string) => `Asked. You’ll hear back from ${name} in Mail.`,
  teamed: (name: string) => `You and ${name} had both asked, so you’re a team now.`,
  profile: 'See Full Profile',
} as const

export const PROJECT = {
  visit: 'Open Project',
  like: 'Like',
  liked: 'Liked',
  by: 'Made by',
  posts: 'Updates and Feedback',
  none: 'No updates yet.',
  gives: 'Give Feedback',
} as const
