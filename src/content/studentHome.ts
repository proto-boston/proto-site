// Copy for the student home, everything under /home: signing in, the dashboard, a hackathon's
// directory. The people, cards and teams are students' own (worker/routes/home.ts).

import type { Goal, Prompt, Sort } from '../../shared/match.ts'
import type { Hue } from './types.ts'

export const HOME_PATH = '/home'
export const PROFILE_PATH = '/home/profile'
export const INBOX_PATH = '/home/inbox'
export const SIGN_IN_PATH = '/home/sign-in'

/** The way in, from the top bar and the menu. */
export const HOME_LINK = { signedOut: 'Sign in', signedIn: 'Your home' } as const

/** The places down the side of every signed-in page. */
/** Where Your Team is on the dashboard. */
export const YOUR_TEAM = 'your-team'

export const SHELL = {
  label: 'Your home',
  home: 'Home',
  directory: 'Directory',
  team: 'Your Team',
  plan: 'Planning Night',
  menu: 'Menu',
  you: 'You',
  profile: 'Your Profile',
  signOut: 'Sign Out',
  site: 'Back to proto.boston',
} as const

/** On the public hackathons page, under its intro. */
export const FIND_TEAM_LINK = 'Find people to go with'

export const SIGNED_OUT = {
  title: 'Find Your Team',
  lede: 'See which hackathons are coming up, and find people who want the same weekend you do.',
  cta: 'Sign in with Google',
  who: 'Use your BU Google account.',
  privacy: 'Other students who sign in will see the card you make.',
  privacyLink: 'How we handle it',
  points: [
    { title: 'What’s Coming Up', text: 'Every hackathon on our list, the Thursday night we plan it, and who’s sponsoring.' },
    { title: 'Who’s Going', text: 'Say if you’re there to learn, to experiment or to win, and what you’re good at. We put the people who fit you first.' },
    { title: 'Your Team', text: 'Ask someone. If they say yes, you’re a team, and you can see how to reach each other.' },
  ],
  errors: {
    denied: 'That account can’t sign in here. Use your BU Google account, or write to hello@proto.boston if you’re part of Proto without one.',
    google: 'Google didn’t finish signing you in. Try again.',
    'not-configured': 'Sign-in isn’t set up on this copy of the site.',
  } as Record<string, string>,
} as const

export interface GoalCopy {
  /** On its own, as a choice. */
  label: string
  /** In a person's row: "Here to learn". */
  short: string
  text: string
  /** Learning is the small end of the palette and winning the big one (DESIGN.md). */
  hue: Hue
}

export const GOAL_COPY: Record<Goal, GoalCopy> = {
  learn: { label: 'To learn', short: 'Here to learn', text: 'Try something new, finish something small, sleep some.', hue: 'sky' },
  compete: { label: 'To experiment', short: 'Here to experiment', text: 'Take an odd idea and see how far it gets by Sunday.', hue: 'iris' },
  win: { label: 'All in to win', short: 'All in to win', text: 'Plan it beforehand, work through the night, go for the top prize.', hue: 'rose' },
}

const people = (count: number) => (count === 1 ? '1 person' : `${count} people`)

export const DASHBOARD = {
  title: (name: string) => `Hi, ${name}`,
  /** Under it, before there's a profile; after that it's the day. */
  start: 'Start with a few lines about you. It takes a minute, and it’s what people see when they look for a teammate.',
  fillProfile: 'Fill in your profile',
  none: 'No hackathons on the board right now. New ones go up as soon as they’re planned.',
  /** Picks which of yours the top of the page is about. */
  which: 'Your hackathons',
  units: { days: 'days', hours: 'hours', minutes: 'min', seconds: 'sec' },
  /** What a screen reader says for the countdown. */
  toGo: (days: number, hours: number) => `${days} ${days === 1 ? 'day' : 'days'} and ${hours} ${hours === 1 ? 'hour' : 'hours'} to go`,
  today: 'Today',
  /** After a no. */
  cardDown: 'Your card is out of the directory',
  others: 'See other hackathons',
  notYours: 'The next one you could go to',
  makeCard: 'Make your card',
  roster: 'Your Team',
  you: '(you)',
  openPlaces: (count: number) => (count === 1 ? '1 open spot' : `${count} open spots`),
  nobodyYet: 'Nobody else is looking yet',
  teamFull: 'Your team is full',
  openDirectory: 'Open the directory',
  nextUp: 'Next 3 Events',
  noNights: 'Nothing else on the calendar yet.',
  allNights: 'All events',
  more: 'More to Come',
  show: 'Show',
  kinds: { all: 'All', hackathon: 'Hackathons', night: 'Events' },
  hackathon: 'Hackathon',
  showAll: (count: number) => `Show all ${count}`,
  looking: (count: number) => (count === 0 ? 'Be the first to put up a card' : `${people(count)} looking for a team`),
  find: 'Find a teammate',
  applied: 'I’ve applied',
  noTeam: 'No team yet',
} as const

/** The way to a hackathon, as stops on a line. */
export const ROUTE = {
  label: (name: string) => `Your plan for ${name}`,
  done: 'done',
  card: 'Your Card',
  cardUp: 'Up in the directory',
  cardHidden: 'Hidden',
  cardNone: 'So people can find you',
  apply: 'Apply',
  /** MLH's listings come without one. */
  noDeadline: 'No deadline listed',
  applyOn: 'Apply now',
  sent: 'Sent',
  /** What the hackathon said to their application. Only they see it. */
  decision: 'Decision',
  notYet: 'After you apply',
  answers: { accepted: 'Accepted', rejected: 'Rejected' },
  answer: { sent: 'Heard back?', accepted: 'You’re in', rejected: 'Not this time' },
  team: 'Team',
  prep: 'Planning Night',
  noPrep: 'Usually the Thursday before',
  weekend: 'The Weekend',
  site: 'Their site',
} as const

/** Invites from others, on a page of their own behind the mail icon on the dashboard. */
export const INBOX = {
  title: 'Inbox',
  open: (count: number, last?: string) => (count === 0 ? 'Inbox, nothing new' : `Inbox, ${count} ${count === 1 ? 'invite' : 'invites'} waiting${last ? `, the latest from ${last}` : ''}`),
  waiting: (count: number) => (count === 1 ? 'Someone wants to team up with you.' : `${count} people want to team up with you.`),
  /** Beside the icon while an invite waits. */
  asks: (name: string) => `${name} wants to team up`,
  about: (hackathon: string, more: number) => (more > 0 ? `for ${hackathon}, and ${more} more` : `for ${hackathon}`),
  none: 'No invites right now. When someone asks you to team up, it lands here.',
  wants: (hackathon: string) => `Wants to team up for ${hackathon}`,
  accepted: (name: string) => `You and ${name} are a team.`,
  declined: (name: string) => `You passed on ${name}’s invite.`,
  accept: 'Team up',
  accepting: 'Teaming up…',
  decline: 'Not this time',
  see: 'See their card',
} as const

/** What a screen reader says for a field's count. */
export const COUNT = (length: number, max: number) => `${length} of ${max} characters used`

export const PROFILE = {
  title: 'Your Profile',
  preview: 'How Others See You',
  basics: 'Background',
  words: 'Introduce Yourself',
  strengths: 'Skills and Experience',
  name: 'Name',
  year: 'Year',
  yearPlaceholder: 'Pick your year',
  major: 'Major',
  pronouns: 'Pronouns (optional)',
  bio: 'Bio',
  icebreaker: 'Break the ice (optional)',
  icebreakerPlaceholder: 'Pick a line to finish',
  answer: 'Your answer',
  skills: 'What are your strongest skills? (optional)',
  skill: (number: number) => `Skill ${number}`,
  brings: 'Domain experience (up to 3)',
  contacts: 'How to Reach You',
  discord: 'Discord Username',
  linkedin: 'LinkedIn Link',
  github: 'GitHub Link',
  photo: 'Photo',
  photoUpload: 'Upload a photo',
  photoChange: 'Change photo',
  photoSending: 'Uploading…',
  photoRemove: 'Remove',
  photoShow: 'Show my photo on my card',
  save: 'Save profile',
  saving: 'Saving…',
  unsaved: 'Not saved yet',
  remove: 'Delete my account',
  removeText: 'This takes down your profile, your cards, your asks and your place on any team, right away. It can’t be undone.',
  removeYes: 'Delete it all',
  removeNo: 'Keep it',
} as const

/** The line someone finishes. */
export const PROMPT_COPY: Record<Prompt, string> = {
  night: 'At 3 AM at a hackathon, I’m…',
  proud: 'The thing I’m proudest of making is…',
  team: 'On a team, you can count on me to…',
  whiteboard: 'Hand me a whiteboard marker and I’ll…',
}

/** Your own card, as others see it, on your profile. */
export const CARD = {
  lede: (name: string) => `This is how people going to ${name} see you.`,
  which: 'Your card at',
  hidden: 'Your card is hidden. Edit your profile to show it in the directory.',
  notYet: (name: string) => `You’re not in the directory for ${name} yet.`,
  nowhere: 'You’re not in a directory yet.',
  pick: 'Pick a hackathon',
  edit: 'Edit profile',
} as const

export const HACKATHON = {
  site: 'Hackathon’s own site',
  notFound: { title: 'Not on Our List', text: 'This hackathon has ended, or it isn’t on our list yet.', back: 'Back to your home' },
} as const

/** What's worth knowing about one hackathon, at the top of its directory. */
export const FACTS = {
  dates: 'Dates',
  place: 'Where',
  apply: 'Apply by',
  prep: 'Plan It with Us',
  noPrep: 'Not on the calendar yet. It’s usually the Thursday before.',
  sponsors: 'Sponsors and Prizes',
  noSponsors: 'Not announced yet. We go through them at the planning night.',
} as const

/** The part of your profile that's about one hackathon. */
export const WEEKEND = {
  title: (name: string) => `Your Plans for ${name}`,
  goal: 'Your pace for the weekend',
  why: 'Why are you going? (optional)',
  wants: 'What are you looking for in teammates? (optional)',
  building: 'An idea (optional)',
  looking: 'How many people are you looking for?',
  lookingNone: 'None',
  visible: 'Show my card to students who sign in',
  leave: (name: string) => `I’m not going to ${name} after all`,
  leaveText: 'This takes down your card for this hackathon and any asks still open.',
  leaveYes: 'Take it down',
  leaveNo: 'Keep it',
} as const

export const DIRECTORY = {
  label: 'Who’s going',
  badge: { looking: 'Looking for', teammate: 'Teammate', sent: 'Pending', received: 'Asked you' },
  suggest: 'Auto-Suggest',
  suggestHint: 'Puts the people who fit your card first',
  count: (shown: number, all: number) => (shown === all ? people(all) : `${shown} of ${people(all)}`),
  search: 'Search people',
  searchPlaceholder: 'Name, skill or teammate',
  filters: 'Filters',
  picked: 'Filters that are on',
  takeOff: (filter: string) => `Take off ${filter}`,
  clear: 'Clear All Filters',
  goal: 'Weekend Pace',
  brings: 'Domain Experience',
  year: 'Year',
  major: 'Major',
  room: 'Spots Left',
  spots: (count: number) => (count === 1 ? '1 spot' : `${count} spots`),
  /** What a pick is called once it's on. */
  tag: { room: 'Spots left', brings: 'Experience', goal: 'Pace', year: 'Year', major: 'Major' },
  sort: 'Order By',
  sorts: { match: 'Best fit', year: 'Year', major: 'Major', name: 'Name' } satisfies Record<Sort, string>,
  noCard: 'Put up your card to ask people, and to see who fits you best.',
  makeCard: 'Make your card',
  hidden: 'Your card is hidden, so nobody new can find you.',
  empty: 'Nobody has a card up yet. Put up yours and the next person will find you.',
  emptyMine: 'You’re the first. We’ll have more people as the hackathon gets closer.',
  noneTitle: 'Nobody Fits All of That',
  /** The one filter to drop, by what it filters. */
  drop: { q: 'your search', goal: 'their pace', brings: 'their experience', year: 'their year', major: 'what they study', room: 'spots left' },
  dropLine: (what: string, count: number) => `Without the filter on ${what}, there ${count === 1 ? 'is 1 person' : `are ${count} people`}.`,
  dropAction: 'Take it off',
} as const

/** Why someone fits you, in words. The score behind the order is never shown. */
export const FIT = {
  goal: { learn: 'You’re both going to learn', compete: 'You’re both going to experiment', win: 'You’re both all in' } satisfies Record<Goal, string>,
  theyBring: (parts: string) => `They bring ${parts}, which you don’t have`,
  shared: (interests: string) => `You’re both into ${interests}`,
} as const

export const PERSON = {
  close: 'Close',
  fit: 'Why you’d fit',
  skills: 'Skills',
  brings: 'Experience',
  why: 'Why I’m here',
  idea: 'My idea',
  looking: 'Looking for',
  others: 'Other teammates',
  discord: 'Discord',
  note: 'Say why (optional)',
  ask: 'Ask to team up',
  asking: 'Asking…',
  sent: 'You asked. If they say yes, you’re a team.',
  withdraw: 'Take it back',
  received: (name: string) => `${name} asked to team up with you.`,
  teammate: 'You’re on a team together.',
  declined: 'They said not this time. They can still ask you.',
  full: 'They’re not looking for anyone else right now.',
  bothTeamed: 'You’re both on teams already.',
  yourFull: 'Your team is full. You can’t ask anyone else.',
  needCard: 'Put up your card first, so they can see who’s asking.',
} as const

export const TEAM = {
  title: 'Your team',
  /** Before a row of people, one for each place on the team. */
  mark: 'Team:',
  markText: (size: number, goal: number) => (goal > size ? `${size} of ${goal} people` : `${people(size)}, full`),
  leave: 'Leave the team',
  leaveText: 'The others get an email. Your card stays up, so people can still ask you.',
  leaveLast: 'There are only two of you, so this ends the team.',
  leaveYes: 'Leave',
  leaveNo: 'Stay',
} as const

export const NIGHT = { rsvp: 'RSVP', going: 'You’re going ✓' } as const

/** Picking a major, on your profile and in the directory's filter. */
export const MAJOR = {
  list: 'Majors at BU',
  placeholder: 'Search BU’s majors',
  pick: 'Pick your major from the list.',
  none: 'Nothing by that name at BU. Try another word, or pick one of these.',
  groups: { Undergraduate: 'Undergraduate', Graduate: 'Graduate' },
  search: 'Search majors',
  here: 'In this directory',
  rest: 'All BU majors',
  noneHere: 'Nothing by that name at BU.',
} as const

export const ACT_ERROR = 'Couldn’t reach the server. Check your connection and try again.'
