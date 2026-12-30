// How Scouting holds up with far more in it than Proto has, and with people pressing things at the
// same moment: `npm run stress:scouting`. Local and throwaway, like the demo. Takes about a minute.
import { spawn } from 'node:child_process'
import { bulkSql } from './seed.mjs'

const PORT = process.env.PORT ?? '5196'
const origin = `http://localhost:${PORT}`
const PEOPLE = Number(process.env.PEOPLE ?? 3000)
const third = Math.floor(PEOPLE / 3)
const server = spawn(process.execPath, ['e2e/serve.mjs'], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, PORT, BULK_SQL: bulkSql(PEOPLE) } })
let failed = 0
const check = (ok, text) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`) }
async function call(who, method, path, body, key) {
  const began = performance.now()
  const response = await fetch(`${origin}/api/admin/scouting${path}`, { method, headers: { Origin: origin, Cookie: `__Host-proto_session=e2e-${who}`, 'Content-Type': 'application/json', ...(key && { 'Idempotency-Key': key }) }, body: body && JSON.stringify(body) })
  const text = await response.text()
  return { status: response.status, ms: performance.now() - began, size: text.length, text, json: () => JSON.parse(text) }
}
const at = (times, share) => Math.round([...times].sort((a, b) => a - b)[Math.min(times.length - 1, Math.floor(times.length * share))])
const wins = (replies) => replies.filter((reply) => reply.status < 300).length
const crashes = (replies) => replies.filter((reply) => reply.status >= 500).length

try {
  for (let tries = 0; !(await fetch(`${origin}/api/content/events`).then((r) => r.ok, () => false)); tries++) {
    if (tries > 160) throw new Error('The server didn’t start.')
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  await call('ana', 'GET', '/me')
  console.log(`\n${PEOPLE} builders, ${third} prospects, ${PEOPLE * 3} conversations, 40 events\n\nOne at a time (median, slowest of 5, size)`)
  const pages = ['/me', '/dashboard', '/dashboard?view=team', '/people?scope=team', '/people?scope=team&sort=fit', '/people?scope=team&q=person%2029', '/people?kind=prospect&scope=team', '/people/10003', '/campus?scope=team', '/engagement?scope=team', '/events/1001/checkin', '/opportunities?scope=team', '/content?scope=team', '/scouts', '/scouts/ana@example.com', '/requests', '/notifications', '/records', '/reports/preview?kind=monthly']
  for (const who of ['ana', 'head']) for (const path of pages) {
    if (who === 'ana' && path.includes('checkin')) continue
    const replies = []
    for (let n = 0; n < 5; n++) replies.push(await call(who, 'GET', path))
    const times = replies.map((reply) => reply.ms)
    check(replies.every((reply) => reply.status === 200) && at(times, 0.5) < 1000, `${who.padEnd(5)} ${path.padEnd(38)} ${String(at(times, 0.5)).padStart(5)} ms ${String(at(times, 1)).padStart(5)} ms ${Math.round(replies[0].size / 1024)} KB${replies[0].status === 200 ? '' : ` ${replies[0].status} ${replies[0].text.slice(0, 120)}`}`)
  }

  console.log('\nThirty people clicking around at once, for 10 seconds')
  const end = Date.now() + 10_000
  const crowd = []
  await Promise.all(Array.from({ length: 30 }, async (_, person) => {
    const who = ['ana', 'ben', 'cleo', 'dev', 'head'][person % 5]
    for (let n = person; Date.now() < end; n++) crowd.push(await call(who, 'GET', pages[(n * 5) % pages.length].replace('/events/1001/checkin', '/events')))
  }))
  check(crashes(crowd) === 0, `${crowd.length} requests, ${crashes(crowd)} errors, median ${at(crowd.map((r) => r.ms), 0.5)} ms, 95% under ${at(crowd.map((r) => r.ms), 0.95)} ms`)

  console.log('\nThe same thing pressed 25 times at the same moment')
  const storm = (make) => Promise.all(Array.from({ length: 25 }, (_, n) => make(n)))
  const once = (replies, text) => check(wins(replies) === 1 && crashes(replies) === 0, `${text}: ${wins(replies)} went through, ${crashes(replies)} crashed`)
  const team = ['ana', 'ben', 'cleo', 'dev']
  const { item: loose } = (await call('head', 'POST', '/people', { name: 'Nobody Has Me', tracks: ['builder'], ownerEmail: null })).json()
  once(await storm((n) => call(team[n % 4], 'POST', `/tracks/${loose.builder.id}/claim`, { version: 1 })), 'Claiming one unassigned builder')
  once(await storm(() => call('ana', 'POST', '/tasks', { title: 'Once' }, 'one-key')), 'Saving one form')
  // Asking for the stage it's just been moved to is fine and changes nothing, so count changes, not answers.
  const moves = await storm((n) => call('head', 'PATCH', '/tracks/10010', { version: 1, stage: ['contacted', 'invited'][n % 2] }))
  const moved = (await call('head', 'GET', '/people/10010')).json().item.builder
  const steps = moved.private.history.filter((row) => row.text.startsWith('Stage')).length
  check(moved.version === 2 && steps === 1 && crashes(moves) === 0, `Moving one builder two ways: changed ${moved.version - 1} time, ${steps} line of history, ${crashes(moves)} crashed`)
  const { item: request } = (await call('ana', 'POST', '/requests', { type: 'handoff', title: 'x', to: 'ben@example.com', record: { kind: 'track', id: 10001 } })).json()
  once(await storm((n) => call(n % 2 ? 'ben' : 'head', 'POST', `/requests/${request.id}/status`, { version: 1, status: 'accepted' })), 'Accepting one handoff, recipient and Head together')
  const people = await storm(() => call('ana', 'POST', '/people', { name: 'Same Person', email: 'same@example.com', tracks: ['builder'] }))
  once(people, 'Adding one person with the same email')
  const marks = await storm(() => call('head', 'POST', '/engagement', { eventId: 1001, contactId: loose.id, status: 'attended', evidence: 'x' }))
  const rows = (await call('head', 'GET', `/people/${loose.id}`)).json().item.engagement.length
  check(rows === 1 && crashes(marks) === 0, `Marking one person at one event: on it ${rows === 1 ? 'once' : `${rows} times`}, ${crashes(marks)} crashed`)

  console.log('\nA big check-in')
  const sheet = await call('head', 'PUT', '/events/1001/checkin', {})
  const night = sheet.json().item.event.date
  // As the page sends them: read out of the file already, twenty at a time.
  const rows300 = Array.from({ length: 300 }, (_, n) => ({ externalId: `a${n}`, name: `Guest ${n}`, email: `${n % 2 ? `p${n * 5 + 1}` : `guest${n}`}@example.com`, at: `${night} 23:${String(n % 60).padStart(2, '0')}:00` }))
  const load = async () => {
    const parts = []
    for (let start = 0; start < rows300.length; start += 20) parts.push(await call('head', 'POST', '/events/1001/import', { source: 'google_form', rows: rows300.slice(start, start + 20), preview: false }))
    return parts
  }
  const began = Date.now()
  const parts = await load()
  const took = ((Date.now() - began) / 1000).toFixed(1)
  const again = (await load()).reduce((sum, part) => sum + (part.status === 200 ? part.json().result.already : 0), 0)
  check(parts.every((part) => part.status === 200) && again === 300, `300 form answers in ${took} s over ${parts.length} parts, and nothing new when sent again`)
} finally {
  server.kill()
}
console.log(failed ? `\n${failed} failed` : '\nEverything held')
process.exit(failed ? 1 : 0)
