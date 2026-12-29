// The directory's search, filters and order, kept in the page's address: so Back works, a reload
// keeps them, and closing someone's card leaves you where you were.

import { DOMAINS, NO_FILTERS, PACES, SORTS, type FilterKey, type Filters, type Sort } from '../../shared/match.ts'
import { YEARS } from '../../shared/constants.ts'
import { MAJORS } from '../../shared/majors.ts'

const SPOTS = Array.from({ length: 9 }, (_, index) => String(index + 1))
const KNOWN: Partial<Record<FilterKey, readonly string[]>> = { pace: PACES, brings: DOMAINS, year: YEARS, major: MAJORS, room: SPOTS }

/** Anything the address names that isn't a real choice is left out, so a mistyped link never hides everyone. */
export function readFilters(params: URLSearchParams): Filters {
  const many = (key: 'pace' | 'brings' | 'year' | 'major' | 'room') => params.getAll(key).filter((value) => KNOWN[key]?.includes(value) ?? value !== '')
  return {
    q: params.get('q') ?? '',
    pace: many('pace'),
    brings: many('brings'),
    year: many('year'),
    major: many('major'),
    room: many('room'),
  }
}

/** The address with `change` made. An empty filter isn't written. */
export function writeFilters(params: URLSearchParams, change: Partial<Filters>): URLSearchParams {
  const next = new URLSearchParams(params)
  for (const [key, value] of Object.entries(change)) {
    next.delete(key)
    if (Array.isArray(value)) value.forEach((item) => next.append(key, item))
    else if (value.trim()) next.set(key, value)
  }
  return next
}

export const clearFilters = (params: URLSearchParams) => writeFilters(params, NO_FILTERS)

/** Best fit needs a profile of your own to fit; without one people are in order of name. */
export function readSort(params: URLSearchParams, canMatch: boolean): Sort {
  const sort = SORTS.find((item) => item === params.get('sort')) ?? 'match'
  return sort === 'match' && !canMatch ? 'name' : sort
}
