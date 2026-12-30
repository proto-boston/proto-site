// Copy for the student home, everything under /home: signing in, the dashboard, a hackathon's
// directory. The people, cards and teams are students' own (worker/routes/home.ts).

import type { Pace, ReportReason, SetupStep, Sort } from '../../shared/match.ts'
import { guideHref, SLUGS } from './guides/links.ts'

export const HOME_PATH = '/home'
export const PROFILE_PATH = '/home/profile'
export const DIRECTORY_PATH = '/home/directory'
export const SETUP_PATH = '/home/setup'
export const PACE_PATH = '/home/setup/pace'
export const SOCIAL_PATH = '/home/setup/social'
export const EVENTS_PATH = '/home/events'
/** Events with only the hackathons, which is where you select yours. */
export const SELECT_PATH = `${EVENTS_PATH}?show=hackathon`
export const HOW_PATH = '/home/how-it-works'
export const INBOX_PATH = '/home/inbox'
export const SIGN_IN_PATH = '/home/sign-in'

/** The way in, from the top bar and the menu. */
export const HOME_LINK = { signedOut: 'Sign in', signedIn: 'Your home' } as const

/** The places down the side of every signed-in page. */
export const SHELL = {
  label: 'Your home',
  home: 'Home',
  events: 'Events',
  protoverse: 'Protoverse',
  platform: 'Platform',
  how: 'How It Works',
  directory: 'Directory',
  profile: 'My Profile',
  menu: 'Menu',
  signOut: 'Sign out',
  site: 'Back to proto.boston',
} as const

/** On the public hackathons page, under its intro. */
export const FIND_TEAM_LINK = 'Find people to go with'

export const SIGNED_OUT = {
  title: 'Find Your Team',
  lede: 'See which hackathons are coming up, and find people who want the same weekend you do.',
  cta: 'Sign in with Google',
  who: 'Use your BU Google account.',
  privacy: 'Other students who sign in will see the profile you publish. Your first name and projects also show in the public Protoverse, unless you turn that off.',
  privacyLink: 'How we handle it',
  points: [
    { title: 'What’s Coming Up', text: 'Every hackathon on our list, the Thursday night we plan it, and who’s sponsoring.' },
    { title: 'Who’s Going', text: 'Say how hard you go at a hackathon and what you’re good at. We put the people who fit you first.' },
    { title: 'Your Team', text: 'Ask someone. If they say yes, you’re a team, and you can see how to reach each other.' },
  ],
  errors: {
    denied: 'That account can’t sign in here. Use your BU Google account, or write to hello@proto.boston if you’re part of Proto without one.',
    google: 'Google didn’t finish signing you in. Try again.',
    'not-configured': 'Sign-in isn’t set up on this copy of the site.',
  } as Record<string, string>,
} as const

export interface PaceCopy {
  label: string
  text: string
}

/** How hard someone goes at a hackathon, each with a face of its own (src/student/faces.tsx). */
export const PACE_COPY: Record<Pace, PaceCopy> = {
  any: { label: 'Up for Anything', text: 'Whatever the team wants.' },
  mild: { label: 'Mild', text: 'Learn something, make friends, sleep.' },
  medium: { label: 'Medium', text: 'A demo that works, without losing the weekend.' },
  'all-in': { label: 'All In', text: 'Plan ahead, work through the night, go for the top prize.' },
}

const people = (count: number) => (count === 1 ? '1 person' : `${count} people`)

export const DASHBOARD = {
  title: (name: string) => `Welcome, ${name}`,
  none: 'No hackathons on the board right now. New ones go up as soon as they’re planned.',
  /** Picks which of yours the top of the page is about. */
  which: 'Hackathons you’ve applied to',
  /** Beside a hackathon's name, over the figure. */
  isIn: 'is in',
  isOn: 'is',
  units: { days: 'days', hours: 'hours', minutes: 'min', seconds: 'sec' },
  toGo: (days: number, hours: number) => `${days} ${days === 1 ? 'day' : 'days'} and ${hours} ${hours === 1 ? 'hour' : 'hours'} to go`,
  today: 'Today',
  now: 'On now',
  website: 'Website',
  /** Beside the date: the way into the Protoverse. */
  verse: 'See What Everyone’s Building',
  /** In place of the agenda, before you've said you're going. */
  notGoing: 'You haven’t picked a hackathon yet. This is the next one.',
  going: 'I’m Going',
  others: 'See Other Hackathons',
  /** After a no. */
  cardDown: 'You’re out of the directory',
  roster: 'Team Roster',
  you: '(you)',
  openPlaces: (count: number) => (count === 1 ? '1 open spot' : `${count} open spots`),
  teamFull: 'Your team is full',
  openDirectory: 'Open Directory',
  looking: (count: number) => (count === 0 ? 'Nobody else is looking yet' : `${people(count)} looking for a team`),
  find: 'Find Teammate',
  noTeam: 'No team yet',
  applied: 'I’ve applied',
  major: 'Next 3 Major Events',
  noMajor: 'Nothing else on the calendar yet.',
  later: 'Later Events',
  noLater: 'Nothing of that kind coming up.',
  allEvents: 'All Events',
} as const

/** Everything coming up, on the Events page and under the dashboard's next three. */
export const CALENDAR = {
  title: 'Events',
  lede: 'Every hackathon on our list, and every night of ours.',
  show: 'Show',
  kinds: { all: 'All', hackathon: 'Hackathons', night: 'Events' },
  hackathon: 'Hackathon',
  going: 'You’re going',
  who: 'Who’s going',
  none: 'Nothing on the calendar right now. New dates go up as soon as they’re planned.',
  month: 'Month',
  everyMonth: 'All Months',
  /** Going to a hackathon, from its row. */
  select: 'Select',
  selecting: 'Selecting…',
  selected: 'Selected ✓',
  remove: 'Remove',
  onTeam: 'On a team. Leave it in the Directory to remove this.',
} as const

/** How the platform works, in the order you'd do it. */
export const HOW = {
  title: 'How It Works',
  lede: 'From signing up to the weekend itself.',
  steps: [
    { title: 'Publish Your Profile', text: 'Your profile is the card other students see. It needs a headshot, an introduction, one skill and one interest. Until you publish it, only you can see it.', link: { label: 'My Profile', href: PROFILE_PATH } },
    { title: 'Select Your Hackathons', text: 'Select them on Events, and your card goes up in the directory of each. You can remove one there any time.', link: { label: 'Hackathons on Events', href: SELECT_PATH } },
    { title: 'Find Your Team', text: 'Auto-Suggest puts the people who fit you first, by your pace and what you each bring. Send an invite. When they say yes, you’re a team, and you can see each other’s email.', link: { label: 'How to build a team', href: guideHref(SLUGS.team) } },
    { title: 'Apply', text: 'Each hackathon takes applications on its own site. Once yours is sent, tick I’ve applied beside it on Events. It goes on Home, where you tick the answer when you hear back.', link: { label: 'Hackathons on Events', href: SELECT_PATH } },
    { title: 'Come to the Build Night', text: 'Before a hackathon we meet to go through the sponsors and prizes, and to plan what you’ll build.', link: { label: 'Events', href: EVENTS_PATH } },
    { title: 'Go Build It', text: 'If it’s your first one, read what the weekend is like before you pack.', link: { label: 'Your first hackathon', href: guideHref(SLUGS.first) } },
  ],
  paces: 'The Four Paces',
  pacesText: 'Your pace is how hard you go at a hackathon. It’s the first thing we match on.',
  stuck: 'Stuck?',
  stuckText: 'Ask in our Discord. Someone there has done this before.',
  discord: 'Open Discord',
} as const

/** The way to a hackathon, as stops on a line. */
export const ROUTE = {
  title: 'Agenda',
  label: (name: string) => `Your agenda for ${name}`,
  done: 'done',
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
  prep: 'Build Night',
  noPrep: 'Usually the Thursday before',
  weekend: 'The Big Day',
} as const

/** Invites from others, on a page of their own behind the mail icon on the dashboard. */
export const INBOX = {
  title: 'Inbox',
  lede: 'Invites from other students, and news from Proto.',
  /** What a screen reader says for the icon. */
  open: (invites: number, unread: number, last?: string, replies = 0) =>
    [
      'Inbox',
      invites > 0 && `${invites} ${invites === 1 ? 'invite' : 'invites'} waiting${last ? `, the latest from ${last}` : ''}`,
      unread > 0 && `${unread} unread ${unread === 1 ? 'announcement' : 'announcements'}`,
      replies > 0 && `${replies} new from the Protoverse`,
      !invites && !unread && !replies && 'nothing new',
    ]
      .filter(Boolean)
      .join(', '),
  invites: 'Invites',
  /** Beside the icon while an invite waits. */
  asks: (name: string) => `${name} wants to team up`,
  about: (hackathon: string, more: number) => (more > 0 ? `for ${hackathon}, and ${more} more` : `for ${hackathon}`),
  none: 'No invites right now. When someone asks you to team up, it lands here.',
  wants: 'Wants to team up for',
  noNote: 'They didn’t leave a message.',
  accepted: (name: string) => `You and ${name} are a team.`,
  declined: (name: string) => `You passed on ${name}’s invite.`,
  accept: 'Accept',
  accepting: 'Accepting…',
  decline: 'Decline',
  see: 'See Their Card',
  /** They asked you to one you haven't said you're going to. */
  joins: 'You’re not going yet. Accepting says you are.',
} as const

/** In the inbox: someone answered what you posted in the Protoverse, or thanked you for helping. */
export const VERSE_NEWS = {
  title: 'Protoverse',
  answered: (name: string) => `${name} answered your question`,
  replied: (name: string) => `${name} replied to your post`,
  thanked: (name: string) => `${name} thanked you`,
  feedback: (name: string) => `${name} has feedback on your project`,
  /** Over a thank you's words, which are your own reply's question. */
  helped: 'For helping with',
  open: 'See the Post',
} as const

/** What the board announces: over Home until it's read, and in the inbox. */
export const NEWS = {
  title: 'Announcements',
  none: 'Nothing announced yet.',
  /** The banner, for a screen reader. */
  label: 'Announcement',
  more: 'Read More',
  close: 'Close',
  fresh: 'New',
  about: (hackathon: string) => `For ${hackathon}`,
  /** At the foot of one, when it has a link: a page here, or someone else's site. */
  page: 'Go to the Page',
  visit: (site: string) => `Visit ${site}`,
} as const

/** What a screen reader says for a field's count. */
export const COUNT = (length: number, max: number) => `${length} of ${max} characters used`

export const PROFILE = {
  title: 'My Profile',
  editing: 'Edit Profile',
  preview: 'How Others See You',
  about: 'About You',
  strengths: 'Skills and Interests',
  projects: 'Projects',
  accolades: 'Accolades',
  contacts: 'How to Reach You',
  name: 'Preferred name',
  photo: 'Your headshot',
  photoHidden: 'Proto hid your last one. Upload another.',
  year: 'Year',
  yearPlaceholder: 'Pick your year',
  major: 'Major',
  pronouns: 'Pronouns (optional)',
  bio: 'Introduce yourself',
  skills: 'Your top 3 skills, strongest first',
  skill: (number: number) => `Skill ${number}`,
  brings: 'Interests (up to 5)',
  hopes: 'What are you hoping to get out of Proto? (optional)',
  discord: 'Discord username',
  instagram: 'Instagram username',
  x: 'X username',
  linkedin: 'LinkedIn link',
  github: 'GitHub link',
  publish: 'Publish Profile',
  publishing: 'Publishing…',
  previewButton: 'Preview Profile',
  draft: 'Save as Draft',
  drafted: 'Saved as a draft. Only you can see it.',
  save: 'Save Changes',
  saving: 'Saving…',
  unsaved: 'Not saved yet',
  back: 'Back to my profile',
  remove: 'Delete my account',
  removeText: 'This takes down your profile, your pictures, your invites and your place on any team, right away. It can’t be undone.',
  removeYes: 'Delete it all',
  removeNo: 'Keep it',
} as const

/** Your own card, as others see it, on your profile. */
export const CARD = {
  lede: 'This is how other students see you.',
  draft: 'This is a draft, so only you can see it.',
  edit: 'Edit Profile',
  finish: 'Finish My Profile',
  pace: 'Pace and Teammates',
} as const

export const HACKATHON = {
  site: 'Website',
  notFound: { title: 'Not on Our List', text: 'This hackathon has ended, or it isn’t on our list yet.', back: 'Back to your home' },
} as const

/** What's worth knowing about one hackathon, at the top of its directory. */
export const FACTS = {
  dates: 'Dates',
  place: 'Where',
  apply: 'Apply by',
} as const

/** How you go at a hackathon and who you want with you: the second step, and a page to change it on later. */
export const PACE_PAGE = {
  title: 'How Do You Go at a Hackathon?',
  lede: 'You can change this any time from My Profile.',
  /** Once you're set up. */
  later: 'Pace and Teammates',
  laterLede: 'How you go at a hackathon, and who you want with you.',
  pace: 'Your Weekend Pace',
  pick: 'Pick one',
  pickPace: 'Pick a pace, so we can match you.',
  looking: 'How many teammates do you want?',
  lookingNone: 'None',
  wants: 'Who are you looking for? (optional)',
  next: 'Continue',
  save: 'Save Changes',
  saving: 'Saving…',
} as const

export const DIRECTORY = {
  title: 'Directory',
  lede: 'See who’s going, and find your team.',
  switch: 'Select Another Hackathon',
  going: 'I’m Going',
  goingSaving: 'Saving…',
  label: 'Who’s going',
  badge: { looking: 'Looking for', teammate: 'Teammate', sent: 'Invited', received: 'Invited you' },
  suggest: 'Auto-Suggest',
  suggestHint: 'Puts the people who fit you first',
  count: (shown: number, all: number) => (shown === all ? people(all) : `${shown} of ${people(all)}`),
  search: 'Search people',
  searchPlaceholder: 'Name, skill or teammate',
  filters: 'Filters',
  showFilters: 'Show Filters',
  hideFilters: 'Hide Filters',
  picked: 'Filters that are on',
  takeOff: (filter: string) => `Take off ${filter}`,
  clear: 'Clear All Filters',
  pace: 'Weekend Pace',
  brings: 'Interests',
  year: 'Year',
  major: 'Major',
  room: 'Spots Left',
  spots: (count: number) => (count === 1 ? '1 spot' : `${count} spots`),
  /** What a pick is called once it's on. */
  tag: { room: 'Spots left', brings: 'Interest', pace: 'Pace', year: 'Year', major: 'Major' },
  sort: 'Order By',
  sorts: { year: 'Year', major: 'Major', name: 'Name' } satisfies Record<Exclude<Sort, 'match'>, string>,
  notGoing: 'Say you’re going to invite people, and to see who fits you best.',
  empty: 'Nobody has said they’re going yet. Be the first, and the next person will find you.',
  emptyMine: 'You’re the first. We’ll have more people as the hackathon gets closer.',
  noneTitle: 'Nobody Fits All of That',
  /** The one filter to drop, by what it filters. */
  drop: { q: 'your search', pace: 'their pace', brings: 'their interests', year: 'their year', major: 'what they study', room: 'spots left' },
  dropLine: (what: string, count: number) => `Without the filter on ${what}, there ${count === 1 ? 'is 1 person' : `are ${count} people`}.`,
  dropAction: 'Take it off',
} as const

/** Why someone fits you, in words. The score behind the order is never shown. */
export const FIT = {
  pace: (pace: string) => `You’re both ${pace}`,
  any: 'One of you is up for anything',
  theyBring: (parts: string) => `They’re into ${parts}, which you aren’t`,
  shared: (interests: string) => `You’re both into ${interests}`,
} as const

/** People you've been on a team with: a filter on the directory, and a button on each of their cards. */
export const BEFORE = {
  filter: 'Past Teammates',
  all: (count: number) => (count === 2 ? 'Invite Both' : `Invite All ${count}`),
  invite: 'Invite',
  ask: 'Ask to Join',
  busy: 'One moment…',
  notGoing: 'Not going yet',
  teamed: 'On a team',
  full: 'Not looking',
  standing: { teammate: 'On your team', sent: 'Invited', received: 'Invited you', declined: 'Not this time' },
} as const

export const PERSON = {
  close: 'Close',
  /** Beside their answers, under the name. */
  pace: 'Pace',
  team: 'Team',
  after: (count: number) => (count > 0 ? `Looking for ${count}` : 'Not looking'),
  about: 'About',
  fit: 'Why You’d Fit',
  skills: 'Skills',
  brings: 'Interests',
  hopes: 'Hoping to Get Out of Proto',
  looking: 'Looking For',
  projects: 'Projects',
  accolades: 'Accolades',
  teammates: 'Teammates',
  /** Discord has no page to open, so its icon copies the name to look for there. */
  copy: (name: string) => `Copy Discord username, ${name}`,
  copied: (name: string) => `Copied ${name}`,
  copyFailed: (name: string) => `On Discord: ${name}`,
  note: 'Say why (optional)',
  invite: 'Send Invite',
  inviting: 'Sending…',
  cancel: 'Cancel',
  sent: 'You invited them. If they say yes, you’re a team.',
  withdraw: 'Take it back',
  received: (name: string) => `${name} invited you to team up.`,
  teammate: 'You’re on a team together.',
  declined: 'They said not this time. They can still invite you.',
  full: 'They’re not looking for anyone else right now.',
  bothTeamed: 'You’re both on teams already.',
  yourFull: 'Your team is full. You can’t invite anyone else.',
  notGoing: 'Say you’re going to this hackathon first, so they can see who’s asking.',
  draft: 'Publish your profile first, so they can see who’s asking.',
} as const

/** Telling Proto about someone's card. */
export const REPORT = {
  open: 'Report',
  reason: (name: string) => `What’s wrong with ${name}’s card?`,
  note: 'What happened (optional)',
  send: 'Send Report',
  sending: 'Sending…',
  cancel: 'Cancel',
  sent: 'Thanks. Someone at Proto will take a look. We won’t tell them it was you.',
} as const

export const REPORT_COPY: Record<ReportReason, string> = {
  fake: 'Not who they say they are',
  offensive: 'Offensive words or pictures',
  harassment: 'Harassment',
  spam: 'Spam or selling something',
  other: 'Something else',
}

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

/** Setting up an account: three steps, each a page (.plans/student-platform-spec.md). */
export const SETUP = {
  title: 'Account Setup',
  steps: { profile: 'Profile', pace: 'Pace', social: 'Social' } satisfies Record<SetupStep, string>,
  done: 'done',
  at: (step: number) => `Step ${step} of 3`,
  look: 'Look around first',
  profile: { title: 'Set Up Your Profile', lede: 'It’s what people see when they look for a teammate.' },
  social: {
    title: 'Join the Proto Discord',
    lede: 'It’s where we post what’s coming up, and where you can talk to everyone else in Proto.',
    join: 'Join Our Discord',
    already: 'I’m Already In',
    skip: 'Skip for Now',
  },
  /** Over every page until it's all done. */
  left: {
    draft: 'Your profile is a draft. Publish it to show up in the Directory and invite people.',
    down: 'Proto took your profile down, so nobody else can see it. Write to hello@proto.boston to sort it out.',
    hidden: 'Proto hid a picture on your card. Put up another one, or write to hello@proto.boston if we got it wrong.',
    change: 'Change It',
    pace: 'Next, set your pace, so we can match you with a team.',
    social: 'One thing left: join our Discord.',
    go: 'Finish Setting Up',
  },
} as const

/** A place to put a picture: press it, or drop one on it. */
export const DROP = {
  headshot: 'Upload your headshot',
  project: 'Add a picture',
  kinds: 'PNG or JPEG, up to 20 MB',
  change: 'Change',
  sending: 'Uploading…',
  remove: 'Remove',
} as const

/** Your Devpost, on the form. */
export const DEVPOST = {
  label: 'Devpost link (optional)',
  placeholder: 'devpost.com/yourname',
  connect: 'Connect',
  connecting: 'Connecting…',
  again: 'Check for New Wins',
  reading: 'Checking…',
  disconnect: 'Disconnect',
  shut: 'Devpost won’t let us read your projects right now. Your link is on your card, and you can add projects and wins yourself.',
  more: 'Also on your Devpost',
  feature: 'Feature',
} as const

/** Up to five things you've made, on your card. */
export const PROJECTS = {
  add: 'Add a Project',
  edit: 'Edit',
  hidden: 'Proto hid this one. Add another picture to show it again.',
  count: (used: number, most: number) => `${used} of ${most}`,
  adding: 'Add a Project',
  editing: 'Edit Project',
  link: 'Link',
  linkPlaceholder: 'A repo, a Devpost, a live site',
  name: 'Project name',
  naming: 'Looking it up…',
  picture: 'Picture (optional)',
  save: 'Save Project',
  saving: 'Saving…',
  remove: 'Remove',
} as const

/** Asked on Home once a hackathon you went to is over. */
export const RESULT = {
  label: 'How it went',
  ask: (hackathon: string) => `Did you win anything at ${hackathon}?`,
  won: 'Yes, We Won',
  no: 'Not This Time',
  title: (hackathon: string) => `Your Win at ${hackathon}`,
  prizes: 'What you won, one per line',
  project: 'Project (optional)',
  team: (names: readonly string[]) => `This also goes on ${new Intl.ListFormat('en').format(names.map((name) => `${name}’s`))} ${names.length === 1 ? 'profile' : 'profiles'}.`,
  save: 'Add to Accolades',
  saving: 'Saving…',
} as const

/** The prizes you've won, on your card. */
export const ACCOLADES = {
  add: 'Add a Win',
  remove: 'Remove',
  all: (count: number) => `Show All ${count}`,
  adding: 'Add a Win',
  hackathon: 'Hackathon',
  found: 'Hackathons on Devpost',
  prize: 'What you won',
  project: 'Project (optional)',
  save: 'Save Win',
  saving: 'Saving…',
} as const
