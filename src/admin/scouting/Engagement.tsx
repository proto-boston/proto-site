import { useEffect, useMemo, useState } from 'react'
import { FIELDS, readExport, type ColumnMap, type Field } from '../../../shared/checkinFile'
import { ENGAGEMENT_LABELS, ENGAGEMENT_STATUSES, PREVIEW_AT_ONCE, SAVE_AT_ONCE, type CheckinSheet, type Engagement, type ImportResult } from '../../../shared/scouting'
import { Link } from 'react-router'
import ui from '../admin.module.css'
import { EngagementForm } from './forms'
import { personField } from './helpers'
import { dayText, send, useMe, useParams, useSave, useScouting } from './lib'
import { Act, Drawer, Form, Panel, Pick, Problem, Quiet, State, Stats } from './parts'
import styles from './scouting.module.css'
import { engagementTone } from './tones'

// Attendance: who was invited, registered and came, and running an event's check-in.

interface EventOption { id: number; title: string; date: string; checkin: 'none' | 'open' | 'closed' }

export function EngagementList({ team, scout }: { team: boolean; scout: boolean }) {
  const { me } = useMe()
  const { get, set } = useParams()
  const event = get('event')
  const status = get('status')
  const checkin = Number(get('checkin'))
  const events = useScouting<{ items: EventOption[] }>('/events').data?.items ?? []
  const { data, error, reload } = useScouting<{ items: Engagement[]; totals: Record<'reached' | 'awaiting' | 'attended' | 'returning', number> }>(scout ? `/engagement?scope=${team ? 'team' : 'mine'}&event=${event}&status=${status}` : null)
  const [editing, setEditing] = useState<Engagement | 'new' | null>(null)
  return (
    <section aria-label="Attendance and engagement">
      <div className={styles.filters}>
        <Pick label="Event" value={event} onChange={(value) => set({ event: value }, true)} options={[['', 'All events'], ...events.map((item) => [String(item.id), `${item.title}, ${dayText(item.date)}`] as const)]} />
        {scout && <Pick label="Status" value={status} onChange={(value) => set({ status: value }, true)} options={[['', 'All statuses'], ...ENGAGEMENT_STATUSES.map((entry) => [entry, ENGAGEMENT_LABELS[entry]] as const)]} />}
        {me.checkin && <button type="button" className={ui.button} disabled={!event} title={event ? undefined : 'Pick an event first'} onClick={() => set({ checkin: event })}>Event check-in</button>}
        {scout && me.can.record_attendance && <button type="button" className={ui.primary} onClick={() => setEditing('new')}>Record engagement</button>}
      </div>
      <Problem>{error?.message}</Problem>
      {data && (
        <>
          <div style={{ marginBlock: 12 }}><Stats items={[{ label: 'Invited, registered or attended', value: data.totals.reached }, { label: 'Registered, awaiting check-in', value: data.totals.awaiting }, { label: 'Verified attendance', value: data.totals.attended }, { label: 'Returning participants', value: data.totals.returning }]} /></div>
          <div className={ui.panelFlush}>
            {data.items.length === 0 ? <div className={ui.empty}><h2>No engagement records match</h2><p>Record who you invited, or run check-in at an event.</p></div> : (
              <table className={`${ui.table} ${styles.cards}`}>
                <thead><tr><th scope="col">Person</th><th scope="col">Event</th><th scope="col">Status</th><th scope="col">Recorded</th><th scope="col"><span className={ui.srOnly}>Update</span></th></tr></thead>
                <tbody>{data.items.map((item) => (
                  <tr key={item.id}>
                    <td><Link className={ui.rowTitle} to={`?${new URLSearchParams({ list: 'engagement', ...(team && { scope: 'team' }), person: String(item.person?.id) })}`}>{item.person?.name}</Link></td>
                    <td data-label="Event">{item.event.title}<span className={styles.sub}>{dayText(item.event.date)}</span></td>
                    <td data-label="Status"><State tone={engagementTone[item.status]}>{ENGAGEMENT_LABELS[item.status]}</State></td>
                    <td data-label="Recorded">{item.recordedAt ? dayText(item.recordedAt) : <span className={ui.dim}>Not checked in</span>}</td>
                    <td>{item.canEdit && <button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setEditing(item)}>Update<span className={ui.srOnly}> {item.person?.name}</span></button>}</td>
                  </tr>
                ))}</tbody>
              </table>
            )}
          </div>
          <Quiet after>One record per person and event. An RSVP isn’t attendance: that needs a check-in or someone who saw them.</Quiet>
        </>
      )}
      {!scout && <Quiet after>Pick an event, then open its check-in.</Quiet>}
      {editing === 'new' && <EngagementForm onDone={reload} onClose={() => setEditing(null)} />}
      {editing && editing !== 'new' && <EngagementForm person={editing.person!} eventId={editing.event.id} current={editing} onDone={reload} onClose={() => setEditing(null)} />}
      {checkin > 0 && me.checkin && <Checkin id={checkin} onClose={() => { set({ checkin: null }); reload() }} />}
    </section>
  )
}

function Checkin({ id, onClose }: { id: number; onClose: () => void }) {
  const { me } = useMe()
  const manager = me.can.manage_checkin || me.role !== 'scout'
  const { data, error, reload } = useScouting<{ item: CheckinSheet }>(`/events/${id}/checkin`)
  const [dialog, setDialog] = useState<'settings' | 'walk-in' | 'import' | null>(null)
  const [naming, setNaming] = useState<{ path: string; name: string; body: object } | null>(null)
  if (!data) return <Drawer title={error ? 'Check-in' : 'Loading…'} onClose={onClose}>{error && <Quiet>{error.message}</Quiet>}</Drawer>
  const sheet = data.item
  const path = `/events/${id}`
  const put = (change: object) => (key: string) => send('PUT', `${path}/checkin`, { ...(sheet.opened && { version: sheet.version }), formUrl: sheet.formUrl, headcount: sheet.headcount, helpers: sheet.helpers, closed: sheet.closed, ...change }, key).then(reload)
  const { totals } = sheet
  return (
    <Drawer title={sheet.event.title} kicker={`Check-in, ${dayText(sheet.event.date)}`} onClose={onClose}>
      {!sheet.opened ? (
        <Panel title="Check-in isn’t open yet"><Quiet>Opening it gives the event its own code. Then add the Google Form people check in with, or mark them by hand.</Quiet><div className={styles.actions}><Act primary done="Open" work={put({})}>Open check-in</Act></div></Panel>
      ) : (
        <>
          <Stats items={[{ label: 'Registered', value: totals.registered }, { label: 'Attended', value: totals.attended }, { label: 'Not matched to a person', value: totals.unidentified }, { label: 'Came before', value: totals.returning }, ...(sheet.closed ? [{ label: 'No-shows', value: totals.noShow }] : []), ...(sheet.headcount !== null ? [{ label: 'Headcount', value: sheet.headcount }] : [])]} />
          <div className={styles.actions}>
            {!sheet.closed && <button type="button" className={ui.primary} onClick={() => setDialog('walk-in')}>Add someone at the door</button>}
            {manager && <><button type="button" className={ui.button} onClick={() => setDialog('import')}>Import</button><button type="button" className={ui.button} onClick={() => setDialog('settings')}>Form and helpers</button><Act done={sheet.closed ? 'Open again' : 'Closed'} work={put({ closed: !sheet.closed })}>{sheet.closed ? 'Reopen' : 'Close check-in'}</Act></>}
          </div>
          {sheet.clearedAt && <Quiet>Who came was cleared on {dayText(sheet.clearedAt)}, past how long that’s kept. The totals stay.</Quiet>}
          {sheet.closed && !sheet.clearedAt && <Quiet>Closed. Anyone registered who never checked in counts as a no-show.</Quiet>}
          {!sheet.closed && <QrCode url={sheet.formUrl} code={sheet.code} />}
          {sheet.unclear.length > 0 && (
            <Panel title="Needs a person to decide">
              <ul className={styles.rows}>{sheet.unclear.map((row) => (
                <li key={row.id}>
                  <span className={styles.grow}>{row.name || row.email}<span className={styles.sub}>{row.reason}</span></span>
                  <button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setNaming({ path: `${path}/imports/${row.id}`, name: row.name || row.email || '', body: {} })}>Say who it is</button>
                  <Act done="Left out" work={(key) => send('POST', `${path}/imports/${row.id}`, {}, key).then(reload)}>Leave out</Act>
                </li>
              ))}</ul>
            </Panel>
          )}
          <Panel title="Everyone on this event">
            {sheet.rows.length === 0 && <Quiet>Nobody yet.</Quiet>}
            <ul className={styles.rows}>{sheet.rows.map((row) => (
              <li key={row.id}>
                <span className={styles.grow}>{row.person?.name ?? row.unidentified}<span className={styles.sub}>{[row.person ? '' : 'Not matched to a person', row.registered && 'registered', row.evidence].filter(Boolean).join(' · ')}</span></span>
                <State tone={engagementTone[row.status]}>{ENGAGEMENT_LABELS[row.status]}</State>
                {row.unidentified !== null && <><button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setNaming({ path: `${path}/identify`, name: row.unidentified!, body: { rowId: row.id } })}>Match</button><Act done="Added to People" work={(key) => send('POST', `${path}/identify`, { rowId: row.id, addToPeople: true }, key).then(reload)}>Add to People</Act></>}
                {row.person && row.status !== 'attended' && manager && <Act done="Marked" work={(key) => send('POST', '/engagement', { eventId: id, contactId: row.person!.id, status: 'attended', evidence: `Checked in by hand by ${me.email}`, version: row.version }, key).then(reload)}>Here</Act>}
              </li>
            ))}</ul>
          </Panel>
        </>
      )}
      {dialog === 'walk-in' && <Form title="Add someone at the door" submit="Mark here" done="Marked here" initial={{ evidence: 'At the door' }} fields={[{ key: 'name', label: 'Name' }, { key: 'email', label: 'Email', type: 'email', hint: 'If they give one, we match them to People.' }, { key: 'evidence', label: 'How do you know?' }]} onSave={(values, key) => send('POST', `${path}/walk-ins`, values, key).then(reload)} onClose={() => setDialog(null)} />}
      {dialog === 'settings' && <Form title="Form and helpers" submit="Save" done="Saved" initial={{ formUrl: sheet.formUrl, helpers: sheet.helpers.join(', '), headcount: sheet.headcount ?? '' }} fields={[{ key: 'formUrl', label: 'Google Form link', type: 'url', hint: 'This event’s own form. The QR code opens it.' }, { key: 'helpers', label: 'Teammates helping', hint: 'Portal emails, separated by commas. They can run this event’s check-in and see nothing else here.' }, { key: 'headcount', label: 'Headcount', type: 'number', hint: 'Optional: how many you counted in the room.' }]} onSave={(values, key) => put({ formUrl: values.formUrl, headcount: values.headcount === '' ? null : Number(values.headcount), helpers: String(values.helpers).split(',').map((item) => item.trim()).filter(Boolean) })(key)} onClose={() => setDialog(null)} />}
      {dialog === 'import' && <Import path={path} onDone={reload} onClose={() => setDialog(null)} />}
      {naming && <Form title={`Who is ${naming.name}?`} submit="Match" done="Matched" fields={[personField('personKey', 'Person in People')]} onSave={(values, key) => send('POST', naming.path, { ...naming.body, ...values }, key).then(reload)} onClose={() => setNaming(null)} />}
    </Drawer>
  )
}

function QrCode({ url, code }: { url: string; code: string }) {
  const [image, setImage] = useState('')
  useEffect(() => {
    if (!url) return
    let live = true
    void import('qrcode-generator').then(({ default: make }) => {
      const qr = make(0, 'M')
      qr.addData(url)
      qr.make()
      if (live) setImage(qr.createDataURL(8, 0))
    })
    return () => { live = false }
  }, [url])
  return (
    <Panel title="Check-in code">
      {url ? image && <><img className={styles.qr} src={image} alt="QR code that opens this event’s check-in form" /><div className={styles.actions}><a className={ui.button} href={image} download="check-in.gif">Download</a><a className={styles.name} href={url} target="_blank" rel="noreferrer">Open the form</a></div></> : <Quiet>Add this event’s Google Form and its QR code shows here.</Quiet>}
      <Quiet>Event code, for the form’s script: <b>{code}</b></Quiet>
    </Panel>
  )
}

const FIELD_NAMES: Record<Field, string> = { name: 'Name', first: 'First name', last: 'Last name', email: 'Email', at: 'When', status: 'Going or not', id: 'Their ID in the file' }

function Import({ path, onDone, onClose }: { path: string; onDone: () => void; onClose: () => void }) {
  const { me, refresh } = useMe()
  const save = useSave()
  const [source, setSource] = useState<'google_form' | 'luma' | 'site'>('google_form')
  const [csv, setCsv] = useState('')
  const [map, setMap] = useState<ColumnMap>(me.settings.attendance.google_form)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [done, setDone] = useState(0)
  const file = useMemo(() => (source === 'site' || !csv ? null : readExport(csv, source, map)), [csv, source, map])
  const tooMany = (file?.rows.length ?? 0) > 5000
  const ready = source === 'site' || (file !== null && !file.problem && !tooMany)
  const run = (preview: boolean) =>
    save.run(async (key) => {
      let total: ImportResult | null = null
      setDone(0)
      // A few rows at a time. Ones already in are skipped, so stopping partway and starting again is safe.
      const size = preview ? PREVIEW_AT_ONCE : SAVE_AT_ONCE
      for (let start = 0, after: number | null = 0; ; start += size) {
        const { result: next }: { result: ImportResult } = await send('POST', `${path}/import`, { source, preview, ...(source === 'site' ? { after: after ?? 0 } : { rows: file!.rows.slice(start, start + size) }) }, `${key}${start}`)
        total = total ? { ...next, matched: total.matched + next.matched, walkIns: total.walkIns + next.walkIns, unclear: total.unclear + next.unclear, already: total.already + next.already, rows: [...total.rows, ...next.rows] } : next
        after = next.next
        setDone(start + size)
        if (source === 'site' ? after === null : start + size >= file!.rows.length) break
      }
      setResult(total)
      if (preview) return
      if (source !== 'site' && JSON.stringify(map) !== JSON.stringify(me.settings.attendance[source])) {
        await send('PUT', '/attendance/columns', { ...me.settings.attendance, [source]: map })
        refresh()
      }
      onDone()
    })
  const pick = (next: typeof source) => { setSource(next); setResult(null); setCsv(''); if (next !== 'site') setMap(me.settings.attendance[next]) }
  return (
    <Drawer title="Import" kicker="Registrations and check-ins" onClose={onClose}>
      <div className={styles.controls}><label>From<Pick label="From" value={source} onChange={(value) => pick(value as typeof source)} options={[['google_form', 'Check-in form answers (who came)'], ['luma', 'Luma guest list (who registered)'], ['site', 'RSVPs on our site (who registered)']]} /></label></div>
      {source !== 'site' && <label>The CSV file<input key={source} type="file" accept=".csv,text/csv" onChange={(event) => { setResult(null); void event.target.files?.[0]?.text().then(setCsv) }} /></label>}
      <Quiet>{source === 'google_form' ? 'In the form’s sheet: File, Download, CSV.' : source === 'luma' ? 'In Luma: the event’s guest list, Download as CSV. Registering doesn’t mark anyone as attended.' : 'Copies this event’s RSVPs in. They don’t mark anyone as attended.'}</Quiet>
      {file && file.headings.length > 0 && (
        <Panel title="Which column is which">
          <div className={styles.controls}>
            {FIELDS.map((field) => (
              <label key={field}>{FIELD_NAMES[field]}<Pick label={FIELD_NAMES[field]} value={file.columns[field]} onChange={(value) => { setResult(null); setMap({ ...map, [field]: value }) }} options={[['', 'Not in this file'], ...[...new Set(file.headings.filter(Boolean))].map((name) => [name, name] as const)]} /></label>
            ))}
          </div>
          <Quiet>{file.rows.length} {file.rows.length === 1 ? 'row' : 'rows'} to read{file.skipped.length > 0 && `, ${file.skipped.length} left out (${[...new Set(file.skipped.map((row) => row.reason.toLowerCase()))].join(', ')})`}. Your choices are remembered for next time.</Quiet>
        </Panel>
      )}
      <Problem>{file?.problem || (tooMany && 'That’s more than 5,000 rows. Is it the right file?') || save.error}</Problem>
      <div className={styles.actions}><button type="button" className={ui.button} disabled={!ready || save.busy} onClick={() => void run(true)}>Preview</button><button type="button" className={ui.primary} disabled={!result || result.saved || save.busy} onClick={() => void run(false)}>{save.busy ? (file ? `${Math.min(done, file.rows.length)} of ${file.rows.length}` : 'Working…') : 'Import'}</button></div>
      {result && (
        <Panel title={result.saved ? 'Imported' : 'What this would do'}>
          <Stats items={[{ label: 'Matched to people', value: result.matched }, { label: 'Not in People yet', value: result.walkIns }, { label: 'Needs a decision', value: result.unclear }, { label: 'Already in', value: result.already }, { label: 'Left out', value: file?.skipped.length ?? 0 }]} />
          <ul className={styles.rows}>{result.rows.slice(0, 200).map((row, index) => <li key={index}><span className={styles.grow}>{row.name || row.email}<span className={styles.sub}>{row.name && row.email}</span></span><span className={ui.dim}>{row.outcome}</span></li>)}</ul>
        </Panel>
      )}
    </Drawer>
  )
}
