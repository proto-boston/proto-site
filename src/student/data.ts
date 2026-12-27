// Loading the student home and changing it. Every change goes to the Worker, then the page's loader
// runs again, so what's on screen is always what the server has.

import { useEffect, useRef, useState } from 'react'
import { redirect, useNavigate, useRevalidator } from 'react-router'
import type { Entry, HackathonHomeData, HomeData, HomeEvent, HomeHackathon } from '../../shared/home'
import type { Goal } from '../../shared/match'
import { slugOf } from '../../shared/slug'
import { CARD } from '../content/hackathons'
import { ACT_ERROR, HOME_PATH, PROFILE_PATH, ROUTE, SIGN_IN_PATH } from '../content/studentHome'
import { api, ApiError } from '../lib/api'
import { formatDay } from '../lib/dates'
import { standingOf } from '../lib/nextHackathons'
import { rememberedGoing } from '../lib/useRsvp'
import { rememberSignedIn } from './signedIn'

export const hackathonPath = (hackathon: { name: string }, page = '') => `${HOME_PATH}/hackathons/${slugOf(hackathon.name)}${page}`

/** They've RSVP'd to it here: with the address they signed in with, or from this browser. */
export const goingTo = (event: HomeEvent) => event.going || rememberedGoing(event.id)

/** When to have applied by, if that's known. */
export function deadlineOf({ hackathon }: HomeHackathon): string {
  const { to } = standingOf(hackathon)
  if (to === 'now' || to === 'closed') return to === 'now' ? CARD.now : CARD.closed
  return to === 'deadline' ? `${CARD.applyBy} ${formatDay(hackathon.applyBy)}` : ROUTE.noDeadline
}

/** Google's sign-in, then back to `next`. A plain link, not a route: it leaves the site. */
export const signInHref = (next: string) => `/api/auth/google?${new URLSearchParams({ next })}`

/** Every page needs an account: signed out, it sends you to sign in and back. */
async function signedIn<T>(request: Request, path: string): Promise<T> {
  try {
    const data = await api<T>(path, { signal: request.signal })
    rememberSignedIn(true)
    return data
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) throw error
    rememberSignedIn(false)
    const { pathname, search, searchParams } = new URL(request.url)
    // Google sends a sign-in that failed back to /home with why.
    const why = searchParams.get('error')
    throw redirect(`${SIGN_IN_PATH}?${new URLSearchParams(why ? { error: why } : { next: pathname + search })}`)
  }
}

export const loadHome = (request: Request) => signedIn<HomeData>(request, '/home')
export const loadHackathon = (request: Request, slug: string | undefined) =>
  signedIn<HackathonHomeData>(request, `/home/hackathons/${encodeURIComponent(slug ?? '')}`)

/** Where to go after signing in: only ever a page under /home. */
export const safeNext = (value: string | null) => (value && /^\/home(?:[/?][^\s\\]*)?$/.test(value) ? value : HOME_PATH)

/** Your profile, with your card for one hackathon, or the form for it. */
export function profilePath(hackathon: { name: string } | null, edit?: 'edit') {
  const query = [edit, hackathon && `for=${slugOf(hackathon.name)}`].filter(Boolean).join('&')
  return query ? `${PROFILE_PATH}?${query}` : PROFILE_PATH
}

/** What's picked for a weekend, not typed; the form keeps the rest. */
export type Picks = Pick<Entry, 'needs' | 'looking' | 'visible'> & { goal: Goal | null }

export const picksOf = ({ entry, hackathon }: HomeHackathon): Picks => ({
  goal: entry?.goal ?? null,
  needs: entry?.needs ?? [],
  looking: entry?.looking ?? hackathon.teamMax - 1,
  visible: entry?.visible ?? true,
})

/**
 * One change at a time: runs it, then loads the page again. `busy` names the one running, so only
 * its own button says so. The error stays until the next try.
 */
export function useAct() {
  const revalidator = useRevalidator()
  const navigate = useNavigate()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const act = async (name: string, change: () => Promise<unknown>): Promise<boolean> => {
    if (busy) return false
    setBusy(name)
    setError(null)
    try {
      await change()
      await revalidator.revalidate()
      return true
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) void navigate(HOME_PATH)
      setError(caught instanceof ApiError ? caught.message : ACT_ERROR)
      // What's on screen was out of date, which is often why it failed.
      if (caught instanceof ApiError && (caught.status === 409 || caught.status === 404)) void revalidator.revalidate()
      return false
    } finally {
      setBusy(null)
    }
  }
  return { act, busy, error }
}

const STALE_MS = 20_000

/** Load again when someone comes back to the tab: a teammate may have answered meanwhile. */
export function useFreshOnReturn() {
  const { revalidate } = useRevalidator()
  const at = useRef(0)
  useEffect(() => {
    at.current = Date.now()
    const check = () => {
      if (document.visibilityState !== 'visible' || Date.now() - at.current < STALE_MS) return
      at.current = Date.now()
      void revalidate()
    }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [revalidate])
}

const list = new Intl.ListFormat('en', { type: 'conjunction' })
/** "AI, Games and Hardware" */
export const listed = (items: readonly string[]) => list.format(items).replace(/, and /, ' and ')
