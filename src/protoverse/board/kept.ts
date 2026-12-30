// What the board remembers in the browser: words not posted yet, for as long as the tab is open, and
// who you've asked to team up. Private windows may refuse, and then nothing is kept.

import type { PostKind } from '../../../shared/protoverse'

export interface Draft {
  kind: PostKind | null
  text: string
  project: number | null
  topics: string[]
  drawing: string | null
}
export const EMPTY: Draft = { kind: null, text: '', project: null, topics: [], drawing: null }

function read(store: () => Storage, key: string): unknown {
  try {
    return JSON.parse(store().getItem(key) ?? 'null')
  } catch {
    return null
  }
}

function write(store: () => Storage, key: string, value: unknown): void {
  try {
    if (value === null) store().removeItem(key)
    else store().setItem(key, JSON.stringify(value))
  } catch {
    // Full, or refused: it only means less is kept.
  }
}

const session = () => window.sessionStorage
const local = () => window.localStorage
const DRAFT = 'protoverse-draft'

export const readDraft = (): Draft => ({ ...EMPTY, ...(read(session, DRAFT) as Partial<Draft> | null) })
export const keepDraft = (draft: Draft | null) => write(session, DRAFT, draft)

/** An answer someone's part of the way through, by its post. */
export const readReply = (post: number) => String(read(session, `protoverse-reply-${post}`) ?? '')
export const keepReply = (post: number, text: string) => write(session, `protoverse-reply-${post}`, text || null)

const askedBy = (me: number) => `protoverse-asked-${me}`
export function readAsked(me: number): ReadonlySet<string> {
  const saved = read(local, askedBy(me))
  return new Set(Array.isArray(saved) ? saved.filter((one) => typeof one === 'string') : [])
}
export const keepAsked = (me: number, asked: ReadonlySet<string>) => write(local, askedBy(me), [...asked].slice(-60))
