// Small pieces the student home's pages share.

import { useId, useState, type ReactNode } from 'react'
import { FieldIssue } from '../components/Form'
import ui from '../components/ui.module.css'
import { GOAL_COPY } from '../content/studentHome'
import type { Goal } from '../../shared/match'
import styles from './student.module.css'

const initials = (name: string) => {
  const words = name.trim().split(/\s+/)
  return ((words[0]?.[0] ?? '') + (words.length > 1 ? (words.at(-1)?.[0] ?? '') : '')).toUpperCase()
}

/** Someone's Google photo if they show it, or their initials. The name is always beside it. */
export function Avatar({ name, photo, large }: { name: string; photo: string | null; large?: boolean }) {
  const [gone, setGone] = useState<string | null>(null)
  return (
    <span className={styles.avatar} data-large={large || undefined} aria-hidden="true">
      {photo && gone !== photo ? <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setGone(photo)} /> : initials(name)}
    </span>
  )
}

/** How hard someone's going, in the palette's own scale: learning is its small end, winning its big one. */
export function GoalMark({ goal }: { goal: Goal }) {
  return (
    <span className={styles.goal} data-hue={GOAL_COPY[goal].hue}>
      {GOAL_COPY[goal].short}
    </span>
  )
}

/** Facts in a line, told apart by space. */
export function Facts({ items }: { items: (string | false | null | undefined)[] }) {
  return (
    <span className={styles.facts}>
      {items.filter(Boolean).map((item, index) => (
        <span key={index}>{item}</span>
      ))}
    </span>
  )
}

export interface Choice {
  value: string
  label: string
  text?: string
}

/**
 * A row of things to pick, one or several. Real checkboxes and radios under the look, so the
 * keyboard and a screen reader work as they would on any form. At `max` picks the rest are held.
 */
export function Choices({
  name,
  legend,
  hint,
  choices,
  picked,
  onPick,
  single,
  max = Infinity,
  stacked,
}: {
  name: string
  legend: string
  hint?: string
  choices: readonly Choice[]
  picked: readonly string[]
  onPick: (picked: string[]) => void
  single?: boolean
  max?: number
  /** Each choice on its own line with its `text`. */
  stacked?: boolean
}) {
  const hintId = useId()
  const toggle = (value: string) => {
    if (single) onPick([value])
    else onPick(picked.includes(value) ? picked.filter((item) => item !== value) : [...picked, value])
  }
  return (
    <FieldIssue name={name}>
      {(issue, issueId) => (
        <fieldset className={styles.choices} aria-describedby={[issue && issueId, hint && hintId].filter(Boolean).join(' ') || undefined}>
          <legend className={styles.legend}>{legend}</legend>
          <div className={stacked ? styles.stack : styles.chips}>
            {choices.map(({ value, label, text }) => {
              const on = picked.includes(value)
              return (
                <label key={value} className={stacked ? styles.option : styles.chip}>
                  <input
                    className={ui.srOnly}
                    type={single ? 'radio' : 'checkbox'}
                    name={name}
                    value={value}
                    checked={on}
                    disabled={!single && !on && picked.length >= max}
                    onChange={() => toggle(value)}
                  />
                  <span className={stacked ? ui.name : undefined}>{label}</span>
                  {text && <span className={ui.small}>{text}</span>}
                </label>
              )
            })}
          </div>
          {issue && (
            <p id={issueId} className={styles.error}>
              {issue}
            </p>
          )}
          {hint && (
            <p id={hintId} className={ui.small}>
              {hint}
            </p>
          )}
        </fieldset>
      )}
    </FieldIssue>
  )
}

/** One thing that's on or off. */
export function Tick({ label, hint, on, onChange, disabled }: { label: string; hint?: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <label className={styles.tick}>
      <input type="checkbox" checked={on} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <span>
        {label}
        {hint && <span className={ui.small}>{hint}</span>}
      </span>
    </label>
  )
}

/** Something that takes a second yes: says what it does, then does it or doesn't. */
export function Confirm({ label, text, yes, no, busy, onYes }: { label: string; text: string; yes: string; no: string; busy: boolean; onYes: () => void }) {
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <button type="button" className={styles.quiet} onClick={() => setOpen(true)}>
        {label}
      </button>
    )
  }
  return (
    <div className={styles.confirm} role="group" aria-label={label}>
      <p>{text}</p>
      <div className={styles.buttons}>
        <button type="button" className={ui.secondary} disabled={busy} onClick={onYes}>
          {yes}
        </button>
        <button type="button" className={styles.quiet} autoFocus onClick={() => setOpen(false)}>
          {no}
        </button>
      </div>
    </div>
  )
}

/** What went wrong with the last change. */
export function Problem({ children }: { children: ReactNode }) {
  return children ? (
    <p className={styles.error} role="alert">
      {children}
    </p>
  ) : null
}
