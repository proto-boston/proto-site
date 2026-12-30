// What the panel's own views share: what was open before, what someone came here to do, and what
// stays put when they go away and come back.

import { createContext, use, useEffect, useRef, useState } from 'react'
import { useVerse } from '../context'
import type { View } from '../view'

/** What someone chose to do that takes more than an address: answer this, or ask them about that hackathon. */
export type Intent = { to: string; hackathon?: number }

export interface BoardApp {
  /** The time, kept to the minute, for "3 hours ago". */
  now: number
  /** What they came to this view to do, if they pressed something that said so. */
  intent: Intent | null
  mean: (intent: Intent | null) => void
  /** Hackathon and person, for everyone you've asked to team up (askedKey in logic.ts). */
  asked: ReadonlySet<string>
  markAsked: (key: string) => void
  /** Where Back goes. */
  back: View
  /** Filters and how far down each view was, until the board closes. */
  kept: Map<string, unknown>
  /** Came here by going back, so the view returns to where it was. */
  returned: boolean
  viewKey: string
}

export const BoardContext = createContext<BoardApp | null>(null)

export function useBoard(): BoardApp {
  const board = use(BoardContext)
  if (!board) throw new Error('Outside the board.')
  return board
}

/** State that's still there when someone comes back to this view. */
export function useKept<T>(name: string, initial: T): [T, (value: T) => void] {
  const { kept, viewKey } = useBoard()
  const key = `${viewKey} ${name}`
  const [value, setValue] = useState<T>(() => (kept.has(key) ? (kept.get(key) as T) : initial))
  return [
    value,
    (next) => {
      kept.set(key, next)
      setValue(next)
    },
  ]
}

export interface Some<T> {
  some: readonly T[]
  left: number
  /** How many more come next, and the way to have them. */
  next: number
  show: () => void
}

/** A long list, its first few until someone asks for more. */
export function useSome<T>(name: string, all: readonly T[], few: number): Some<T> {
  const [more, setMore] = useKept(name, 0)
  const next = Math.max(few * 3, 12)
  return { some: all.slice(0, few + more), left: all.length - few - more, next, show: () => setMore(more + next) }
}

/** Pointing at a row about someone, or coming to it by keyboard, looks at them in the world. A moment first, so running down a list doesn't send the camera everywhere. */
export function useLook() {
  const { cast, world } = useVerse()
  const soon = useRef(0)
  useEffect(() => () => window.clearTimeout(soon.current), [])
  return (id: number) => {
    const at = cast.at.get(id) ?? -1
    const look = (who: number, after: number) => {
      window.clearTimeout(soon.current)
      soon.current = window.setTimeout(() => world()?.hold(who), after)
    }
    return { onPointerEnter: () => look(at, 180), onPointerLeave: () => look(-1, 240), onFocus: () => look(at, 180), onBlur: () => look(-1, 240) }
  }
}

/** One change, with what went wrong kept to whatever asked for it: `act` is shared by the whole page. */
export function useChange() {
  const { act, busy, error } = useVerse()
  const [tried, setTried] = useState<string | null>(null)
  return {
    /** What it answered, or null when it didn't go through. */
    run: async <T>(name: string, change: () => Promise<T>): Promise<{ value: T } | null> => {
      setTried(name)
      const got: T[] = []
      if (!(await act(name, async () => got.push(await change())))) return null
      setTried(null)
      return { value: got[0] }
    },
    busy,
    doing: (name: string) => busy === name && tried === name,
    problem: (name: string) => (tried === name && busy === null ? error : null),
  }
}
