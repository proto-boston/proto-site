// Copy for the student home, everything under /home: signing in, the dashboard, a hackathon's
// directory. The people, cards and teams are students' own (worker/routes/home.ts).

import type { Goal, Sort } from '../../shared/match.ts'
import type { Hue } from './types.ts'

export const HOME_PATH = '/home'
export const PROFILE_PATH = '/home/profile'

/** The way in, from the top bar and the menu. */
export const HOME_LINK = { signedOut: 'Sign in', signedIn: 'Your home' } as const

/** On the public hackathons page, under its intro. */
export const FIND_TEAM_LINK = 'Find people to go with'

export const SIGNED_OUT = {
  title: 'Find your team',
  lede: 'See which hackathons are coming up, and find people who want the same weekend you do.',
  cta: 'Sign in with Google',
  who: 'Use your BU Google account.',
  privacy: 'Other students who sign in will see the card you make.',
  privacyLink: 'How we handle it',
  points: [
    { title: 'What’s coming up', text: 'Every hackathon on our list, the Thursday night we plan it, and who’s sponsoring.' },
    { title: 'Who’s going', text: 'Say if you’re there to learn, to place or to win, and what you want to build. We put the people who fit you first.' },
    { title: 'Your team', text: 'Ask someone. If they say yes, you’re a team, and you can see how to reach each other.' },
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
  compete: { label: 'To place', short: 'Here to place', text: 'Build something good and take a real shot at a track prize.', hue: 'iris' },
  win: { label: 'All in to win', short: 'All in to win', text: 'Plan it beforehand, work through the night, go for the top prize.', hue: 'rose' },
}

const people = (count: number) => (count === 1 ? '1 person' : `${count} people`)

export const DASHBOARD = {
  title: (name: string) => `Hi, ${name}`,
  /** The one line under it: whatever matters most right now. */
  lede: {
    profile: 'Start with a few lines about you. It takes a minute, and it’s what people see when they look for a teammate.',
    requests: (count: number) => (count === 1 ? 'Someone wants to team up with you.' : `${count} people want to team up with you.`),
    next: (name: string, when: string) => `${name} starts ${when}.`,
    pick: 'Pick a hackathon below, say what you want out of it, and see who else is going.',
    none: 'Nothing on the board right now. New hackathons go up as soon as they’re planned.',
  },
  fillProfile: 'Fill in your profile',
  profile: 'Your profile',
  signOut: 'Sign out',
  asks: 'Waiting on you',
  yours: 'Your hackathons',
  nights: 'Nights to come to',
  nightsLede: 'The Thursday before a hackathon is where teams meet and plan it.',
  noNights: 'No nights on the calendar yet.',
  allNights: 'All events',
  ahead: 'Coming up',
  showAll: (count: number) => `Show all ${count}`,
  looking: (count: number) => (count === 0 ? 'Be the first to put up a card' : `${people(count)} looking for a team`),
  find: 'Find a team',
  /** On a night that's the one to plan a hackathon at. */
  prepFor: (names: string[]) => `Plan ${names.join(' and ')} here`,
  teamOf: (count: number, goal: number) => `Team of ${count}${goal > count ? `, room for ${goal - count}` : ''}`,
  applied: 'I’ve applied',
  withTeam: (names: string) => `With ${names}`,
  noTeam: 'No team yet',
} as const

export const ASK = {
  wants: (hackathon: string) => `For ${hackathon}`,
  accept: 'Team up',
  accepting: 'Teaming up…',
  decline: 'Not this time',
  see: 'See their card',
} as const

export const PROFILE = {
  title: 'Your profile',
  lede: 'Your name, your year and what you bring go on your card at every hackathon you go to.',
  name: 'Name',
  year: 'Year',
  yearPlaceholder: 'Pick your year',
  major: 'What you study',
  majorHint: 'As you’d say it: Economics, Computer Engineering, undecided.',
  brings: 'What you bring',
  bringsHint: 'Pick up to 3. New to it all? Pick what you want to do on the team.',
  bio: 'About you',
  bioHint: 'Something you’ve made or want to make, and how you like to work.',
  bioPlaceholder: 'I make small games, and I’d like to try hardware.',
  contacts: 'How to reach you',
  contactsText: 'Optional. Students who sign in can see these on your card. Your email only shows to people on your team.',
  discord: 'Discord username',
  linkedin: 'LinkedIn',
  github: 'GitHub',
  photo: 'Show my Google photo',
  photoHint: 'Otherwise your card has your initials.',
  save: 'Save profile',
  saving: 'Saving…',
  remove: 'Delete my account',
  removeText: 'This takes down your profile, your cards, your asks and your place on any team, right away. It can’t be undone.',
  removeYes: 'Delete it all',
  removeNo: 'Keep it',
} as const

export const HACKATHON = {
  crumb: 'Your home',
  site: 'Hackathon’s own site',
  notFound: { title: 'Not on our list', text: 'This hackathon has ended, or it isn’t on our list yet.', back: 'Back to your home' },
} as const

/** What's worth knowing about one hackathon, at the top of its directory. */
export const FACTS = {
  dates: 'Dates',
  place: 'Where',
  apply: 'Apply by',
  prep: 'Plan it with us',
  /** At the top of the page, down to both. */
  prepOn: (day: string) => `Planning night ${day}, and sponsors`,
  noPrep: 'Not on the calendar yet. It’s usually the Thursday before.',
  sponsors: 'Sponsors and prizes',
  noSponsors: 'Not announced yet. We go through them at the planning night.',
} as const

export const CARD_FORM = {
  title: (name: string) => `Your card for ${name}`,
  lede: 'This is what people see when they’re looking for a teammate. Change it whenever you like.',
  crumb: 'Teammates',
  goal: 'Why are you going?',
  topics: 'What do you want to build?',
  topicsHint: 'Pick up to 5.',
  building: 'An idea, if you have one',
  buildingHint: 'One or two lines. Leave it empty if you’re open.',
  buildingPlaceholder: 'A lamp that knows when you should be asleep.',
  looking: 'How many people are you looking for?',
  lookingNone: 'None',
  needs: 'Who would help most?',
  needsHint: 'Leave it empty if you don’t mind.',
  visible: 'Show my card to students who sign in',
  visibleHint: 'Turn it off to stop new asks. Your team still sees you.',
  save: 'Save card',
  saving: 'Saving…',
  leave: 'I’m not going after all',
  leaveText: 'This takes down your card for this hackathon and any asks still open.',
  leaveYes: 'Take it down',
  leaveNo: 'Keep it',
} as const

export const DIRECTORY = {
  label: 'Who’s going',
  states: { sent: 'You asked', received: 'Asked you' },
  count: (shown: number, all: number) => (shown === all ? people(all) : `${shown} of ${people(all)}`),
  search: 'Search',
  searchPlaceholder: 'A name, a major, a thing',
  filters: 'Filters',
  filtersOn: (count: number) => `Filters, ${count} on`,
  hide: 'Hide filters',
  clear: 'Clear all',
  goal: 'Going',
  topic: 'Wants to build',
  brings: 'Brings',
  year: 'Year',
  major: 'Studies',
  room: 'Still looking for people',
  sort: 'Order by',
  sorts: { match: 'Best fit', year: 'Year', major: 'What they study', name: 'Name' } satisfies Record<Sort, string>,
  noCard: 'Put up your card to ask people, and to see who fits you best.',
  makeCard: 'Make your card',
  yourCard: 'Your card',
  hidden: 'Your card is hidden, so nobody new can find you.',
  empty: 'Nobody has a card up yet. Put up yours and the next person will find you.',
  emptyMine: 'You’re the first. We’ll have more people as the hackathon gets closer.',
  noneTitle: 'Nobody fits all of that',
  /** The one filter to drop, by what it filters. */
  drop: { q: 'your search', goal: 'why they’re going', topic: 'what they want to build', brings: 'what they bring', year: 'their year', major: 'what they study', room: 'still looking' },
  dropLine: (what: string, count: number) => `Without the filter on ${what}, there ${count === 1 ? 'is 1 person' : `are ${count} people`}.`,
  dropAction: 'Take it off',
  room_: (count: number) => (count === 0 ? 'Not looking' : `Looking for ${count}`),
  teamRoom: (size: number, room: number) => (room === 0 ? 'On a full team' : `On a team of ${size}, looking for ${room}`),
} as const

/** Why someone fits you, in words. The score behind the order is never shown. */
export const FIT = {
  goal: { learn: 'You’re both going to learn', compete: 'You’re both going to place', win: 'You’re both all in' } satisfies Record<Goal, string>,
  topics: (topics: string) => `You both want to build ${topics}`,
  theyBring: (parts: string) => `They bring ${parts}, which you’re after`,
  youBring: (parts: string) => `They’re after ${parts}, which you bring`,
} as const

export const PERSON = {
  close: 'Close',
  fit: 'Why you’d fit',
  goal: 'Going',
  wants: 'Wants to build',
  idea: 'Their idea',
  brings: 'Brings',
  needs: 'Looking for',
  room: (room: number, team: number) => (room === 0 ? 'Nobody else right now' : team > 1 ? `${room} more, for a team of ${team}` : people(room)),
  contact: 'Reach them',
  discord: 'Discord',
  note: 'Say why',
  noteHint: 'Optional. They’ll see it with your card.',
  notePlaceholder: 'I liked your lamp idea. I can do the backend.',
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
  room: (count: number) => (count === 0 ? 'Your team is full.' : count === 1 ? 'Room for 1 more.' : `Room for ${count} more.`),
  leave: 'Leave the team',
  leaveText: 'The others get an email. Your card stays up, so people can still ask you.',
  leaveLast: 'There are only two of you, so this ends the team.',
  leaveYes: 'Leave',
  leaveNo: 'Stay',
} as const

export const NIGHT = { rsvp: 'RSVP', saving: 'Saving…', going: 'You’re going ✓' } as const

export const ACT_ERROR = 'Couldn’t reach the server. Check your connection and try again.'
