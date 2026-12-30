/** The site an outside sign-up page is on, by name, for its button: Luma, Eventbrite, or none. */
export function siteName(href: string): string | null {
  try {
    const host = new URL(href).hostname.replace(/^www\./, '')
    if (host === 'lu.ma' || host === 'luma.com') return 'Luma'
    if (/(^|\.)eventbrite\./.test(host)) return 'Eventbrite'
  } catch {
    // A malformed link still gets a plain "Register".
  }
  return null
}
