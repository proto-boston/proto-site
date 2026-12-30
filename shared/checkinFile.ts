// Reading a Luma guest list or a check-in form's answers. The page does this in the browser, so a long
// file costs the Worker nothing, and sends the rows on a few at a time.
//
// The working rule: Luma says who registered; the event's own Google Form says who was there.
// Registering never becomes attendance by itself.
//
// Neither format has been checked against a real file yet, so every column can be picked by hand.

export interface Incoming {
  /** The same answer always has the same id, so sending it twice lands once. */
  externalId: string
  name: string
  email: string
  /** UTC, as SQLite writes it. */
  at: string
}

/** RFC 4180: quotes, doubled quotes, commas and line breaks inside quotes, CRLF, and a leading BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const input = text.replace(/^\uFEFF/, '')
  for (let index = 0; index < input.length; index++) {
    const char = input[index]
    if (quoted) {
      if (char === '"' && input[index + 1] === '"') {
        cell += '"'
        index++
      } else if (char === '"') quoted = false
      else cell += char
    } else if (char === '"' && cell === '') quoted = true
    else if (char === ',') {
      row.push(cell)
      cell = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[index + 1] === '\n') index++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += char
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((entry) => entry.some((value) => value.trim() !== ''))
}

/** What a file can tell us, and the spellings each goes by. Anything else is picked by hand on the import screen. */
const COLUMNS = {
  id: ['api_id', 'guest_id', 'guest api id', 'response id', 'id'],
  name: ['name', 'full name', 'your name'],
  first: ['first_name', 'first name'],
  last: ['last_name', 'last name'],
  email: ['email', 'email address', 'your email', 'bu email', 'username'],
  at: ['timestamp', 'created_at', 'registered at', 'submitted at', 'date'],
  status: ['approval_status', 'approval status', 'status'],
} as const

export const FIELDS = Object.keys(COLUMNS) as Field[]
export type Field = keyof typeof COLUMNS
/** Which heading holds which field, where someone has said. '' means the file doesn't have it. */
export type ColumnMap = Partial<Record<Field, string>>

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const HOUR = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' })
/** "1/21/2027 18:04:12" as Google Sheets writes it (Boston time), or an ISO time, as UTC. Null if it's neither. */
export function parseWhen(value: string): string | null {
  const text = value.trim()
  const utc = (date: Date) => (Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 19).replace('T', ' '))
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) return utc(new Date(/(?:Z|[+-]\d{2}:?\d{2})$/.test(text) ? text : `${text}Z`))
  const sheet = /^(\d{1,2})\/(\d{1,2})\/(\d{4})[ ,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i.exec(text)
  if (!sheet) return null
  const [, month, day, year, hourText, minute, second = '0', half] = sheet
  const hour = half ? (Number(hourText) % 12) + (half.toLowerCase() === 'pm' ? 12 : 0) : Number(hourText)
  const wall = Date.UTC(Number(year), Number(month) - 1, Number(day), hour, Number(minute), Number(second))
  // Boston is 4 or 5 hours behind UTC; keep whichever offset reads back as the time on the sheet.
  for (const offset of [4, 5]) {
    const date = new Date(wall + offset * 3_600_000)
    const shown = Number(HOUR.format(date))
    if (shown === hour) return utc(date)
  }
  return null
}

export interface Parsed {
  rows: Incoming[]
  /** Lines that couldn't be used, and why. */
  skipped: { line: number; reason: string }[]
  problem: string | null
  /** The file's headings, and the one read for each field. */
  headings: string[]
  columns: Record<Field, string>
}

const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' })
const today = () => DAY.format(new Date())

/** Read a Luma guest export or a Google Form's answers. `map` is what someone picked; the rest goes by its usual names. */
export function readExport(csv: string, source: 'luma' | 'google_form', map: ColumnMap = {}): Parsed {
  const [header = [], ...lines] = parseCsv(csv)
  const headings = header.map((cell) => cell.trim())
  const names = headings.map((name) => name.toLowerCase())
  const column = (field: Field): number => {
    const picked = map[field]
    if (picked === '') return -1
    const index = picked === undefined ? -1 : names.indexOf(picked.toLowerCase())
    // A heading that was picked for another file and isn't in this one goes back to the usual names.
    return index >= 0 ? index : names.findIndex((name) => (COLUMNS[field] as readonly string[]).includes(name))
  }
  const at = Object.fromEntries(FIELDS.map((field) => [field, column(field)])) as Record<Field, number>
  const base = { headings, columns: Object.fromEntries(FIELDS.map((field) => [field, headings[at[field]] ?? ''])) as Record<Field, string> }
  const stop = (problem: string): Parsed => ({ rows: [], skipped: [], problem, ...base })
  if (!headings.length) return stop('The file is empty.')
  if (at.email < 0 && at.name < 0 && at.first < 0) return stop('Pick the column with their name or email.')
  if (source === 'google_form' && at.at < 0) return stop('Pick the column that says when they answered. Google calls it Timestamp.')

  const rows: Incoming[] = []
  const skipped: Parsed['skipped'] = []
  const seen = new Set<string>()
  lines.forEach((cells, index) => {
    const get = (key: Field) => (at[key] < 0 ? '' : (cells[at[key]] ?? '').trim())
    const line = index + 2
    const rawEmail = get('email').toLowerCase()
    const email = EMAIL.test(rawEmail) ? rawEmail : ''
    const name = (get('name') || `${get('first')} ${get('last')}`).trim().slice(0, 120)
    // Luma keeps people who were declined or never confirmed in the same list.
    if (source === 'luma' && /declin|waitlist|pending|invited|not going/i.test(get('status'))) return skipped.push({ line, reason: 'Not going' })
    if (!name && !email) return skipped.push({ line, reason: 'No name or email' })
    const when = parseWhen(get('at'))
    if (source === 'google_form' && !when) return skipped.push({ line, reason: 'The timestamp couldn’t be read' })
    const externalId = (get('id') || (source === 'luma' ? email || `name:${name.toLowerCase()}` : `${when}|${email || name.toLowerCase()}`)).slice(0, 300)
    if (seen.has(externalId)) return skipped.push({ line, reason: 'Repeated in the file' })
    seen.add(externalId)
    rows.push({ externalId, name, email, at: when ?? `${today()} 12:00:00` })
  })
  return { rows, skipped, problem: null, ...base }
}
