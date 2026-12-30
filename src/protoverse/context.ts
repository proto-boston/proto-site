// What everything beside the world needs from the page: the people and posts, what's open, and a way
// to change either. The panels never touch the world's own workings, only what's here.

import { createContext, use } from 'react'
import type { Verse } from '../../shared/protoverse'
import type { Cast } from './cast'
import type { Engine } from './engine'
import type { View } from './view'

export interface VerseApp {
  cast: Cast
  /** Null for a visitor; `can` is false for someone whose profile isn't out yet, or who's been stopped from posting. */
  me: Verse['me']
  view: View
  /** The address that opens something, for a Link. */
  href: (view: View) => string
  go: (view: View) => void
  /** One change at a time: runs it, then reads everything again. `busy` names the one running. */
  act: (name: string, change: () => Promise<unknown>) => Promise<boolean>
  busy: string | null
  error: string | null
  /** Who else has the project that's open, open too, as places in the cast. */
  together: readonly number[]
  /** Whether the world can't be drawn, so the board is the whole page. */
  alone: boolean
  /** Null where the world can't be drawn. */
  world: () => Engine | null
}

export const VerseContext = createContext<VerseApp | null>(null)

export function useVerse(): VerseApp {
  const app = use(VerseContext)
  if (!app) throw new Error('Outside the Protoverse.')
  return app
}
