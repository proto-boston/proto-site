// Every word on the Protoverse's page.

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
  empty: 'Nobody’s here yet. Publish your profile and be the first.',
  error: 'That didn’t go through. Try again.',
} as const

/** On the billboard in the skyline. */
export const BILLBOARD = {
  newest: 'Newest Projects',
  by: (names: readonly string[]) => (names.length > 2 ? `${names[0]}, ${names[1]} and ${names.length - 2} more` : names.join(' and ')),
} as const

/** On the board over the plane. */
export const DEPARTURES = {
  units: { days: 'd', hours: 'h', minutes: 'm', seconds: 's' },
  going: (count: number) => `${count} going`,
  applied: (count: number) => `${count} applied`,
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

/** What's in the bar along the top that isn't about the world. */
export const FORUM = {
  open: 'Forum',
  waiting: 'You have answers to read',
  post: 'New Post',
  signIn: 'Sign In to Join',
  finish: 'Finish Your Profile to Join',
  drawing: 'Drawing',
} as const
