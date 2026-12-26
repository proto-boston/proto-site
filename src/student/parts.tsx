// Small pieces the student home's pages share.

import { useId, useState, type ReactNode } from 'react'
import { Field, FieldIssue } from '../components/Form'
import ui from '../components/ui.module.css'
import { COUNT, DIRECTORY, GOAL_COPY, TEAM } from '../content/studentHome'
import type { Person } from '../../shared/home'
import { GOALS, type Goal } from '../../shared/match'
import { CheckIcon, ClockIcon, FlameIcon, PersonIcon } from './icons'
import styles from './student.module.css'

const initials = (name: string) => {
  const words = name.trim().split(/\s+/)
  return ((words[0]?.[0] ?? '') + (words.length > 1 ? (words.at(-1)?.[0] ?? '') : '')).toUpperCase()
}

/** Someone's Google photo if they show it, or their initials. The name is always beside it. */
export function Avatar({ name, photo }: { name: string; photo: string | null }) {
  const [gone, setGone] = useState<string | null>(null)
  return (
    <span className={styles.avatar} aria-hidden="true">
      {photo && gone !== photo ? <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setGone(photo)} /> : initials(name)}
    </span>
  )
}

const Flames = ({ goal }: { goal: Goal }) => GOALS.map((item, index) => <FlameIcon key={item} out={index > GOALS.indexOf(goal)} />)

/** A pace to pick in the filters: its name, with its flames at the edge. */
export const PaceChoice = ({ goal }: { goal: Goal }) => (
  <>
    {GOAL_COPY[goal].label}
    <span className={styles.pace} data-hue={GOAL_COPY[goal].hue} aria-hidden="true">
      <Flames goal={goal} />
    </span>
  </>
)

/** A number of spots left to pick in the filters, with a hollow person for each, as "Team:" draws them. */
export const SpotsChoice = ({ count }: { count: number }) => (
  <>
    {DIRECTORY.spots(count)}
    <span className={styles.spots} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <PersonIcon key={index} hollow />
      ))}
    </span>
  </>
)

/** How hard someone's going, as one to three flames. The colour is the palette's own scale: learning
    is its small end, winning its big one. */
export function Pace({ goal, label }: { goal: Goal; label?: boolean }) {
  const { hue, short } = GOAL_COPY[goal]
  return (
    <span className={styles.pace} data-hue={hue} title={short}>
      <Flames goal={goal} />
      <span className={label ? undefined : ui.srOnly}>{short}</span>
    </span>
  )
}

/** A team as people: one for each member, a hollow one for each place still open. */
export function TeamMark({ size, goal }: { size: number; goal: number }) {
  return (
    <span className={styles.teamMark}>
      {TEAM.mark}
      <span aria-hidden="true">
        {Array.from({ length: Math.max(size, goal) }, (_, index) => (
          <PersonIcon key={index} hollow={index >= size} />
        ))}
      </span>
      <span className={ui.srOnly}>{TEAM.markText(size, goal)}</span>
    </span>
  )
}

/**
 * Where someone stands, in the corner of their picture: how many people they're after, or that
 * you've asked them, they've asked you, or you're on a team. `long` says it in words too.
 */
export function Badge({ person, long }: { person: Pick<Person, 'standing' | 'room'>; long?: boolean }) {
  const { state } = person.standing
  const kind = state === 'teammate' || state === 'sent' || state === 'received' ? state : person.room > 0 ? 'open' : 'closed'
  const words = kind === 'open' || kind === 'closed' ? DIRECTORY.badge.looking : DIRECTORY.badge[kind]
  const icon = { teammate: <CheckIcon />, sent: <ClockIcon />, received: <PersonIcon />, open: <PersonIcon />, closed: <PersonIcon /> }[kind]
  const counted = kind === 'open' || kind === 'closed'
  return (
    <span className={styles.badge} data-kind={kind}>
      <span className={long || kind === 'received' ? undefined : ui.srOnly}>{words}</span>
      {counted && person.room}
      {icon}
      {!counted && kind !== 'received' && !long && <PersonIcon />}
    </span>
  )
}

/** Someone's picture, square and whole width, or their initials on the colour of their goal (without one, the page's). */
export function Tile({ name, photo, goal, children }: { name: string; photo: string | null; goal?: Goal; children?: ReactNode }) {
  const [gone, setGone] = useState<string | null>(null)
  return (
    <div className={styles.tile} data-hue={goal && GOAL_COPY[goal].hue}>
      {photo && gone !== photo ? (
        <img src={photo.replace(/=s\d+-c$/, '=s400-c')} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setGone(photo)} />
      ) : (
        <span aria-hidden="true">{initials(name)}</span>
      )}
      {children}
    </div>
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
  choices,
  picked,
  onPick,
  single,
  max = Infinity,
  stacked,
}: {
  name: string
  legend: string
  choices: readonly Choice[]
  picked: readonly string[]
  onPick: (picked: string[]) => void
  single?: boolean
  max?: number
  /** Each choice on its own line with its `text`. */
  stacked?: boolean
}) {
  const toggle = (value: string) => {
    if (single) onPick([value])
    else onPick(picked.includes(value) ? picked.filter((item) => item !== value) : [...picked, value])
  }
  return (
    <FieldIssue name={name}>
      {(issue, issueId) => (
        <fieldset className={styles.choices} aria-describedby={issue ? issueId : undefined}>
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
        </fieldset>
      )}
    </FieldIssue>
  )
}

/** How much of an answer's room is used, beside it. Amber once there's little left. */
export function Count({ id, length, max }: { id: string; length: number; max: number }) {
  return (
    <span id={id} className={styles.count} data-near={length >= max * 0.9 || undefined}>
      <span aria-hidden="true">
        {length}/{max}
      </span>
      <span className={ui.srOnly}>{COUNT(length, max)}</span>
    </span>
  )
}

/** A field for a few lines, with its count level with its label. */
export function LongAnswer({ label, name, max, value = '' }: { label: string; name: string; max: number; value?: string }) {
  const id = useId()
  const [length, setLength] = useState(value.length)
  return (
    <div className={styles.counted}>
      <Field label={label} wide>
        <textarea className={styles.box} name={name} rows={2} maxLength={max} defaultValue={value} aria-describedby={id} onInput={(event) => setLength(event.currentTarget.value.length)} />
      </Field>
      <Count id={id} length={length} max={max} />
    </div>
  )
}

/** One thing that's on or off. */
export function Tick({ label, on, onChange, disabled }: { label: ReactNode; on: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <label className={styles.tick}>
      <input type="checkbox" checked={on} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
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
