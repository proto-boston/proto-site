import { useState } from 'react'
import { EDITIONS, REPORT_ADDRESS, type ReportKind, type ReportScheduleView } from '../../../shared/scouting'
import ui from '../admin.module.css'
import { FormDialog } from '../components/FormDialog'
import { Field } from '../components/Field'
import { useToast } from '../lib/toast'
import { dayText, send, useMe, useSave, useScouting } from './lib'
import { Act, Drawer, Form, Panel, Quiet, State, Tabs } from './parts'
import styles from './scouting.module.css'

// The digest and the monthly report: when they go, what they'd say now, and what past ones said.

const NAMES: Record<ReportKind, string> = { weekly: 'Weekly digest', monthly: 'Monthly report' }
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const hour = (value: number) => `${value % 12 || 12} ${value < 12 ? 'AM' : 'PM'}`
const RUN: Record<string, string> = { building: 'Being built', sending: 'Sending', sent: 'Sent', partial: 'Some failed', failed: 'Failed', stopped: 'Stopped' }

export function ReportPanel({ schedules, reload }: { schedules: ReportScheduleView[]; reload: () => void }) {
  const { me } = useMe()
  const [open, setOpen] = useState<{ path: string } | null>(null)
  const [editing, setEditing] = useState<ReportScheduleView | null>(null)
  const [correcting, setCorrecting] = useState<number | null>(null)
  return (
    <Panel title="Automated scouting reports">
      <ul className={styles.rows}>
        {schedules.map((item) => (
          <li key={item.kind}>
            <div className={styles.grow}>
              {NAMES[item.kind]}
              <span className={styles.sub}>{item.kind === 'weekly' ? `${DAYS[item.weekday ?? 1]}s` : `Day ${item.monthDay} of the month`} at {hour(item.localHour)}, Boston time · {item.recipientCount} on the list</span>
            </div>
            <State tone={item.enabled ? 'good' : 'none'}>{item.enabled ? 'On' : 'Paused'}</State>
            <button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setOpen({ path: `/reports/preview?kind=${item.kind}` })}>Preview</button>
            {me.can.manage_reports && <button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setEditing(item)}>Delivery settings</button>}
            {me.can.manage_reports && <TestSend kind={item.kind} />}
          </li>
        ))}
        {schedules.flatMap((item) =>
          item.runs.map((run) => (
            <li key={`run${run.id}`}>
              <div className={styles.grow}>
                {NAMES[item.kind]}, {dayText(run.from)} to {dayText(run.to)}{run.revision > 1 && ', corrected'}
                {me.can.manage_reports && <span className={styles.sub}>{[run.delivered && `${run.delivered} accepted by the email service`, run.logged && `${run.logged} logged, not sent (no email key here)`, run.pending && `${run.pending} waiting`, run.failed && `${run.failed} failed`].filter(Boolean).join(' · ') || 'No emails'}</span>}
              </div>
              <State tone={run.status === 'sent' ? 'good' : run.status === 'sending' || run.status === 'building' ? 'next' : run.status === 'stopped' ? 'none' : 'bad'}>{RUN[run.status] ?? run.status}</State>
              <button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setOpen({ path: `/reports/runs/${run.id}?` })}>Read</button>
              {me.can.manage_reports && item.enabled && run.failed > 0 && <Act done="Trying again" work={(key) => send('POST', `/reports/runs/${run.id}/retry`, {}, key).then(reload)}>Retry failed</Act>}
              {me.can.manage_reports && item.enabled && ['sent', 'partial', 'failed'].includes(run.status) && <button type="button" className={`${ui.ghost} ${ui.small}`} onClick={() => setCorrecting(run.id)}>Correct</button>}
            </li>
          )),
        )}
      </ul>
      <Quiet>They go to Proto’s own address unless you change the list. Neither edition names anyone we’ve scouted, and the board’s also leaves small numbers vague.</Quiet>
      {open && <Reader path={open.path} onClose={() => setOpen(null)} />}
      {editing && <Schedule item={editing} onDone={reload} onClose={() => setEditing(null)} />}
      {correcting !== null && <Form title="Send a correction" submit="Send correction" done="On its way" fields={[{ key: 'note', label: 'What changed?', type: 'area' }]} note="Builds the same period again from today’s records and emails it to the list. The first version stays here." onSave={(values, key) => send('POST', `/reports/runs/${correcting}/correct`, values, key).then(reload)} onClose={() => setCorrecting(null)} />}
    </Panel>
  )
}

/** The report as it would look now, to whoever presses it and nobody else. */
function TestSend({ kind }: { kind: ReportKind }) {
  const toast = useToast()
  return <Act work={(key) => send<{ to: string; sent: boolean }>('POST', '/reports/test', { kind, edition: 'scouts' }, key).then((reply) => toast(reply.sent ? `Sent to ${reply.to}` : { text: 'Written, but not sent: this copy of the site has no email key.', tone: 'info' }))}>Send me a test</Act>
}

function Reader({ path, onClose }: { path: string; onClose: () => void }) {
  const { me } = useMe()
  const [edition, setEdition] = useState<'scouts' | 'board'>(me.role === 'board' ? 'board' : 'scouts')
  const { data, error } = useScouting<{ title: string; html: string }>(`${path}&edition=${edition}`)
  return (
    <Drawer title={data?.title ?? 'Report'} kicker={path.includes('preview') ? 'Preview from today’s records. Nothing is sent.' : 'As it was sent'} onClose={onClose}>
      {me.role !== 'board' && <Tabs label="Edition" value={edition} onChange={setEdition} options={[['scouts', 'Scouts’ edition'], ['board', 'Board’s edition']]} />}
      {error && <Quiet>{error.message}</Quiet>}
      {/* The Worker escapes every word of this; the only markup is its own <p> and <br>. */}
      {data && <div className={styles.report} dangerouslySetInnerHTML={{ __html: data.html }} />}
    </Drawer>
  )
}

function Schedule({ item, onDone, onClose }: { item: ReportScheduleView; onDone: () => void; onClose: () => void }) {
  const { me } = useMe()
  const save = useSave()
  const toast = useToast()
  const [values, setValues] = useState(() => ({ enabled: item.enabled, weekday: item.weekday, monthDay: item.monthDay, localHour: item.localHour, nextNote: item.nextNote, recipients: item.recipients.map(({ email, edition }) => ({ email, edition })) }))
  const [email, setEmail] = useState('')
  const set = (change: Partial<typeof values>) => setValues((prev) => ({ ...prev, ...change }))
  const add = () => {
    const clean = email.trim().toLowerCase()
    if (clean && !values.recipients.some((entry) => entry.email === clean)) set({ recipients: [...values.recipients, { email: clean, edition: 'board' }] })
    setEmail('')
  }
  return (
    <FormDialog
      open
      title={NAMES[item.kind]}
      submitLabel="Save settings"
      busy={save.busy}
      error={save.error}
      onClose={onClose}
      note={`${values.recipients.length} ${values.recipients.length === 1 ? 'person gets' : 'people get'} it. Being on the list gives nobody access to any record. Up to ${me.settings.reports.dailyEmails} report emails go out a day; the rest follow the next day.`}
      onSubmit={() => void save.run((key) => send('PUT', `/reports/schedules/${item.kind}`, { ...values, version: item.version }, key)).then((ok) => { if (ok) { toast('Saved'); onDone(); onClose() } })}
    >
      <label className={styles.check}><input type="checkbox" checked={values.enabled} onChange={(event) => set({ enabled: event.target.checked })} /><span>Send it automatically<small>If its time has already passed today, the first one goes next time. Turning it off stops one that’s still going out.</small></span></label>
      {item.kind === 'weekly' ? (
        <Field label="Day">{(control) => <select {...control} className={ui.input} value={values.weekday ?? 1} onChange={(event) => set({ weekday: Number(event.target.value) })}>{DAYS.map((day, index) => <option key={day} value={index}>{day}</option>)}</select>}</Field>
      ) : (
        <Field label="Day of the month">{(control) => <input {...control} className={ui.input} type="number" min={1} max={28} value={values.monthDay ?? 1} onChange={(event) => set({ monthDay: Number(event.target.value) })} />}</Field>
      )}
      <Field label="Time in Boston">{(control) => <select {...control} className={ui.input} value={values.localHour} onChange={(event) => set({ localHour: Number(event.target.value) })}>{Array.from({ length: 24 }, (_, index) => <option key={index} value={index}>{hour(index)}</option>)}</select>}</Field>
      <Field label="A note from leadership" hint="Optional. It goes in the next report only."  error={save.issues.nextNote}>{(control) => <textarea {...control} className={ui.input} rows={3} value={values.nextNote} onChange={(event) => set({ nextNote: event.target.value })} />}</Field>
      <Field label="Add someone by portal email" hint="Board members and hello@proto.boston get the board’s edition. Scouts can get either." error={save.issues.recipients}>
        {(control) => <input {...control} className={ui.input} type="email" value={email} onChange={(event) => setEmail(event.target.value)} onBlur={add} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); add() } }} />}
      </Field>
      <ul className={styles.rows}>
        {values.recipients.map((entry) => (
          <li key={entry.email}>
            <span className={styles.grow}>{entry.email}</span>
            <select className={`${ui.input} ${styles.pick}`} aria-label={`Edition for ${entry.email}`} value={entry.edition} disabled={entry.email === REPORT_ADDRESS} onChange={(event) => set({ recipients: values.recipients.map((other) => (other === entry ? { ...entry, edition: event.target.value as 'scouts' | 'board' } : other)) })}>
              {EDITIONS.map((edition) => <option key={edition} value={edition}>{edition === 'scouts' ? 'Scouts’ edition' : 'Board’s edition'}</option>)}
            </select>
            <button type="button" className={`${ui.ghost} ${ui.small}`} onClick={() => set({ recipients: values.recipients.filter((other) => other !== entry) })}>Remove<span className={ui.srOnly}> {entry.email}</span></button>
          </li>
        ))}
      </ul>
    </FormDialog>
  )
}
