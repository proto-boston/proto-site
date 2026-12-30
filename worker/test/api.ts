// For tests only: the whole Worker over an in-memory database, with real sessions, so a test goes
// through the same sign-in, same-origin and permission checks a browser does.

import worker from '../index.ts'
import { sha256 } from '../lib/crypto.ts'
import { testDb, type TestDb } from '../lib/testDb.ts'

const ORIGIN = 'https://proto.test'

export interface Reply {
  status: number
  // Tests read whatever shape the route answers with.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any
  headers: Headers
}

export interface Caller {
  get: (path: string) => Promise<Reply>
  post: (path: string, body?: unknown, headers?: Record<string, string>) => Promise<Reply>
  patch: (path: string, body?: unknown) => Promise<Reply>
  put: (path: string, body?: unknown) => Promise<Reply>
  del: (path: string, body?: unknown) => Promise<Reply>
}

export interface TestApp extends TestDb {
  env: Env
  /** Someone with no session. */
  anon: Caller
  /** Give an email portal access at a level, and optionally a role, then act as them. */
  as: (email: string, options?: { level?: 'admin' | 'board' | 'team'; areas?: string; role?: Record<string, string> }) => Promise<Caller>
  /** Run the Cron Trigger as if it were this time, and wait for everything it started. */
  cron: (at: string) => Promise<void>
  request: (path: string, init?: RequestInit) => Promise<Reply>
}

export function testApp(vars: Record<string, unknown> = {}): TestApp {
  const db = testDb()
  const env = { DB: db.d1, ADMIN_EMAILS: 'owner@proto.test', EMAIL_FROM: 'Proto <hello@proto.test>', EMAIL_REPLY_TO: '', SCOUTING_ENABLED: 'on', ...vars } as unknown as Env

  const context = () => {
    const pending: Promise<unknown>[] = []
    const ctx = { waitUntil: (promise: Promise<unknown>) => void pending.push(promise), passThroughOnException() {} } as unknown as ExecutionContext
    return { ctx, pending }
  }

  async function request(path: string, init: RequestInit = {}): Promise<Reply> {
    const { ctx, pending } = context()
    const response = await worker.fetch(new Request(`${ORIGIN}${path}`, init) as never, env, ctx)
    const text = await response.text()
    await Promise.all(pending)
    let body: unknown = text
    try {
      body = JSON.parse(text)
    } catch {
      // Not JSON: a file or an empty answer. The text itself is what the test gets.
    }
    return { status: response.status, body, headers: response.headers }
  }

  function caller(cookie: string): Caller {
    const send = (method: string) => (path: string, body?: unknown, headers: Record<string, string> = {}) =>
      request(path.startsWith('/api') ? path : `/api/admin/scouting${path}`, {
        method,
        headers: { Origin: ORIGIN, ...(cookie && { Cookie: cookie }), ...(body !== undefined && { 'Content-Type': 'application/json' }), ...headers },
        ...(body !== undefined && { body: typeof body === 'string' ? body : JSON.stringify(body) }),
      })
    return { get: (path) => send('GET')(path), post: send('POST'), patch: send('PATCH'), put: send('PUT'), del: send('DELETE') }
  }

  const as: TestApp['as'] = async (email, { level = 'team', areas = '', role } = {}) => {
    db.raw.prepare('INSERT OR REPLACE INTO admins (email, added_by, level, areas) VALUES (?, ?, ?, ?)').run(email, 'test', level, areas)
    if (role) {
      const columns = ['title', ...Object.keys(role)]
      const { lastInsertRowid } = db.raw
        .prepare(`INSERT INTO roles (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
        .run(`Role of ${email}`, ...Object.values(role))
      db.raw.prepare('INSERT INTO role_holders (role_id, email) VALUES (?, ?)').run(lastInsertRowid, email)
    }
    const token = `token-${email}`
    db.raw
      .prepare("INSERT INTO admin_sessions (token_hash, email, google_sub, name, expires_at) VALUES (?, ?, ?, ?, datetime('now', '+1 day'))")
      .run(await sha256(token), email, `sub-${email}`, email.split('@')[0])
    return caller(`__Host-proto_session=${token}`)
  }

  const cron = async (at: string) => {
    const { ctx, pending } = context()
    worker.scheduled({ cron: '17 * * * *', scheduledTime: Date.parse(at), noRetry() {} } as never, env, ctx)
    await Promise.all(pending)
  }

  return { ...db, env, anon: caller(''), as, cron, request }
}
