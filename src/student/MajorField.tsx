import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { findMajors, majorGroups, NO_MAJOR, type MajorGroup } from '../../shared/majors'
import select from '../components/Select.module.css'
import { MAJOR } from '../content/studentHome'
import styles from './student.module.css'
import { usePlace } from './usePlace'

/**
 * Someone's major, from BU's list: type to search it, or open it and look. After the WAI-ARIA
 * editable combobox. Only a major on the list is ever picked: anything else typed stays in
 * the field, and the form won't go until it's one of them. `id` and the aria props come from its <Field>.
 */
export function MajorField({ value, year, onChange, ...field }: { name: string; value: string; year: string; onChange: (major: string) => void; id?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) {
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  /** What's typed and not picked, or null while the field shows what is. */
  const [typed, setTyped] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const place = usePlace(input, list, { width: 0, least: 260, most: 320 })

  const all = majorGroups(year)
  const found = typed?.trim() ? findMajors(typed, all.flatMap((group) => group.majors)) : null
  const groups: MajorGroup[] = found ? [{ label: '', majors: found.length ? found : NO_MAJOR }] : all
  const majors = groups.flatMap((group) => group.majors)

  const show = (at: number) => {
    setActive(Math.max(0, Math.min(at, majors.length - 1)))
    setOpen(true)
  }
  const close = () => {
    setOpen(false)
    setTyped(null)
  }
  const pick = (major: string) => {
    onChange(major)
    close()
  }

  useLayoutEffect(() => {
    const menu = list.current
    if (!menu || menu.matches(':popover-open') === open) return
    if (open) place()
    menu.togglePopover(open)
  }, [open, place])

  // Keep the one the arrows are on in view, by scrolling the list and never the page.
  useLayoutEffect(() => {
    const menu = list.current
    const option = open && menu?.querySelector<HTMLElement>('[data-active]')
    if (!menu || !option) return
    const top = option.offsetTop
    if (top < menu.scrollTop + 32) menu.scrollTop = top - 32
    else if (top + option.offsetHeight > menu.scrollTop + menu.clientHeight - 4) menu.scrollTop = top + option.offsetHeight - menu.clientHeight + 4
  }, [open, active, typed])

  // The browser's own check, so a form can't go with half a word in it and quietly keep the old one.
  // An empty one is the server's to say, with everything else that's missing.
  useEffect(() => {
    input.current?.setCustomValidity(typed?.trim() ? MAJOR.pick : '')
  }, [typed])

  const onKeyDown = (event: KeyboardEvent) => {
    const { key } = event
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault()
      show(open ? active + (key === 'ArrowDown' ? 1 : -1) : majors.indexOf(value))
    } else if (key === 'Enter' && open) {
      event.preventDefault()
      pick(majors[active])
    } else if (key === 'Escape' && (open || typed !== null)) {
      event.preventDefault()
      close()
    }
  }

  return (
    <span className={select.root}>
      <input
        {...field}
        ref={input}
        className={`${styles.box} ${styles.majorInput}`}
        role="combobox"
        aria-autocomplete="list"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder={MAJOR.placeholder}
        value={typed ?? value}
        onChange={(event) => {
          setTyped(event.target.value)
          show(0)
        }}
        onClick={() => {
          if (open) return
          input.current?.select()
          show(majors.indexOf(value))
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          // Typed in full and left: that's a pick. Cleared: that's no major.
          const exact = typed !== null && majors.find((major) => major.toLowerCase() === typed.trim().toLowerCase())
          if (exact) pick(exact)
          else if (typed === '') pick('')
          else setOpen(false)
        }}
      />
      <svg className={`${select.chevron} ${styles.majorChevron}`} viewBox="0 0 12 12" aria-hidden="true">
        <path d="M2.5 4.5 6 8l3.5-3.5" />
      </svg>
      <div
        ref={list}
        id={listId}
        popover="manual"
        role="listbox"
        aria-label={MAJOR.list}
        className={`${select.list} ${styles.menu} ${styles.majorList}`}
        // Keep focus in the field while choosing with a pointer.
        onMouseDown={(event) => event.preventDefault()}
      >
        {found?.length === 0 && (
          <p className={styles.majorNone} role="presentation">
            {MAJOR.none}
          </p>
        )}
        {groups.map(({ label, majors }, index) => (
          <Fragment key={label || index}>
            {label && (
              <p className={styles.majorGroup} role="presentation">
                {MAJOR.groups[label]}
              </p>
            )}
            {majors.map((major, nth) => {
              const mine = nth + groups.slice(0, index).reduce((sum, group) => sum + group.majors.length, 0)
              return (
                <div
                  key={major}
                  id={`${listId}-${mine}`}
                  role="option"
                  className={select.option}
                  aria-selected={major === value}
                  data-active={open && mine === active ? '' : undefined}
                  onClick={() => pick(major)}
                >
                  <span>{major}</span>
                  <svg className={select.check} viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                  </svg>
                </div>
              )
            })}
          </Fragment>
        ))}
      </div>
    </span>
  )
}
