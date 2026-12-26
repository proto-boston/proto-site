import { useId, useRef, type ReactNode } from 'react'
import { Tick } from './parts'
import styles from './student.module.css'
import { usePlace } from './usePlace'

/** The menu's width for a list to tick, and for pills. */
const WIDTH = 264
export const PILLS = 460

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
export function FilterMenu({ label, count, width = WIDTH, onToggle, children }: { label: string; count: number; width?: number; onToggle?: (open: boolean) => void; children: ReactNode }) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  // Under the button unless it would be cut short there and has more room over it.
  const place = usePlace(button, menu, { width, least: width > WIDTH ? 380 : 200, most: 560 })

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
        data-wide={width === PILLS || undefined}
        onBeforeToggle={(event) => event.newState === 'open' && place()}
        onToggle={(event) => onToggle?.(event.newState === 'open')}
      >
        {children}
      </div>
    </>
  )
}
