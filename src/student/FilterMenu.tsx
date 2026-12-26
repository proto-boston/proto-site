import { useCallback, useEffect, useId, useRef, type ReactNode } from 'react'
import { Tick } from './parts'
import styles from './student.module.css'

/** The menu's width (`wide` for pills), the space under its button, and the least it keeps from the window's edge. */
const WIDTH = 264
const WIDE = 460
const GAP = 6
const EDGE = 12

export interface FilterChoice {
  value: string
  label: ReactNode
}

/** A list to tick. */
export function Ticks({ choices, picked, onPick }: { choices: readonly FilterChoice[]; picked: string[]; onPick: (picked: string[]) => void }) {
  return choices.map(({ value, label }) => (
    <Tick key={value} label={label} on={picked.includes(value)} onChange={(on) => onPick(on ? [...picked, value] : picked.filter((item) => item !== value))} />
  ))
}

/**
 * One filter in the row over the results: a button that opens its choices. Picking works at once
 * and leaves it open, so several go in one visit. A native popover, so a press elsewhere or Escape
 * closes it, opening one closes the last, and nothing around it can clip it.
 */
export function FilterMenu({ label, count, wide, children }: { label: string; count: number; wide?: boolean; children: ReactNode }) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  const place = useCallback(() => {
    if (!button.current || !menu.current) return
    const rect = button.current.getBoundingClientRect()
    const { clientWidth, clientHeight } = document.documentElement
    const below = clientHeight - rect.bottom - GAP - EDGE
    const above = rect.top - GAP - EDGE
    const width = Math.min(wide ? WIDE : WIDTH, clientWidth - 2 * EDGE)
    // Under the button unless it would be cut short there and has more room over it.
    const up = below < (wide ? 380 : 200) && above > below
    Object.assign(menu.current.style, {
      left: `${Math.max(EDGE, Math.min(rect.left, clientWidth - width - EDGE))}px`,
      top: up ? 'auto' : `${rect.bottom + GAP}px`,
      bottom: up ? `${clientHeight - rect.top + GAP}px` : 'auto',
      width: `${width}px`,
      maxHeight: `${Math.min(560, up ? above : below)}px`,
    })
  }, [wide])

  // It stands over the page, so it follows its button when the page moves under it.
  useEffect(() => {
    const follow = () => menu.current?.matches(':popover-open') && place()
    window.addEventListener('resize', follow)
    window.addEventListener('scroll', follow, { capture: true, passive: true })
    return () => {
      window.removeEventListener('resize', follow)
      window.removeEventListener('scroll', follow, { capture: true })
    }
  }, [place])

  return (
    <>
      <button ref={button} type="button" className={styles.tool} popoverTarget={id} data-on={count > 0 || undefined}>
        {label}
        {count > 0 && <span className={styles.picked}>{count}</span>}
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
        data-wide={wide || undefined}
        onBeforeToggle={(event) => event.newState === 'open' && place()}
      >
        {children}
      </div>
    </>
  )
}
