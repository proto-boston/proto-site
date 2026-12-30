// What's open beside the world, kept in the address (?at=post:12), so any post, project, person or
// island can be sent to somebody and Back works.

import type { By } from './cast.ts'

export type View =
  | { on: 'world' }
  | { on: 'forum' }
  | { on: 'write'; topic?: string }
  | { on: 'post'; id: number }
  | { on: 'person'; id: number }
  | { on: 'project'; key: string }
  | { on: 'island'; by: By; key: string }
  | { on: 'you' }

const BYS: readonly string[] = ['projects', 'interests', 'hackathons'] satisfies By[]

export function viewFrom(params: URLSearchParams): View {
  const at = params.get('at') ?? ''
  const cut = at.indexOf(':')
  const [on, rest] = cut < 0 ? [at, ''] : [at.slice(0, cut), at.slice(cut + 1)]
  if (on === 'forum' || on === 'you') return { on }
  if (on === 'write') return rest ? { on, topic: rest } : { on }
  if ((on === 'post' || on === 'person') && /^\d+$/.test(rest)) return { on, id: Number(rest) }
  if (on === 'project' && rest) return { on, key: rest }
  if (BYS.includes(on) && rest) return { on: 'island', by: on as By, key: rest }
  return { on: 'world' }
}

/** Everything the address says, with this open in place of what was. */
export function paramsFor(view: View, params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params)
  const at = view.on === 'world' ? '' : view.on === 'island' ? `${view.by}:${view.key}` : view.on === 'post' || view.on === 'person' ? `${view.on}:${view.id}` : view.on === 'project' ? `project:${view.key}` : view.on === 'write' && view.topic ? `write:${view.topic}` : view.on
  if (at) next.set('at', at)
  else next.delete('at')
  return next
}
