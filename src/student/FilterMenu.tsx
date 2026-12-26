import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Tick } from './parts'
import styles from './student.module.css'

/** The menu's width, the space under its button, and the least it keeps from the window's edge. */
const WIDTH = 264
const GAP = 6
const EDGE = 12

export interface FilterChoice {
  value: string
  label: ReactNode
}

/**
 * One filter in the row over the results: a button that opens a list to tick. Ticking works at once
 * and leaves it open, so several go in one visit. A native popover, so a press elsewhere or Escape
 * closes it, opening one closes the last, and nothing around it can clip it.
 */
export function FilterMenu({ label, choices, picked, onPick }: { label: string; choices: readonly FilterChoice[]; picked: string[]; onPick: (picked: string[]) => void }) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  const place = () => {
    if (!button.current || !menu.current) return
    const rect = button.current.getBoundingClientRect()
    const { clientWidth, clientHeight } = document.documentElement
    const below = clientHeight - rect.bottom - GAP - EDGE
    const above = rect.top - GAP - EDGE
    const up = below < 200 && above > below
    Object.assign(menu.current.style, {
      left: `${Math.max(EDGE, Math.min(rect.left, clientWidth - WIDTH - EDGE))}px`,
      top: up ? 'auto' : `${rect.bottom + GAP}px`,
      bottom: up ? `${clientHeight - rect.top + GAP}px` : 'auto',
      width: `${WIDTH}px`,
      maxHeight: `${Math.min(420, up ? above : below)}px`,
    })
  }

  // It stands over the page, so it follows its button when the page moves under it.
  useEffect(() => {
    const follow = () => menu.current?.matches(':popover-open') && place()
    window.addEventListener('resize', follow)
    window.addEventListener('scroll', follow, { capture: true, passive: true })
    return () => {
      window.removeEventListener('resize', follow)
      window.removeEventListener('scroll', follow, { capture: true })
    }
  }, [])

  return (
    <>
      <button ref={button} type="button" className={styles.tool} popoverTarget={id} data-on={picked.length > 0 || undefined}>
        {label}
        {picked.length > 0 && <span className={styles.picked}>{picked.length}</span>}
        <svg className={styles.chevron} viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="group"
        aria-label={label}
        className={styles.filterMenu}
        onBeforeToggle={(event) => event.newState === 'open' && place()}
      >
        {choices.map(({ value, label: name }) => (
          <Tick key={value} label={name} on={picked.includes(value)} onChange={(on) => onPick(on ? [...picked, value] : picked.filter((item) => item !== value))} />
        ))}
      </div>
    </>
  )
}
