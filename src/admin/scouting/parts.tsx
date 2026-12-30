import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { Meter } from '../../../shared/scouting'
import ui from '../admin.module.css'
import { Field, type ControlProps } from '../components/Field'
import { FormDialog } from '../components/FormDialog'
import { CloseIcon } from '../components/icons'
import { PersonPicker, type PickedPerson, type PickerSource } from '../components/PersonPicker'
import { SegmentGroup } from '../components/SegmentGroup'
import { useToast } from '../lib/toast'
import { useSave } from './lib'
import styles from './scouting.module.css'
import { type Tone } from './tones'

// Pieces the Scouting pages are built from.

/** A record beside the list it came from. A real modal: focus stays in it, Escape closes it, and focus goes back after. */
export function Drawer({ title, kicker, onClose, children }: { title: string; kicker?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={styles.drawer}
      aria-labelledby={id}
      onCancel={(event) => {
        if (event.target !== ref.current) return
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => event.target === ref.current && onClose()}
    >
      <div className={styles.drawerInner}>
        <header className={styles.drawerHead}>
          <div>
            {kicker && <p className={styles.kicker}>{kicker}</p>}
            <h2 id={id}>{title}</h2>
          </div>
          <button type="button" className={`${ui.ghost} ${ui.small}`} aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

export function Panel({ title, actions, children, id }: { title: string; actions?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section className={ui.panelFlush} aria-label={title} id={id}>
      <div className={ui.flushHead}>
        <h3 className={ui.panelTitle}>{title}</h3>
        {actions && <div className={`${styles.actions} ${styles.panelActions}`}>{actions}</div>}
      </div>
      <div className={styles.panelBody}>{children}</div>
    </section>
  )
}

/** Initials beside a name, as the rest of the portal shows people. */
export const Avatar = ({ name }: { name: string }) => <span className={ui.avatar} aria-hidden="true">{name.split(/\s+/).map((word) => word[0]).slice(0, 2).join('').toUpperCase()}</span>

export function Stats({ items }: { items: { label: string; value: ReactNode; note?: ReactNode; share?: number | null }[] }) {
  return (
    <dl className={styles.stats}>
      {items.map((item) => (
        <div key={item.label} className={ui.panel}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
          {item.share !== undefined && item.share !== null && (
            <span className={styles.track} data-done={item.share >= 100 || undefined} aria-hidden="true">
              <span style={{ width: `${Math.min(100, item.share)}%` }} />
            </span>
          )}
          {item.note && <p>{item.note}</p>}
        </div>
      ))}
    </dl>
  )
}

/** The Fit Meter: the number, how much is known, and how far the rest could move it. Never color alone. */
export function FitMeter({ meter, missing, stale, wide, small }: { meter: Meter | null; missing?: string[]; stale?: boolean; wide?: boolean; small?: boolean }) {
  if (!meter) return <span className={ui.dim}>Not assessed</span>
  const words = { high: 'Strong', medium: 'Some', low: 'Limited' }
  const notes = [
    `${meter.coverage}% evidence`,
    ...(wide && meter.coverage < 100 ? [`could be ${meter.low} to ${meter.high}`] : []),
    ...(wide && missing?.length ? [`missing: ${missing.join(', ').toLowerCase()}`] : []),
    ...(meter.olderWeights ? ['older weights'] : []),
    ...(stale ? ['some evidence is over 6 months old'] : []),
  ]
  // In a list: the number and the bar. How much is known only shows when it's not everything.
  if (small) {
    return (
      <div className={`${styles.meter} ${styles.small}`} data-band={meter.band ?? undefined} title={notes.join(' · ')}>
        {meter.score === null ? <span className={ui.dim}>Needs evidence</span> : <><b>{meter.score}</b><span className={styles.track} role="img" aria-label={`Fit ${meter.score} out of 100, ${notes.join(', ')}`}><span style={{ width: `${meter.score}%` }} /></span></>}
      </div>
    )
  }
  return (
    <div className={styles.meter} data-band={meter.band ?? undefined}>
      <span className={styles.meterText}>
        {meter.score === null ? 'Not enough evidence' : <><b>{meter.score}</b>/100 {meter.band && words[meter.band]}</>}
      </span>
      <span className={styles.track} role="img" aria-label={meter.score === null ? 'No score yet' : `Fit ${meter.score} out of 100, from ${meter.coverage}% of the evidence`}>
        {meter.coverage < 100 && <span className={styles.range} style={{ left: `${meter.low}%`, width: `${meter.high - meter.low}%` }} />}
        {meter.score !== null && <span style={{ width: `${meter.score}%` }} />}
      </span>
      <span className={styles.sub}>{notes.join(' · ')}</span>
    </div>
  )
}

export function Tabs<T extends string>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void }) {
  return (
    <SegmentGroup label={label} className={styles.tabs}>
      {options.map(([key, text]) => (
        <button key={key} type="button" className={ui.tab} aria-pressed={key === value} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </SegmentGroup>
  )
}

export function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: readonly (readonly [string, string])[] }) {
  return (
    <select className={`${ui.input} ${styles.pick}`} aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map(([key, text]) => (
        <option key={key} value={key}>
          {text}
        </option>
      ))}
    </select>
  )
}

export function State({ tone, children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`${ui.state} ${styles.state}`} data-kind={tone ?? 'none'}>
      {children}
    </span>
  )
}
export const Problem = ({ children }: { children?: ReactNode }) => (children ? <p className={ui.error} role="alert">{children}</p> : null)
/** `after`: under a table or a row of controls, with room to breathe. */
export const Quiet = ({ children, after }: { children: ReactNode; after?: boolean }) => <p className={after ? `${styles.quiet} ${styles.after}` : styles.quiet}>{children}</p>

// ---- Forms ---------------------------------------------------------------------------------------

export type Values = Record<string, string | number | boolean | null>
export interface FormField {
  key: string
  label: string
  type?: 'text' | 'area' | 'date' | 'datetime-local' | 'number' | 'email' | 'url' | 'check'
  /** Makes it a menu. */
  options?: readonly (readonly [string, string])[]
  hint?: string
  placeholder?: string
  /** Only shown, and only sent, while this is true. */
  when?: (values: Values) => boolean
  /** A control of the form's own (a person picker, say). */
  render?: (control: ControlProps, value: Values[string], set: (value: Values[string]) => void) => ReactNode
}

/** A form in a dialog, from a list of fields. What the Worker says about a field shows under it. */
export function Form({ title, submit, fields, initial = {}, note, done, onSave, onClose }: {
  title: string
  submit: string
  fields: readonly FormField[]
  initial?: Values
  note?: ReactNode
  /** Said in a toast once it's saved. */
  done?: string
  onSave: (values: Values, key: string) => Promise<unknown>
  onClose: () => void
}) {
  const toast = useToast()
  const save = useSave()
  // Only what's been touched is kept, so menus that load late, or fields that come and go, never lose what was typed.
  const [touched, setTouched] = useState<Values>({})
  const values: Values = Object.fromEntries(
    fields.map((field) => [field.key, touched[field.key] ?? initial[field.key] ?? (field.type === 'check' ? false : (field.options?.[0]?.[0] ?? ''))]),
  )
  const shown = fields.filter((field) => !field.when || field.when(values))
  const known = new Set(shown.map((field) => field.key))
  const loose = Object.entries(save.issues).filter(([key]) => !known.has(key)).map(([, text]) => text)
  const set = (key: string) => (value: Values[string]) => setTouched((prev) => ({ ...prev, [key]: value }))
  return (
    <FormDialog
      open
      title={title}
      submitLabel={submit}
      busy={save.busy}
      error={save.error && [save.error, ...loose.filter((text) => text !== save.error)].join(' ')}
      note={note}
      onClose={onClose}
      onSubmit={() =>
        void save.run((key) => onSave(Object.fromEntries(shown.map((field) => [field.key, values[field.key]])), key)).then((ok) => {
          if (!ok) return
          if (done) toast(done)
          onClose()
        })
      }
    >
      {shown.map((field) =>
        field.type === 'check' ? (
          <label key={field.key} className={styles.check}>
            <input type="checkbox" checked={Boolean(values[field.key])} onChange={(event) => set(field.key)(event.target.checked)} />
            <span>
              {field.label}
              {field.hint && <small>{field.hint}</small>}
            </span>
          </label>
        ) : (
          <Field key={field.key} label={field.label} hint={field.hint} error={save.issues[field.key]}>
            {(control) => {
              if (field.render) return field.render(control, values[field.key], set(field.key))
              const common = { ...control, className: ui.input, value: String(values[field.key] ?? ''), onChange: (event: { target: { value: string } }) => set(field.key)(event.target.value) }
              if (field.options) {
                return (
                  <select {...common}>
                    {field.options.map(([key, text]) => (
                      <option key={key} value={key}>
                        {text}
                      </option>
                    ))}
                  </select>
                )
              }
              return field.type === 'area' ? <textarea {...common} rows={4} placeholder={field.placeholder} /> : <input {...common} type={field.type ?? 'text'} placeholder={field.placeholder} />
            }}
          </Field>
        ),
      )}
    </FormDialog>
  )
}

/** A button that saves on press and shows what went wrong beside it. */
export function Act({ children, work, done, primary, disabled, title }: { children: ReactNode; work: (key: string) => Promise<unknown>; done?: string; primary?: boolean; disabled?: boolean; title?: string }) {
  const save = useSave()
  const toast = useToast()
  return (
    <>
      <button type="button" className={`${primary ? ui.primary : ui.button} ${ui.small}`} disabled={save.busy || disabled} title={title} onClick={() => void save.run(work).then((ok) => ok && done && toast(done))}>
        {children}
      </button>
      <Problem>{save.error}</Problem>
    </>
  )
}

/** Search People and pick someone. Hands back who, or null when it's cleared. */
export function Chooser({ control, onPick, source, initial = null }: { control: object; onPick: (person: PickedPerson | null) => void; source?: PickerSource; initial?: PickedPerson | null }) {
  const [person, setPerson] = useState<PickedPerson | null>(initial)
  return <PersonPicker {...control} source={source} value={person} onChange={(next) => { setPerson(next); onPick(next) }} />
}
