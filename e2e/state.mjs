// Where a test server on this port keeps its local database, and the untouched copy each test starts from.
import { readdirSync } from 'node:fs'

export const stateOf = (port) => `.wrangler/e2e-${port}`
export const pristineOf = (port) => `${stateOf(port)}/pristine.sqlite`
export function databaseOf(port) {
  const folder = `${stateOf(port)}/v3/d1/miniflare-D1DatabaseObject`
  const [file, ...more] = readdirSync(folder).filter((name) => /^[0-9a-f]{64}\.sqlite$/.test(name))
  if (!file || more.length) throw new Error(`Expected one local database in ${folder}.`)
  return `${folder}/${file}`
}

const BOSTON = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' })
/** Today in Boston plus some days, as yyyy-mm-dd: the day the Worker goes by. UTC is already on tomorrow by mid-evening. */
export const day = (days, now = new Date()) => new Date(Date.parse(`${BOSTON.format(now)}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
