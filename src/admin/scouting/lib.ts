import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import type { ScoutingMe, WinMark } from '../../../shared/scouting'
import { ApiError } from '../../lib/api'
import { isUnauthorized, useAuthGuard } from '../lib/session'
import { toApiError, useApi } from '../pages/people/useApi'

// What every Scouting page shares: who's looking, reading, saving, and the address bar.

const ROOT = '/admin/scouting'

/** GET something under /admin/scouting. Keeps the last answer while the next one loads. */
export function useScouting<T>(path: string | null) {
  const guard = useAuthGuard()
  const result = useApi<T>(path === null ? null : `${ROOT}${path}`)
  useEffect(() => {
    if (result.error) guard(result.error)
  }, [result.error, guard])
  return result
}

/** Save something. `key` is the same for every try at one save, so pressing twice can't save it twice. */
export async function send<T>(method: string, path: string, body?: unknown, key?: string): Promise<T> {
  const raw = body instanceof File
  const response = await fetch(`/api${ROOT}${path}`, {
    method,
    credentials: 'same-origin',
    headers: {
      ...(key && { 'Idempotency-Key': key }),
      ...(raw ? { 'Content-Type': body.type, 'X-File-Name': encodeURIComponent(body.name) } : body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: raw ? body : body === undefined ? undefined : JSON.stringify(body),
  })
  if (response.status === 204) return undefined as T
  const data: unknown = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(response.status, data as { error?: string })
  return data as T
}

export interface Save {
  busy: boolean
  error: string
  issues: Record<string, string>
  /** Resolves to whether it worked. The error stays here to show; nothing typed is lost. */
  run: (work: (key: string) => Promise<unknown>) => Promise<boolean>
  clear: () => void
}
export function useSave(): Save {
  const guard = useAuthGuard()
  const [state, setState] = useState({ busy: false, error: '', issues: {} as Record<string, string> })
  const [key, setKey] = useState(() => crypto.randomUUID())
  const run = useCallback(
    async (work: (key: string) => Promise<unknown>) => {
      setState({ busy: true, error: '', issues: {} })
      try {
        await work(key)
        setKey(crypto.randomUUID())
        setState({ busy: false, error: '', issues: {} })
        return true
      } catch (failure) {
        if (isUnauthorized(failure)) guard(failure)
        const error = toApiError(failure)
        // Only a lost connection leaves it unsure whether it saved; anything the Worker answered starts fresh.
        if (error.status !== 0) setKey(crypto.randomUUID())
        setState({ busy: false, error: error.message, issues: error.issues })
        return false
      }
    },
    [guard, key],
  )
  const clear = useCallback(() => setState({ busy: false, error: '', issues: {} }), [])
  return { ...state, run, clear }
}

export interface ScoutingSession {
  me: ScoutingMe
  /** Read /me again: the bell's count, settings, permissions. */
  refresh: () => void
}
export const ScoutingContext = createContext<ScoutingSession | null>(null)
export function useMe(): ScoutingSession {
  const session = useContext(ScoutingContext)
  if (!session) throw new Error('useMe needs ScoutingPage above it.')
  return session
}

let remembered: ScoutingMe | undefined
/** /me, starting from the last answer so moving between tabs doesn't blank the page. */
export function useLoadMe() {
  const { data, error, reload } = useScouting<ScoutingMe>('/me')
  useEffect(() => {
    if (data) remembered = data
  }, [data])
  return { me: data ?? remembered, error, reload }
}
/** Whether Scouting has anything for this person: decides if it's in the menu. */
export function useScoutingOpen(): boolean {
  const { data } = useApi<ScoutingMe>(`${ROOT}/me`)
  const me = data ?? remembered
  return Boolean(me && (me.role || me.reviewer || me.publisher || me.checkin))
}
/** Whether this person may add someone to Scouting: decides if People offers it. */
export function useCanScout(): boolean {
  const { data } = useApi<ScoutingMe>(`${ROOT}/me`)
  return ['scout', 'head', 'admin'].includes((data ?? remembered)?.role ?? '')
}

/** The wins someone has checked. Null while Scouting is off or its answer hasn't come: then Wins work as they always did. */
export function useWinMarks(wanted: boolean): WinMark[] | null {
  return useApi<{ items: WinMark[] }>(wanted ? `${ROOT}/wins` : null).data?.items ?? null
}

/** Filters and open drawers live in the address, so a view can be linked and Back works. */
export function useParams() {
  const [params, setParams] = useSearchParams()
  const set = useCallback(
    (changes: Record<string, string | number | null | undefined>, replace = false) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [name, value] of Object.entries(changes)) {
            if (value === null || value === undefined || value === '') next.delete(name)
            else next.set(name, String(value))
          }
          return next
        },
        { replace },
      ),
    [setParams],
  )
  return { get: (name: string) => params.get(name) ?? '', set }
}

const dayFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })
const dayYear = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' })
/** "Jan 21" from a plain day or a timestamp, with the year once it's another one. */
export function dayText(value: string | null | undefined): string {
  if (!value) return ''
  const date = new Date(`${value.slice(0, 10)}T12:00:00Z`)
  if (Number.isNaN(date.getTime())) return value
  return (date.getUTCFullYear() === new Date().getFullYear() ? dayFormat : dayYear).format(date)
}
export const todayIn = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
export const monthText = (month: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(`${month}-01T12:00:00Z`))
/** Six months back and three ahead, newest first. */
export function monthsAround(): string[] {
  const [year, month] = todayIn().split('-').map(Number)
  return Array.from({ length: 10 }, (_, index) => new Date(Date.UTC(year, month - 1 + 3 - index, 1)).toISOString().slice(0, 7))
}
