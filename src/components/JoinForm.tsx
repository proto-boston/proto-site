import { useId, useState, type FormEvent, type InputHTMLAttributes, type KeyboardEvent } from 'react'
import { TRACKS as WAYS } from '../content/home'
import { JOIN_FORM } from '../content/join'
import type { Hue } from '../content/types'
import { api } from '../lib/api'
import { FIELDS, SKILLS, TRACKS, YEARS } from '../../shared/constants'
import { FieldIssue, Form } from './Form'
import { PrivacyNote } from './PrivacyNote'
import styles from './JoinForm.module.css'
import { NOTHING, sameAnswers, type Answers } from '../lib/joinAnswers'

/** A year as one word on its row: "First year" is First, "Grad student" Grad; "Not a student" stays whole. */
const yearWord = (year: string) => year.replace(/^(\S+) (year|student)$/, '$1')

interface Choice {
  value: string
  word: string
  hue?: Hue
}

const YEAR_CHOICES: readonly Choice[] = YEARS.map((year) => ({ value: year, word: yearWord(year) }))
/** Each track in the colour the landing gives it; "Not sure yet" stays white. */
const TRACK_CHOICES: readonly Choice[] = TRACKS.map((track) => ({
  value: track,
  word: track,
  hue: WAYS.find((way) => way.name === track)?.hue,
}))
const SKILL_CHOICES: readonly Choice[] = SKILLS.map((skill) => ({ value: skill, word: skill }))
const FIELD_CHOICES: readonly Choice[] = FIELDS.map((field) => ({ value: field, word: field }))

/** A long answer stays one paragraph, as a line of text does: Enter sends the form, pasted breaks become spaces. */
const oneParagraph = {
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    event.currentTarget.form?.requestSubmit()
  },
  onInput: (event: FormEvent<HTMLTextAreaElement>) => {
    const area = event.currentTarget
    if (!/[\r\n]/.test(area.value)) return
    const caret = area.selectionStart
    area.value = area.value.replace(/\r\n|[\r\n]/g, ' ')
    area.setSelectionRange(caret, caret)
  },
}

interface TextRowProps {
  name: string
  label: string
  placeholder: string
  note?: string
  maxLength: number
  /** The answer may run past a line: the row grows with it. */
  grows?: boolean
  /** Half a row, beside the next: for short answers that go together, like name and email. */
  pair?: boolean
  defaultValue?: string
}

/**
 * A row to type in: its label, and the answer large on the row's own hairline, with a line under it
 * for an optional row to say so.
 */
function TextRow({ name, label, note, grows, pair, ...input }: TextRowProps & Omit<InputHTMLAttributes<HTMLInputElement>, keyof TextRowProps>) {
  const id = useId()
  return (
    <FieldIssue name={name}>
      {(issue, issueId) => {
        const control = {
          id,
          name,
          className: styles.input,
          'aria-invalid': issue ? true : undefined,
          'aria-describedby': [issue && issueId, note && `${id}-note`].filter(Boolean).join(' ') || undefined,
        }
        return (
          <div className={pair ? `${styles.row} ${styles.pair}` : styles.row}>
            <label className={styles.label} htmlFor={id}>
              {label}
            </label>
            {grows ? (
              <textarea
                {...control}
                {...oneParagraph}
                rows={1}
                placeholder={input.placeholder}
                maxLength={input.maxLength}
                defaultValue={input.defaultValue}
              />
            ) : (
              <input {...control} {...input} />
            )}
            {note && (
              <span id={`${id}-note`} className={styles.note}>
                {note}
              </span>
            )}
            {issue && (
              <span id={issueId} className={styles.issue}>
                {issue}
              </span>
            )}
          </div>
        )
      }}
    </FieldIssue>
  )
}

/**
 * A row to pick from: the choices as words along the row, the one picked lit and underlined (in its
 * own colour if it has one), with room under them for a line about it. Radios underneath, so the
 * keyboard and the form's own checks work as they do anywhere.
 */
function ChoiceRow({
  name,
  label,
  choices,
  note,
}: {
  name: string
  label: string
  choices: readonly Choice[]
  /** A line under the choices. Pass an empty string to keep its room while there's nothing to say. */
  note?: string
}) {
  const labelId = useId()
  return (
    <FieldIssue name={name}>
      {(issue, issueId) => (
        <div
          className={styles.row}
          role="radiogroup"
          aria-labelledby={labelId}
          aria-required="true"
          aria-invalid={issue ? true : undefined}
          aria-describedby={issue ? issueId : undefined}
        >
          <span id={labelId} className={styles.label}>
            {label}
          </span>
          <span className={styles.choices}>
            {choices.map((choice) => (
              <label key={choice.value} className={styles.choice} data-hue={choice.hue}>
                <input type="radio" name={name} value={choice.value} required />
                <span>{choice.word}</span>
              </label>
            ))}
          </span>
          {note !== undefined && (
            <span className={styles.note} aria-live="polite">
              {note}
            </span>
          )}
          {issue && (
            <span id={issueId} className={styles.issue}>
              {issue}
            </span>
          )}
        </div>
      )}
    </FieldIssue>
  )
}


/**
 * The sign-up, as the join page and the about page both have it: ruled rows, an answer large on
 * each, the short ones (name and email) side by side, and words to pick for the rest. `onAnswers`
 * hears what's been answered as it changes (the join page's picture builds with it); `onSent` gets
 * the first name once it's in. `idea` starts the last answer off.
 */
export function JoinForm({
  onSent,
  onAnswers,
  idea,
  className,
}: {
  onSent: (firstName: string) => void
  onAnswers?: (answers: Answers) => void
  idea?: string
  className?: string
}) {
  const [answers, setAnswers] = useState<Answers>(NOTHING)

  // What's been answered so far, read off the form as it changes (typing, picking, autofill).
  const read = (event: FormEvent<HTMLDivElement>) => {
    const form = event.currentTarget.querySelector('form')
    if (!form) return
    const data = new FormData(form)
    const text = (key: string) => String(data.get(key) ?? '').trim()
    const email = form.elements.namedItem('email')
    const next: Answers = {
      name: text('name') !== '',
      email: text('email') !== '' && email instanceof HTMLInputElement && email.validity.valid,
      field: text('field') !== '',
      year: text('year') !== '',
      track: text('track'),
      skill: text('skill') !== '',
    }
    onAnswers?.(next)
    setAnswers((was) => (sameAnswers(was, next) ? was : next))
  }

  // Under the tracks: what the one picked is for, in the landing's words.
  const way = WAYS.find((track) => track.name === answers.track)
  const trackNote = way ? way.tag : answers.track ? JOIN_FORM.notSure : ''

  return (
    <div className={className} onInput={read} onChange={read}>
    <Form
      className={styles.fields}
      submitLabel={JOIN_FORM.submit}
      turnstile="join"
      onSubmit={async (values) => {
        await api<{ ok: true }>('/join', { body: values })
        onSent((values.name ?? '').trim().split(/\s+/)[0] ?? '')
      }}
      actions={<PrivacyNote text={JOIN_FORM.privacy} className={styles.privacy} />}
    >
      <TextRow
        name="name"
        label={JOIN_FORM.name.label}
        placeholder={JOIN_FORM.name.placeholder}
        autoComplete="name"
        pair
        maxLength={80}
        required
      />
      <TextRow
        name="email"
        label={JOIN_FORM.email.label}
        placeholder={JOIN_FORM.email.placeholder}
        type="email"
        autoComplete="email"
        pair
        autoCapitalize="none"
        spellCheck={false}
        maxLength={254}
        required
      />
      <TextRow
        name="school"
        label={JOIN_FORM.school.label}
        placeholder={JOIN_FORM.school.placeholder}
        note={JOIN_FORM.school.note}
        autoComplete="organization"
        maxLength={120}
      />
      <ChoiceRow name="field" label={JOIN_FORM.field} choices={FIELD_CHOICES} />
      <ChoiceRow name="year" label={JOIN_FORM.year} choices={YEAR_CHOICES} />
      <ChoiceRow name="track" label={JOIN_FORM.track} choices={TRACK_CHOICES} note={trackNote} />
      <ChoiceRow name="skill" label={JOIN_FORM.skill} choices={SKILL_CHOICES} />
      <TextRow
        name="building"
        label={JOIN_FORM.building.label}
        placeholder={JOIN_FORM.building.placeholder}
        note={JOIN_FORM.building.note}
        grows
        defaultValue={idea || undefined}
        maxLength={500}
      />
    </Form>
    </div>
  )
}
