import { useMemo, useRef, useState } from 'react'
import { findMajors, MAJORS } from '../../shared/majors'
import ui from '../components/ui.module.css'
import { DIRECTORY, MAJOR } from '../content/studentHome'
import { FilterMenu, Ticks } from './FilterMenu'
import { SearchIcon } from './icons'
import styles from './student.module.css'

/** The filter by major: a search over BU's whole list, with the majors people here have on top and how many have each. */
export function MajorFilter({ majors, picked, onPick }: { majors: readonly string[]; picked: string[]; onPick: (picked: string[]) => void }) {
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const { here, rest, count } = useMemo(() => {
    const count = new Map<string, number>()
    for (const major of majors) if (major) count.set(major, (count.get(major) ?? 0) + 1)
    return { count, here: MAJORS.filter((major) => count.has(major)), rest: MAJORS.filter((major) => !count.has(major)) }
  }, [majors])

  const choices = (list: readonly string[]) =>
    list.map((value) => ({
      value,
      label: (
        <>
          {value}
          {count.has(value) && <span className={styles.tally}>{count.get(value)}</span>}
        </>
      ),
    }))
  const [mine, others] = [findMajors(query, here), findMajors(query, rest)]
  return (
    <FilterMenu
      label={DIRECTORY.major}
      count={picked.length}
      width={340}
      onToggle={(open) => {
        if (!open) setQuery('')
        // Straight to typing, but not where that would bring a phone's keyboard up over the list.
        else if (window.matchMedia('(hover: hover)').matches) input.current?.focus()
      }}
    >
      <label className={styles.menuSearch}>
        <span className={ui.srOnly}>{MAJOR.search}</span>
        <SearchIcon />
        <input ref={input} type="search" value={query} placeholder={MAJOR.search} onChange={(event) => setQuery(event.target.value)} />
      </label>
      {mine.length > 0 && <p className={styles.menuLabel}>{MAJOR.here}</p>}
      <Ticks choices={choices(mine)} picked={picked} onPick={onPick} />
      {others.length > 0 && <p className={styles.menuLabel}>{MAJOR.rest}</p>}
      <Ticks choices={choices(others)} picked={picked} onPick={onPick} />
      {mine.length + others.length === 0 && <p className={styles.menuLabel}>{MAJOR.noneHere}</p>}
    </FilterMenu>
  )
}
