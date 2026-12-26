import type { RouteObject, ShouldRevalidateFunction } from 'react-router'
import { LoadError, PageLoading } from '../components/RouteStates'
import { loadHackathon, loadHome } from './data'
import { StudentHome } from './StudentHome'

// The student home. Signing in is one of the site's pages, inside its Layout; everything after it
// has a frame of its own, a sidebar and no top bar (Shell). The pages load only when someone opens
// them, so the public site doesn't carry them.

export const signInRoute: RouteObject = {
  path: 'home/sign-in',
  lazy: { Component: async () => (await import('./SignIn')).SignIn },
  HydrateFallback: PageLoading,
}

const page = { HydrateFallback: PageLoading, ErrorBoundary: LoadError }

/** The directory keeps its search, filters and open card in the address; none of them needs new data. */
const unlessOnlySearch: ShouldRevalidateFunction = ({ currentUrl, nextUrl, defaultShouldRevalidate }) =>
  currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search ? false : defaultShouldRevalidate

export const studentRoute: RouteObject = {
  path: 'home',
  Component: StudentHome,
  children: [
    {
      index: true,
      loader: ({ request }) => loadHome(request),
      lazy: { Component: async () => (await import('./Dashboard')).Dashboard },
      ...page,
    },
    {
      path: 'profile',
      loader: ({ request }) => loadHome(request),
      lazy: { Component: async () => (await import('./Profile')).Profile },
      ...page,
    },
    {
      path: 'inbox',
      loader: ({ request }) => loadHome(request),
      lazy: { Component: async () => (await import('./Inbox')).Inbox },
      ...page,
    },
    {
      path: 'hackathons/:slug',
      loader: ({ request, params }) => loadHackathon(request, params.slug),
      shouldRevalidate: unlessOnlySearch,
      lazy: {
        Component: async () => (await import('./Directory')).Directory,
        ErrorBoundary: async () => (await import('./Directory')).DirectoryError,
      },
      HydrateFallback: PageLoading,
    },
    {
      path: 'hackathons/:slug/card',
      loader: ({ request, params }) => loadHackathon(request, params.slug),
      lazy: { Component: async () => (await import('./YourCard')).YourCard },
      ...page,
    },
  ],
}
