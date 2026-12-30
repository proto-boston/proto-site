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
