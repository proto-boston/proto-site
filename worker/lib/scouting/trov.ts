// Trov, where the team's tickets live. Trov stays the source of truth: Scouting keeps a link to a
// ticket or artifact, never a copy of what it says.
//
// Trov has no documented API for another app to read tickets with, so today a teammate pastes the
// reference. WorkSource is where a sync would plug in: give it a source that lists tickets and
// the work queue shows them, with nothing else to change.

const ORG = 'builders'

export interface TrovReference {
  kind: 'ticket' | 'artifact'
  /** The ticket's number, or the artifact's slug. */
  ref: string
  url: string
}

/** Read what someone pasted: "58", "#58", "Trov #58", or a trov.dev link. Null if it's none of those. */
export function parseTrov(input: string): TrovReference | null {
  const text = input.trim()
  const number = /^(?:trov\s*)?#?(\d{1,6})$/i.exec(text)
  if (number) return ticket(number[1])
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || (url.hostname !== 'trov.dev' && !url.hostname.endsWith('.trov.dev'))) return null
  const where = `${url.pathname}${url.hash}`
  const inTicket = /tickets?\/#?(\d{1,6})(?:\D|$)/i.exec(where)
  if (inTicket) return { ...ticket(inTicket[1]), url: text }
  const artifact = /artifacts\/([\w-]{1,120})/i.exec(where)
  return artifact ? { kind: 'artifact', ref: artifact[1], url: text } : null
}
const ticket = (number: string): TrovReference => ({ kind: 'ticket', ref: number, url: `https://trov.dev/${ORG}/#tickets/${number}` })

export interface OutsideWork {
  ref: string
  title: string
  url: string
  dueOn: string | null
  ownerEmail: string
}
export interface WorkSource {
  readonly name: string
  /** Open work for these people. */
  list: (emails: readonly string[]) => Promise<OutsideWork[]>
}
/** No sync yet: linked tickets are ordinary scout_tasks rows with a reference. */
export const workSource: WorkSource | null = null
