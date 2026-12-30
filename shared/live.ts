// What the live room (worker/live) and the page (src/protoverse/live.ts) say to each other. Checked by
// hand and not with zod, since the page loads this file and the room checks thousands of these a minute.

/** Where the page connects. */
export const LIVE_PATH = '/api/protoverse/live'
/** Students' connections at once, and those of people who only watch, counted apart so neither can keep the other out. */
export const LIVE_MAX = 300
export const WATCH_MAX = 250
/** Watching from one address. High, since a whole campus can share one. */
export const ADDRESS_MAX = 60
/** One student's open tabs. Another closes the oldest. */
export const TABS_MAX = 4
/** Bytes in one message to the room. */
export const MESSAGE_MAX = 512
export const MOVES_A_SECOND = 10
/** Milliseconds between two things one person says. */
export const SAY_EVERY = 2000
/** How often, at most, the page is told how many are watching, in milliseconds. */
export const WATCHING_EVERY = 4000
/** How far from the middle anyone can be, in blocks: half of the ground's SIDE (src/protoverse/space.ts), which a test holds it to. */
export const EDGE = 120

/** Why the room closed a connection. The page waits before it tries again after `full` and `limits`, and doesn't after `elsewhere`. */
export const CLOSED = { full: 4001, again: 4002, limits: 4003, elsewhere: 4004 } as const

/** Everything a person can be seen doing: the crowd's own list (Doing in src/protoverse/crowd.ts). live.ts there doesn't compile if one is missing here. */
export const DOINGS = [
  'idle', 'walk', 'run', 'wave', 'cheer', 'laugh', 'point', 'sit', 'hold',
  'type', 'sketch', 'tinker', 'play', 'read', 'phone', 'sip', 'talk', 'listen', 'think', 'present', 'dance',
  'stretch', 'yawn', 'highfive', 'clap', 'shrug', 'startle', 'facepalm', 'beckon',
] as const
export type LiveDoing = (typeof DOINGS)[number]
/** What one person can do at the others. A jump is one, since it's over before a move could show it. */
export const REACTS = ['wave', 'cheer', 'laugh', 'point', 'dance', 'jump'] as const
export type LiveReact = (typeof REACTS)[number]

export interface Spot {
  x: number
  z: number
  heading: number
  doing: LiveDoing
}
/**
 * Where someone is. Everyone's field is laid out for what they're looking at, so a spot on one means
 * nothing on another. `by` names what they're beside, a project or a group of people (anchorOf), and
 * `x` and `z` are from its middle. Whoever has that on their own field puts them beside it too. With
 * 0 they're beside nothing, and `x` and `z` are from the middle of the field.
 */
export interface Place extends Spot {
  by: number
}

/** A name short enough to send ten times a second, for a group as the page knows it. Never 0. */
export function anchorOf(name: string): number {
  let bits = 0x811c9dc5
  for (let i = 0; i < name.length; i++) bits = Math.imul(bits ^ name.charCodeAt(i), 0x01000193)
  return bits >>> 0 || 1
}

/** The same link typed two ways is one project. */
export function projectKey({ id, link }: { id: number; link: string }): string {
  try {
    const url = new URL(link)
    return `${url.hostname.replace(/^www\./, '')}${url.pathname.replace(/\/+$/, '')}`.toLowerCase()
  } catch {
    return `project-${id}`
  }
}

export type ToRoom =
  | ({ t: 'move' } & Place)
  | { t: 'react'; doing: LiveReact }
  | { t: 'say'; text: string }
  | { t: 'look'; project: number | null }

/** Someone who's here: their id, x, z, heading, what they're doing, and the project they have open. */
export type Here = [id: number, x: number, z: number, heading: number, doing: LiveDoing, look: number | null, by: number]
/** One person's move: the same, and how many milliseconds before the message's `at` it came in. */
export type Moved = [id: number, x: number, z: number, heading: number, doing: LiveDoing, ago: number, by: number]

export type FromRoom =
  /** `you` is null for someone who's only watching. `watching` is how many people without an account are: a number, and nothing about any of them. */
  | { t: 'welcome'; you: number | null; at: number; here: Here[]; watching: number }
  | { t: 'watching'; watching: number }
  | { t: 'joined'; at: number; person: Here }
  | { t: 'left'; person: number }
  | { t: 'moves'; at: number; moves: Moved[] }
  | { t: 'react'; person: number; doing: LiveReact }
  /** `id` is what a student's report names. A visitor can't report, and is sent the time in its place, or gaps between them would say a student they can't see had spoken. */
  | { t: 'say'; id: number; person: number; text: string }
  | { t: 'look'; person: number; project: number | null }
  /** Only to whoever said it: too soon, a blocked word, or the board has stopped them. */
  | { t: 'unsaid'; why: Unsaid }
export type Unsaid = 'soon' | 'unkind' | 'stopped'

/** Two decimals is a sixth of a pixel, and keeps messages short. */
const short = (value: number) => Math.round(value * 100) / 100
const within = (value: number) => Math.max(-EDGE, Math.min(EDGE, value))

/** A place as it's sent: on the world, facing somewhere between half a turn left and right. */
export const tidyPlace = ({ x, z, heading, doing, by }: Place): Place => ({
  x: short(within(x)),
  z: short(within(z)),
  heading: short(Math.atan2(Math.sin(heading), Math.cos(heading))),
  doing,
  by,
})

/** One line, whatever was pasted. */
const line = (text: string) => text.replace(/[\s\p{Cc}]+/gu, ' ').trim()

/** A message to the room, tidied, or null when it isn't one. `sayMax` is SAY_MAX, passed in so zod isn't loaded with it. */
export function readMessage(raw: string, sayMax: number): ToRoom | null {
  let from: Record<string, unknown> | null
  try {
    from = JSON.parse(raw) as Record<string, unknown> | null
  } catch {
    return null
  }
  if (typeof from !== 'object' || from === null) return null
  switch (from.t) {
    case 'move': {
      const { x, z, heading, doing, by } = from
      if (![x, z, heading].every(Number.isFinite) || typeof doing !== 'string') return null
      // A page newer than the room may know a movement it doesn't: they stand there for it.
      const known = DOINGS.find((one) => one === doing) ?? 'idle'
      return { t: 'move', ...tidyPlace({ x: x as number, z: z as number, heading: heading as number, doing: known, by: Number.isInteger(by) && (by as number) > 0 && (by as number) <= 0xffffffff ? (by as number) : 0 }) }
    }
    case 'react': {
      const doing = REACTS.find((one) => one === from.doing)
      return doing ? { t: 'react', doing } : null
    }
    case 'say': {
      const text = typeof from.text === 'string' ? line(from.text) : ''
      return text && text.length <= sayMax ? { t: 'say', text } : null
    }
    case 'look': {
      const { project } = from
      return project === null || (Number.isSafeInteger(project) && (project as number) > 0) ? { t: 'look', project: project as number | null } : null
    }
    default:
      return null
  }
}
