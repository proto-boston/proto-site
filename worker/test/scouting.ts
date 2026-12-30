// For tests only: a scouting team, an event and a few people, all made up.

import assert from 'node:assert/strict'
import { bostonToday } from '../lib/dates.ts'
import { addDays } from '../lib/scouting/context.ts'
import { testApp, type Caller, type Reply } from './api.ts'

export const today = bostonToday()
export const month = today.slice(0, 7)
export const day = (days: number) => addDays(today, days)

export async function scoutingTeam(vars: Record<string, unknown> = {}) {
  const app = testApp(vars)
  const [head, ana, ben, board, plain, admin, community, reviewer, publisher] = await Promise.all([
    app.as('head@proto.test', { role: { scouting: 'head', tier: 'team' } }),
    app.as('ana@proto.test', { role: { scouting: 'scout', tier: 'team' } }),
    app.as('ben@proto.test', { role: { scouting: 'scout', tier: 'team' } }),
    app.as('board@proto.test', { level: 'board' }),
    app.as('plain@proto.test'),
    app.as('admin@proto.test', { level: 'admin' }),
    app.as('community@proto.test', { level: 'board', areas: 'community' }),
    app.as('reviewer@proto.test', { role: { content_access: 'reviewer', tier: 'team' } }),
    app.as('publisher@proto.test', { role: { content_access: 'publisher', tier: 'team' } }),
  ])
  app.exec('DELETE FROM events')
  const event = (title: string, date: string) =>
    Number(app.raw.prepare("INSERT INTO events (kind, title, date, time, place, placeholder) VALUES ('Build Night', ?, ?, '6 PM', 'Spark!', 0)").run(title, date).lastInsertRowid)
  const count = (sql: string, ...params: (string | number)[]) => Number(Object.values(app.raw.prepare(sql).get(...params) as Record<string, number>)[0])
  return { ...app, head, ana, ben, board, plain, admin, community, reviewer, publisher, event, count }
}

export const ok = (reply: Reply, status = 200) => {
  assert.equal(reply.status, status, JSON.stringify(reply.body))
  return reply.body
}

let next = 0
export async function person(as: Caller, tracks: ('builder' | 'prospect')[] = ['builder'], more: Record<string, unknown> = {}) {
  const name = `Person ${++next}`
  const { item } = ok(await as.post('/people', { name, tracks, project: 'A thing', ...more }), 201)
  return { id: item.id as number, name: (more.name as string) ?? name, builder: item.builder, prospect: item.prospect }
}
