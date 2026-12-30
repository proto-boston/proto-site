import { useState } from 'react'
import { APPROVERS, METRIC_LABELS, METRICS, OPPORTUNITY_TYPE_LABELS, OPPORTUNITY_TYPES, PERMISSION_KEYS, PERMISSION_ROLES, PERMISSIONS, type AccessReview, type Metric, type RetentionView, type ScoutingSettings } from '../../../shared/scouting'
import ui from '../admin.module.css'
import { useToast } from '../lib/toast'
import { dayText, send, useMe, useSave, useScouting } from './lib'
import { Act, Drawer, Panel, Pick, Problem, Quiet } from './parts'
import styles from './scouting.module.css'

// What leadership can change without a deploy. Who may do and approve what is a president's to set.

const ROLE_NAMES = { scout: 'Any scout', head: 'Head of Scouting', admin: 'Presidents and admins' }
const APPROVER_NAMES = { head: 'Head of Scouting', partnerships: 'Partnerships', community: 'Community', fund: 'Fund', scouting: 'Wins area' }

export function SettingsButton({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={ui.button} onClick={() => setOpen(true)}>Settings</button>
      {open && <Settings onSaved={onSaved} onClose={() => setOpen(false)} />}
    </>
  )
}

function Settings({ onSaved, onClose }: { onSaved: () => void; onClose: () => void }) {
  const { data, error, reload } = useScouting<{ settings: ScoutingSettings; versions: Record<string, number> }>('/settings')
  return (
    <Drawer title="Scouting settings" onClose={onClose}>
      <Problem>{error?.message}</Problem>
      {data && <Editor key={JSON.stringify(data.versions)} settings={data.settings} versions={data.versions} reload={() => { reload(); onSaved() }} />}
    </Drawer>
  )
}

function Editor({ settings, versions, reload }: { settings: ScoutingSettings; versions: Record<string, number>; reload: () => void }) {
  const { me } = useMe()
  const admin = me.role === 'admin'
  const [general, setGeneral] = useState(settings.general)
  const [permissions, setPermissions] = useState(settings.permissions)
  const [policy, setPolicy] = useState(settings.opportunities)
  const [reports, setReports] = useState(settings.reports)
  const toggle = (metric: Metric) => setGeneral({ ...general, dashboardMetrics: general.dashboardMetrics.includes(metric) ? general.dashboardMetrics.filter((entry) => entry !== metric) : [...general.dashboardMetrics, metric] })
  return (
    <>
      <Panel title="Dashboard cards" actions={<SaveSetting name="general" value={general} version={versions.general} reload={reload} />}>
        <Quiet>Up to four show at the top.</Quiet>
        {METRICS.map((metric) => <label key={metric} className={styles.check}><input type="checkbox" checked={general.dashboardMetrics.includes(metric)} onChange={() => toggle(metric)} /><span>{METRIC_LABELS[metric]}</span></label>)}
        <div className={styles.controls}>
          <label>New prospects start as<Pick label="New prospects start as" value={general.prospectVisibility} onChange={(value) => setGeneral({ ...general, prospectVisibility: value as 'team' | 'restricted' })} options={[['team', 'Visible to the team'], ['restricted', 'Restricted']]} /></label>
        </div>
        <Quiet>A builder counts as engaged once any of these is reached. 0 leaves one out. It’s a suggestion on their record, never an automatic change.</Quiet>
        <div className={styles.controls}>
          {(Object.keys(general.engaged) as (keyof typeof general.engaged)[]).map((key) => <label key={key}>{{ attendances: 'Events attended', collaborations: 'Collaborations', connections: 'Connections', content: 'Published features' }[key]}<input className={ui.input} type="number" min={0} max={20} value={general.engaged[key]} onChange={(event) => setGeneral({ ...general, engaged: { ...general.engaged, [key]: Number(event.target.value) } })} /></label>)}
        </div>
      </Panel>
      <Panel title="Report emails" actions={admin && <SaveSetting name="reports" value={reports} version={versions.reports} reload={reload} />}>
        <div className={styles.controls}><label>Most to send in a day<input className={ui.input} type="number" min={1} max={80} disabled={!admin} value={reports.dailyEmails} onChange={(event) => setReports({ dailyEmails: Number(event.target.value) })} /></label></div>
        <Quiet>Proto’s email service sends 100 a day for everything: invites, asks and list emails too. Reports past this limit go the next day.</Quiet>
      </Panel>
      {admin && <Retention settings={settings.retention} version={versions.retention} reload={reload} />}
      {admin && <AccessPanel />}
      <Panel title="Opportunity reviews" actions={admin && <SaveSetting name="opportunities" value={policy} version={versions.opportunities} reload={reload} />}>
        {!admin && <Quiet>A president or admin changes these.</Quiet>}
        {OPPORTUNITY_TYPES.map((type) => (
          <fieldset key={type} className={styles.note} disabled={!admin} style={{ border: 0, margin: 0 }}>
            <label className={styles.check}><input type="checkbox" checked={policy[type].review} onChange={(event) => setPolicy({ ...policy, [type]: { ...policy[type], review: event.target.checked } })} /><span>{OPPORTUNITY_TYPE_LABELS[type]} needs a review</span></label>
            {policy[type].review && <div className={styles.actions}>{APPROVERS.map((approver) => <label key={approver} className={styles.check}><input type="checkbox" checked={policy[type].approvers.includes(approver)} onChange={(event) => setPolicy({ ...policy, [type]: { ...policy[type], approvers: event.target.checked ? [...policy[type].approvers, approver] : policy[type].approvers.filter((entry) => entry !== approver) } })} /><span>{APPROVER_NAMES[approver]}</span></label>)}</div>}
          </fieldset>
        ))}
        <Quiet>Presidents and admins can always review. Nobody approves their own.</Quiet>
      </Panel>
      <Panel title="Who can do what" actions={admin && <SaveSetting name="permissions" value={permissions} version={versions.permissions} reload={reload} />}>
        {PERMISSION_KEYS.map((key) => (
          <div key={key} className={styles.head}>
            <span className={styles.grow}>{PERMISSIONS[key].label}</span>
            {admin ? <Pick label={PERMISSIONS[key].label} value={permissions[key]} onChange={(value) => setPermissions({ ...permissions, [key]: value as (typeof PERMISSION_ROLES)[number] })} options={PERMISSION_ROLES.map((role) => [role, ROLE_NAMES[role]])} /> : <span className={ui.dim}>{ROLE_NAMES[permissions[key]]}</span>}
          </div>
        ))}
      </Panel>
    </>
  )
}

function Retention({ settings, version, reload }: { settings: ScoutingSettings['retention']; version?: number; reload: () => void }) {
  const { data, reload: recount } = useScouting<{ item: RetentionView }>('/retention')
  const [value, setValue] = useState(settings)
  const due = data?.item.due
  const total = due ? due.archived + due.notes + due.events : 0
  const clear = async () => {
    // A little each time, so no one request does too much. Stops if a round clears nothing.
    for (let left = total; left > 0; ) {
      const { item } = await send<{ item: RetentionView }>('POST', '/retention/clear', {})
      const next = item.due.archived + item.due.notes + item.due.events
      if (next >= left) break
      left = next
    }
    recount()
  }
  const [sure, setSure] = useState(false)
  return (
    <Panel title="How long things are kept" actions={<SaveSetting name="retention" value={value} version={version} reload={reload} />}>
      <div className={styles.controls}>
        {([['checkinMonths', 'Who came to each event'], ['archivedMonths', 'Archived people'], ['notesMonths', 'Conversations and notes']] as const).map(([key, label]) => <label key={key}>{label}, in months<input className={ui.input} type="number" min={0} max={120} value={value[key]} onChange={(event) => setValue({ ...value, [key]: Number(event.target.value) })} /></label>)}
      </div>
      <Quiet>0 keeps them until someone deletes them. An event’s totals always stay, with nobody in them. Closing a record archives it; it isn’t deleted.</Quiet>
      <label className={styles.check}><input type="checkbox" checked={value.automatic} onChange={(event) => setValue({ ...value, automatic: event.target.checked })} /><span>Clear what’s past its time automatically<small>A little each night. Off, nothing goes until an admin clears it here.</small></span></label>
      {due && <Quiet>Past its time by the saved settings: {due.events} {due.events === 1 ? 'event' : 'events'}, {due.archived} archived, {due.notes} conversations or notes.</Quiet>}
      {total > 0 && (sure ? <div className={styles.actions}><Act done="Cleared" work={() => clear().then(() => setSure(false))}>Clear {total} for good</Act><button type="button" className={`${ui.ghost} ${ui.small}`} onClick={() => setSure(false)}>Keep them</button></div> : <div className={styles.actions}><button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setSure(true)}>Clear them now</button></div>)}
    </Panel>
  )
}

/** Who can open what and why, and the changes worth a second look. */
function AccessPanel() {
  const [open, setOpen] = useState(false)
  const { data, error } = useScouting<{ item: AccessReview }>(open ? '/access-review' : null)
  return (
    <Panel title="Who can get in" actions={<button type="button" className={`${ui.button} ${ui.small}`} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Check'}</button>}>
      <Quiet>Everyone with portal access, what Scouting shows them and why. Change it on the Access and Roles pages.</Quiet>
      <Problem>{error?.message}</Problem>
      {open && data && (
        <>
          <ul className={styles.rows}>{data.item.people.map((row) => (
            <li key={row.person.email}>
              <span className={styles.grow}>{row.person.name}<span className={styles.sub}>{[row.why.join(', ') || 'Portal access only', row.lastSeen ? `last here ${dayText(row.lastSeen)}` : 'hasn’t signed in lately'].join(' · ')}</span>{row.can.length > 0 && <span className={styles.sub}>Can: {row.can.join('; ').toLowerCase()}</span>}</span>
              <span className={ui.dim}>{row.sees}</span>
            </li>
          ))}</ul>
          <h4 className={ui.panelTitle} style={{ marginTop: 16 }}>Recent changes to check</h4>
          {data.item.changes.length === 0 && <Quiet>None yet.</Quiet>}
          <ul className={styles.rows}>{data.item.changes.map((row) => <li key={row.id}><span className={styles.grow}>{row.text}<span className={styles.sub}>{row.by.name}, {dayText(row.at)}</span></span></li>)}</ul>
        </>
      )}
    </Panel>
  )
}

function SaveSetting({ name, value, version, reload }: { name: string; value: unknown; version?: number; reload: () => void }) {
  const save = useSave()
  const toast = useToast()
  return (
    <>
      <button type="button" className={`${ui.primary} ${ui.small}`} disabled={save.busy} onClick={() => void save.run((key) => send('PUT', `/settings/${name}`, { version: version ?? 0, value }, key)).then((ok) => { if (ok) { toast('Saved'); reload() } })}>Save</button>
      <Problem>{save.error && [save.error, ...Object.values(save.issues)].join(' ')}</Problem>
    </>
  )
}
