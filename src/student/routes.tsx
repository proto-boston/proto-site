import type { RouteObject, ShouldRevalidateFunction } from 'react-router'
import { LoadError, PageLoading } from '../components/RouteStates'
import { loadHackathon, loadHome, loadProfile } from './data'

// The student home, inside the site's Layout. The pages load only when someone opens them, so the
// public site doesn't carry them.

const page = { HydrateFallback: PageLoading, ErrorBoundary: LoadError }

/** The directory keeps its search, filters and open card in the address; none of them needs new data. */
const unlessOnlySearch: ShouldRevalidateFunction = ({ currentUrl, nextUrl, defaultShouldRevalidate }) =>
  currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search ? false : defaultShouldRevalidate

export const studentRoutes: RouteObject[] = [
  {
    path: 'home',
    loader: ({ request }) => loadHome(request.signal),
    lazy: { Component: async () => (await import('./Dashboard')).Dashboard },
    ...page,
  },
  {
    path: 'home/profile',
    loader: ({ request }) => loadProfile(request),
    lazy: { Component: async () => (await import('./Profile')).Profile },
    ...page,
  },
  {
    path: 'home/hackathons/:slug',
    loader: ({ request, params }) => loadHackathon(request, params.slug),
    shouldRevalidate: unlessOnlySearch,
    lazy: {
      Component: async () => (await import('./Directory')).Directory,
      ErrorBoundary: async () => (await import('./Directory')).DirectoryError,
    },
    HydrateFallback: PageLoading,
  },
  {
    path: 'home/hackathons/:slug/card',
    loader: ({ request, params }) => loadHackathon(request, params.slug),
    lazy: { Component: async () => (await import('./CardForm')).CardForm },
    ...page,
  },
]
