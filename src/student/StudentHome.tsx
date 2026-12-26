import { Outlet, ScrollRestoration } from 'react-router'

/** What every signed-in page stands in: no top bar or footer, since each brings its sidebar (Shell). */
export function StudentHome() {
  return (
    <>
      <Outlet />
      <ScrollRestoration />
    </>
  )
}
