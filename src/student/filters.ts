// The directory's search, filters and order, kept in the page's address: so Back works, a reload
// keeps them, and closing someone's card leaves you where you were.

import { GOALS, NO_FILTERS, PARTS, SORTS, TOPICS, type FilterKey, type Filters, type Sort } from '../../shared/match.ts'
import { YEARS } from '../../shared/constants.ts'

const KNOWN: Partial<Record<FilterKey, readonly string[]>> = { goal: GOALS, topic: TOPICS, brings: PARTS, needs: PARTS, year: YEARS }

/** Anything the address names that isn't a real choice is left out, so a mistyped link never hides everyone. */
export function readFilters(params: URLSearchParams): Filters {
  const many = (key: 'goal' | 'topic' | 'brings' | 'needs' | 'year' | 'major') => params.getAll(key).filter((value) => KNOWN[key]?.includes(value) ?? value !== '')
  return {
    q: params.get('q') ?? '',
    goal: many('goal'),
    topic: many('topic'),
    brings: many('brings'),
    needs: many('needs'),
    year: many('year'),
    major: many('major'),
    room: params.get('room') === '1',
  }
}

/** The address with `change` made. An empty filter isn't written. */
export function writeFilters(params: URLSearchParams, change: Partial<Filters>): URLSearchParams {
  const next = new URLSearchParams(params)
  for (const [key, value] of Object.entries(change)) {
    next.delete(key)
    if (Array.isArray(value)) value.forEach((item) => next.append(key, item))
    else if (value === true) next.set(key, '1')
    else if (typeof value === 'string' && value.trim()) next.set(key, value)
  }
  return next
}

export const clearFilters = (params: URLSearchParams) => writeFilters(params, NO_FILTERS)

/** Best fit needs a card of your own to fit; without one people are in order of name. */
export function readSort(params: URLSearchParams, canMatch: boolean): Sort {
  const sort = SORTS.find((item) => item === params.get('sort')) ?? 'match'
  return sort === 'match' && !canMatch ? 'name' : sort
}
