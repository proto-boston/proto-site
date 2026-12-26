// Loading the student home and changing it. Every change goes to the Worker, then the page's loader
// runs again, so what's on screen is always what the server has.

import { useEffect, useRef, useState } from 'react'
import { redirect, useNavigate, useRevalidator } from 'react-router'
import type { HackathonHomeData, HomeData } from '../../shared/home'
import { slugOf } from '../../shared/slug'
import { ACT_ERROR, HOME_PATH, PROFILE_PATH } from '../content/studentHome'
import { api, ApiError } from '../lib/api'
import { rememberSignedIn } from './signedIn'

export const hackathonPath = (hackathon: { name: string }, page = '') => `${HOME_PATH}/hackathons/${slugOf(hackathon.name)}${page}`

/** Google's sign-in, then back to `next`. A plain link, not a route: it leaves the site. */
export const signInHref = (next: string) => `/api/auth/google?${new URLSearchParams({ next })}`

/** The dashboard, or null for someone who isn't signed in. */
export async function loadHome(signal: AbortSignal): Promise<HomeData | null> {
  try {
    const data = await api<HomeData>('/home', { signal })
    rememberSignedIn(true)
    return data
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) throw error
    rememberSignedIn(false)
    return null
  }
}

/** A page that's nothing without an account: signed out, it sends you to sign in and back. */
async function signedIn<T>(request: Request, load: () => Promise<T | null>): Promise<T> {
  const data = await load().catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  })
  rememberSignedIn(data !== null)
  if (data) return data
  const { pathname, search } = new URL(request.url)
  throw redirect(`${HOME_PATH}?${new URLSearchParams({ next: pathname + search })}`)
}

export const loadProfile = (request: Request) => signedIn(request, () => loadHome(request.signal))
export const loadHackathon = (request: Request, slug: string | undefined) =>
  signedIn(request, () => api<HackathonHomeData>(`/home/hackathons/${encodeURIComponent(slug ?? '')}`, { signal: request.signal }))

/** Where to go after signing in or saving a profile: only ever a page under /home. */
export const safeNext = (value: string | null) => (value && /^\/home(?:[/?][^\s\\]*)?$/.test(value) ? value : HOME_PATH)
export const profileThen = (next: string) => `${PROFILE_PATH}?${new URLSearchParams({ next })}`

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
