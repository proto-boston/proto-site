import { backup, DatabaseSync } from 'node:sqlite'
import { test as base, type Browser, type Page } from '@playwright/test'
import { databaseOf, pristineOf } from './state.mjs'

// What every browser test starts from: the database as e2e/serve.mjs left it, with nothing from the
// tests before, so each can run alone, in any order. What one needs beyond that it makes itself, with `made`.

const PORT = process.env.E2E_PORT ?? '5199'

export const test = base.extend<{ fresh: void }>({
  fresh: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const pristine = new DatabaseSync(pristineOf(PORT), { readOnly: true })
      try {
        // SQLite's own copy, all at once, over the file the dev server has open.
        await backup(pristine, databaseOf(PORT))
      } finally {
        pristine.close()
      }
      await use()
    },
    { auto: true },
  ],
})
export { expect } from '@playwright/test'

type Who = 'head' | 'ana' | 'ben' | 'board' | 'community' | 'reviewer' | 'publisher' | 'admin' | 'plain'
/** Signed in as one of the made-up team, by the session e2e/seed.mjs gave them. */
export async function as(browser: Browser, who: Who, options: object = {}): Promise<Page> {
  const context = await browser.newContext(options)
  await context.addCookies([{ name: '__Host-proto_session', value: `e2e-${who}`, domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }])
  const page = await context.newPage()
  page.on('pageerror', (error) => { throw error })
  return page
}

interface Track { id: number; version: number }
interface Made { item: { id: number; name: string; builder?: Track; prospect?: Track } }
/** Something a test needs to be there already, saved through the same API as the page. */
export async function made<T = Made>(page: Page, method: 'POST' | 'PUT' | 'PATCH', path: string, data: object): Promise<T> {
  const reply = await page.request.fetch(`/api/admin/scouting${path}`, { method, data, headers: { Origin: `http://localhost:${PORT}` } })
  if (!reply.ok()) throw new Error(`${method} ${path}: ${reply.status()} ${await reply.text()}`)
  return (await reply.json().catch(() => undefined)) as T
}

export const dialog = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name })
export const day = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
