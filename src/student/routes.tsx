import { redirect, type RouteObject, type ShouldRevalidateFunction } from 'react-router'
import type { Verse } from '../../shared/protoverse'
import { LoadError, PageLoading } from '../components/RouteStates'
import { DIRECTORY_PATH } from '../content/studentHome'
import { api } from '../lib/api'
import { loadHackathon, loadHome, loadMail } from './data'
import { StudentHome } from './StudentHome'

// The student home. Signing in is one of the site's pages, inside its Layout; everything after it
// has a frame of its own, a sidebar and no top bar (Shell). The pages load only when someone opens
// them, so the public site doesn't carry them.

export const signInRoute: RouteObject = {
  path: 'home/sign-in',
  lazy: { Component: async () => (await import('./SignIn')).SignIn },
  HydrateFallback: PageLoading,
}

/** Everyone's projects as a crowd to walk through. Anyone can look, so it's outside the signed-in pages. */
export const protoverseRoute: RouteObject = {
  path: 'protoverse',
  loader: ({ request }) => {
    const post = /^post:(\d+)$/.exec(new URL(request.url).searchParams.get('at') ?? '')?.[1]
    return api<Verse>(post ? `/protoverse?post=${post}` : '/protoverse', { signal: request.signal })
  },
  // What's open and how they're grouped is in the address too, and none of it needs new data.
  shouldRevalidate: ({ currentUrl, nextUrl, defaultShouldRevalidate }) => (currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search ? false : defaultShouldRevalidate),
  lazy: { Component: async () => (import.meta.env.DEV && window.location.search.includes('stage=') ? (await import('../protoverse/Stage')).Stage : (await import('../protoverse/Protoverse')).Protoverse) },
  HydrateFallback: PageLoading,
  ErrorBoundary: LoadError,
}

const page = { HydrateFallback: PageLoading, ErrorBoundary: LoadError }

/** The directory keeps its search, filters and open card in the address, and the dashboard which hackathon; none of them needs new data. */
const unlessOnlySearch: ShouldRevalidateFunction = ({ currentUrl, nextUrl, defaultShouldRevalidate }) =>
  currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search ? false : defaultShouldRevalidate

export const studentRoute: RouteObject = {
  path: 'home',
  Component: StudentHome,
  children: [
    {
      index: true,
      loader: ({ request }) => loadMail(request),
      shouldRevalidate: unlessOnlySearch,
      lazy: { Component: async () => (await import('./Dashboard')).Dashboard },
      ...page,
    },
    {
      path: 'profile',
      loader: ({ request }) => loadHome(request),
      lazy: { Component: async () => (await import('./Profile')).Profile },
      ...page,
    },
    ...([
      ['setup', 'SetupProfile'],
      ['setup/pace', 'SetupPace'],
      ['setup/social', 'SetupSocial'],
    ] as const).map(([path, name]) => ({
      path,
      loader: ({ request }: { request: Request }) => loadHome(request),
      lazy: { Component: async () => (await import('./Setup'))[name] },
      ...page,
    })),
    {
      path: 'events',
      loader: ({ request }) => loadHome(request),
      shouldRevalidate: unlessOnlySearch,
      lazy: { Component: async () => (await import('./Events')).Events },
      ...page,
    },
    {
      path: 'how-it-works',
      loader: ({ request }) => loadHome(request),
      lazy: { Component: async () => (await import('./HowItWorks')).HowItWorks },
      ...page,
    },
    {
      path: 'inbox',
      loader: ({ request }) => loadMail(request),
      lazy: { Component: async () => (await import('./Inbox')).Inbox },
      ...page,
    },
    // Where a hackathon's directory was, for links people kept.
    { path: 'hackathons/:slug/*', loader: ({ params, request }) => redirect(`${DIRECTORY_PATH}/${params.slug}${new URL(request.url).search}`) },
    {
      path: 'directory/:slug?',
      loader: ({ request, params }) => loadHackathon(request, params.slug),
      shouldRevalidate: unlessOnlySearch,
      lazy: {
        Component: async () => (await import('./Directory')).Directory,
        ErrorBoundary: async () => (await import('./Directory')).DirectoryError,
      },
      HydrateFallback: PageLoading,
    },
  ],
}
