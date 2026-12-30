// What Scouting costs on Cloudflare's free plan: `npm run limits:scouting`. Calls every page and the
// heavier saves in this process against a local D1, and adds up the rows D1 says it read and wrote.
// Worker CPU is the time spent in our own code, measured over Node's SQLite with its time left out.
// Fails when anything goes over the budgets below. PEOPLE=1000 for a much bigger Proto.
import { rmSync } from 'node:fs'
import { getPlatformProxy } from 'wrangler'
import { testDb } from '../worker/lib/testDb.ts'
import worker from '../worker/index.ts'
import { bulkSql, teamSql } from './seed.mjs'

const PEOPLE = Number(process.env.PEOPLE ?? 500)
const ONLY = process.env.ONLY ?? ''
const DAY = { reads: 5_000_000, writes: 100_000 } // D1 free, a day
const ORIGIN = 'https://proto.test'

/** DETAIL=1 with ONLY=/dashboard lists its costliest statements. */
const DETAIL = process.env.DETAIL ? new Map() : null
const meter = { calls: 0, reads: 0, writes: 0, sqlite: 0 }
const reset = () => Object.assign(meter, { calls: 0, reads: 0, writes: 0, sqlite: 0 })

/** D1 with a meter on it. */
function metered(db, sync) {
  const count = (meta, sql) => {
    if (DETAIL && meta?.rows_read) DETAIL.set(sql, (DETAIL.get(sql) ?? 0) + meta.rows_read)
    meter.reads += meta?.rows_read ?? 0
    meter.writes += meta?.rows_written ?? 0
  }
  const timed = (work) => {
    meter.calls++
    if (!sync) return work()
    const began = performance.now()
    // Node's SQLite does all its work before the promise comes back.
    const done = work()
    meter.sqlite += performance.now() - began
    return done
  }
  const wrap = (statement, sql) => ({
    inner: statement,
    sql,
    bind: (...params) => wrap(statement.bind(...params), sql),
    all: async () => { const result = await timed(() => statement.all()); count(result.meta, sql); return result },
    run: async () => { const result = await timed(() => statement.run()); count(result.meta, sql); return result },
    first: async (column) => {
      const result = await timed(() => statement.all())
      count(result.meta, sql)
      const row = result.results[0] ?? null
      return column && row ? row[column] : row
    },
  })
  return {
    prepare: (sql) => wrap(db.prepare(sql), sql),
    batch: async (statements) => {
      const results = await timed(() => db.batch(statements.map((statement) => statement.inner)))
      results.forEach((result, index) => count(result.meta, statements[index].sql))
      return results
    },
  }
}

async function call(env, who, method, path, body) {
  const pending = []
  const ctx = { waitUntil: (promise) => void pending.push(promise), passThroughOnException() {} }
  const response = await worker.fetch(
    new Request(`${ORIGIN}${path.startsWith('/api') ? path : `/api/admin/scouting${path}`}`, { method, headers: { Origin: ORIGIN, Cookie: `__Host-proto_session=e2e-${who}`, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) }),
    env,
    ctx,
  )
  const text = await response.text()
  await Promise.all(pending)
  return { status: response.status, text, json: () => JSON.parse(text) }
}

const vars = { ADMIN_EMAILS: '', EMAIL_FROM: 'Proto <hello@proto.test>', EMAIL_REPLY_TO: '', SCOUTING_ENABLED: 'on' }
const state = '.wrangler/limits'
rmSync(state, { recursive: true, force: true })
const proxy = await getPlatformProxy({ persist: { path: `${state}/v3` } })
const seed = [teamSql(), bulkSql(PEOPLE)].join('\n')
const real = proxy.env.DB
// D1 takes one statement at a time here; migrations have triggers, so they go in whole through the local sheet of tables.
const local = testDb()
local.exec(seed)
await copy(local.raw, real)

/** Everything in the Node database, table by table, into the local D1: the same schema and rows in both. */
async function copy(raw, db) {
  const schema = raw.prepare("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY type = 'trigger', type = 'index', rowid").all()
  await db.prepare('PRAGMA defer_foreign_keys = on').run()
  for (const item of schema.filter((row) => row.type === 'table')) await db.prepare(item.sql).run()
  for (const { name } of schema.filter((row) => row.type === 'table')) {
    const rows = raw.prepare(`SELECT * FROM "${name}"`).all()
    if (!rows.length) continue
    const columns = Object.keys(rows[0])
    const json = `INSERT INTO "${name}" (${columns.map((column) => `"${column}"`).join(', ')}) SELECT ${columns.map((_, index) => `json_extract(value, '$[${index}]')`).join(', ')} FROM json_each(?)`
    for (let start = 0; start < rows.length; start += 2000) await db.batch([db.prepare('PRAGMA defer_foreign_keys = on'), db.prepare(json).bind(JSON.stringify(rows.slice(start, start + 2000).map((row) => columns.map((column) => row[column]))))])
  }
  for (const item of schema.filter((row) => row.type !== 'table')) await db.prepare(item.sql).run()
}

const d1 = { ...vars, DB: metered(real, false) }
const node = { ...vars, DB: metered(local.d1, true) }
let failed = 0

/** What each request cost. `perDay` is how often a busy day has it. */
const lines = []
async function measure(who, method, path, body, perDay, label = path) {
  if (ONLY && !label.includes(ONLY)) return
  reset()
  const make = (n) => (typeof body === 'function' ? body(n) : body)
  const reply = await call(d1, who, method, path, make(0))
  if (DETAIL) for (const [sql, rows] of [...DETAIL].sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log(String(rows).padStart(8), sql.replace(/\s+/g, ' ').slice(0, 230))
  DETAIL?.clear()
  const { calls, reads, writes } = meter
  if (reply.status >= 400) {
    failed++
    console.log(`FAIL ${who} ${method} ${label}: ${reply.status} ${reply.text.slice(0, 200)}`)
    return
  }
  // Looked at again with nothing changed since. Half the day's views are taken to be like this.
  let again = reads
  if (method === 'GET') {
    reset()
    await call(d1, who, method, path)
    again = meter.reads
  }
  const cpu = []
  for (let n = 1; n <= (method === 'GET' ? 12 : 6); n++) {
    reset()
    const began = performance.now()
    await call(node, who, method, path, make(n))
    cpu.push(performance.now() - began - meter.sqlite)
  }
  cpu.sort((a, b) => a - b)
  lines.push({ who, label: method === 'GET' ? label : `${method} ${label}`, calls, reads, again, writes, cpu: cpu[Math.floor(cpu.length / 2)], perDay, size: reply.text.length })
}

const GETS = [
  ['/me', 250], ['/dashboard', 80], ['/dashboard?view=team', 40], ['/people', 80], ['/people?scope=team', 60], ['/people?scope=team&sort=fit', 10], ['/people?scope=team&q=person%2029', 40], ['/people?kind=prospect&scope=team', 40],
  ['/people/10003', 150], ['/people/mine', 20], ['/campus?scope=team', 30], ['/engagement?scope=team', 20], ['/opportunities?scope=team', 20], ['/content?scope=team', 20], ['/scouts', 60], ['/scouts/ana@example.com', 20],
  ['/requests', 20], ['/notifications', 60], ['/records', 20], ['/events', 30], ['/events/1001/checkin', 40], ['/wins', 30], ['/reports/preview?kind=monthly', 5],
]
await call(d1, 'head', 'PUT', '/events/1001/checkin', {})
await call(node, 'head', 'PUT', '/events/1001/checkin', {})
for (const [path, perDay] of GETS) await measure('head', 'GET', path, undefined, perDay)
for (const path of ['/dashboard', '/people?scope=team', '/people/10001']) await measure('ana', 'GET', path, undefined, 0)
await measure('ana', 'GET', '/find?q=person%2012', undefined, 60)
await measure('ana', 'POST', '/people', (n) => ({ name: `Brand New ${n}`, email: `new${n}@example.com`, tracks: ['builder'], project: 'x', nextStep: 'y' }), 30)
await measure('ana', 'POST', '/tracks/10001/conversations', (n) => ({ kind: 'call', happenedOn: '2026-12-01', body: `Talk ${n}` }), 60)
await measure('head', 'PATCH', '/tracks/10010', (n) => ({ version: n === 0 ? 1 : n, stage: n % 2 ? 'contacted' : 'invited' }), 60)
await measure('head', 'POST', '/engagement', (n) => ({ eventId: 1002, contactId: 10020 + n * 41, status: 'attended', evidence: 'x' }), 40)
await measure('head', 'POST', '/events/1001/walk-ins', (n) => ({ name: `Walk ${n}`, email: `walk${n}@example.com`, evidence: 'door' }), 20)
const night = (await call(node, 'head', 'GET', '/events/1001/checkin')).json().item.event.date
const answers = (count) => (n) => Array.from({ length: count }, (_, i) => ({ externalId: `${count}-${n}-${i}`, name: `Guest ${n} ${i}`, email: `${i % 2 ? `p${n * 60 + i * 2 + 1}` : `guest${count}-${n}-${i}`}@example.com`, at: `${night} 23:10:00` }))
await measure('head', 'POST', '/events/1001/import', (n) => ({ source: 'google_form', preview: false, rows: answers(20)(n) }), 20, '/events/1001/import, 20 saved')
await measure('head', 'POST', '/events/1001/import', (n) => ({ source: 'google_form', preview: true, rows: answers(100)(n) }), 5, '/events/1001/import, 100 previewed')

const { runScoutingJobs } = await import('../worker/lib/scouting/jobs.ts')
async function hourly(env) {
  const pending = []
  runScoutingJobs(env, { waitUntil: (promise) => void pending.push(promise) })
  await Promise.all(pending)
}
for (const label of ['first hourly run', 'quiet hourly run']) {
  reset()
  await hourly(d1)
  const { calls, reads, writes } = meter
  reset()
  const began = performance.now()
  await hourly(node)
  lines.push({ who: 'cron', label, calls, reads, again: reads, writes, cpu: performance.now() - began - meter.sqlite, perDay: label.startsWith('quiet') ? 24 : 1, size: 0 })
}

console.log(`\n${PEOPLE} people in Scouting. A free-plan day: ${DAY.reads.toLocaleString()} rows read, ${DAY.writes.toLocaleString()} written. 10 ms of CPU a request.\n`)
console.log(`${'who'.padEnd(5)}${'request'.padEnd(44)}${'D1 calls'.padStart(9)}${'read'.padStart(9)}${'again'.padStart(9)}${'written'.padStart(9)}${'CPU ms'.padStart(8)}${'KB'.padStart(6)}`)
for (const line of lines) {
  // A shared CI machine is too uneven to time on, so only the counts are held to there.
  const over = (line.cpu > 10 && !process.env.CI) || line.calls > 50
  if (over) failed++
  console.log(`${line.who.padEnd(5)}${line.label.padEnd(44)}${String(line.calls).padStart(9)}${String(line.reads).padStart(9)}${String(line.again).padStart(9)}${String(line.writes).padStart(9)}${line.cpu.toFixed(1).padStart(8)}${(line.size / 1024).toFixed(0).padStart(6)}${over ? '  OVER' : ''}`)
}
const total = (key) => lines.reduce((sum, line) => sum + line[key] * line.perDay, 0)
const reads = (total('reads') + total('again')) / 2
const share = (value, most) => `${Math.round(value).toLocaleString()} (${((value / most) * 100).toFixed(1)}% of the free day)`
console.log(`\nA busy day (15 scouts, ${lines.reduce((sum, line) => sum + line.perDay, 0).toLocaleString()} requests): read ${share(reads, DAY.reads)}, wrote ${share(total('writes'), DAY.writes)}`)
if (reads > DAY.reads / 2 || total('writes') > DAY.writes / 2) {
  failed++
  console.log('OVER half of a free day, which the rest of the site shares.')
}
await proxy.dispose()
process.exit(failed ? 1 : 0)
