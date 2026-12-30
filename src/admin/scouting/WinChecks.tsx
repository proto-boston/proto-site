import { useState } from 'react'
import { CONSENT_LABELS, type WinCheck, type WinMark } from '../../../shared/scouting'
import ui from '../admin.module.css'
import { dayText, send, useScouting } from './lib'
import { Act, Form, Panel, Problem, Quiet, State } from './parts'
import styles from './scouting.module.css'
import { consentTone } from './tones'

// On the portal's Wins pages: whether a win has been checked, and what it still needs to go on the site.

/** A small check beside a win someone has verified. Hover it, or tab to it, for what that means. */
export function VerifiedMark({ mark }: { mark?: Omit<WinMark, 'id'> }) {
  if (!mark) return null
  const text = `Verified by ${mark.by.name}, ${dayText(mark.at)}: someone checked it really happened. ${mark.published ? 'Published on the site.' : 'Not published.'}`
  return (
    <span className={styles.verified} role="img" tabIndex={0} aria-label={text} data-tip={text}>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 8.4l2.7 2.7L12 5.6" /></svg>
    </span>
  )
}

export function WinChecks({ id, changed, onSite }: { id: number; changed: boolean; onSite: (published: boolean) => void }) {
  const { data, error, reload } = useScouting<{ item: WinCheck }>(`/wins/${id}`)
  const [dialog, setDialog] = useState<{ kind: 'verify' } | { kind: 'consent'; name: string } | null>(null)
  // Whoever doesn't work on wins sees the tick, and none of this.
  if (error?.status === 403) return null
  if (!data) return <Problem>{error?.message}</Problem>
  const { item } = data
  const save = (method: string, part: string, body: object) => (key: string) =>
    send<{ item: WinCheck }>(method, `/wins/${id}/${part}`, body, key).then((reply) => {
      reload()
      onSite(reply.item.published)
    })
  const approve = (as: 'scout' | 'admin', give: boolean) => save('POST', 'approvals', { version: item.version, as, give })
  const small = `${ui.button} ${ui.small}`
  const steps = [
    { as: 'scout' as const, name: 'A scout’s approval', done: item.scout, can: item.can.scout, verb: 'Approve as a scout' },
    { as: 'admin' as const, name: 'An admin’s final approval', done: item.admin, can: item.can.admin, verb: 'Give final approval' },
  ]
  return (
    <Panel title="Checks">
      <ul className={styles.rows}>
        <li>
          <span className={styles.grow}>
            {item.verified ? 'Verified' : 'Not verified'}
            <VerifiedMark mark={item.verified ? { ...item.verified, published: item.published } : undefined} />
            <span className={styles.sub}>{item.verified ? [`${item.verified.by.name}, ${dayText(item.verified.at)}`, item.verified.evidence].filter(Boolean).join(': ') : 'Whether it really happened. A win can be verified and stay a draft.'}</span>
          </span>
          {item.can.check && !changed && (item.verified ? <Act done="Taken back" work={save('PUT', 'verification', { version: item.version, verified: false })}>Take back</Act> : <button type="button" className={small} onClick={() => setDialog({ kind: 'verify' })}>Verify</button>)}
        </li>
        {item.consents.map((entry) => (
          <li key={entry.name}>
            <span className={styles.grow}>{entry.name}<span className={styles.sub}>{entry.evidence || 'Has to agree to be on the site'}</span></span>
            <State tone={consentTone[entry.status]}>{CONSENT_LABELS[entry.status]}</State>
            <button type="button" className={small} onClick={() => setDialog({ kind: 'consent', name: entry.name })}>Record<span className={ui.srOnly}> consent for {entry.name}</span></button>
          </li>
        ))}
        {item.consents.length === 0 && (
          <li>
            <span className={styles.grow}>Consent<span className={styles.sub}>Nobody is named, so record whoever agreed for the team.</span></span>
            <button type="button" className={small} onClick={() => setDialog({ kind: 'consent', name: '' })}>Record</button>
          </li>
        )}
        {steps.map((step) => (
          <li key={step.as}>
            <span className={styles.grow}>{step.name}<span className={styles.sub}>{step.done ? `${step.done.by.name}, ${dayText(step.done.at)}` : step.as === 'scout' ? 'Any one scout' : 'After everyone’s consent and a scout’s approval, from someone else'}</span></span>
            {step.done ? <State tone="good">Approved</State> : <State>Waiting</State>}
            {!changed && step.can && <Act done="Approved" work={approve(step.as, true)}>{step.verb}</Act>}
            {!changed && step.done && (step.as === 'scout' ? item.can.check : item.can.final) && !item.published && <Act done="Taken back" work={approve(step.as, false)}>Take back</Act>}
          </li>
        ))}
      </ul>
      <Quiet>
        {changed ? 'Save or discard your changes first. Changing what a win says starts its approvals again.' : item.published ? 'It’s on the site. To change what it says, switch Published off first.' : item.ready ? 'Everything’s in. Switch Published on and save when you want it on the site.' : 'It can stay a draft as long as you like. The site only takes it with consent and both approvals.'}
      </Quiet>
      {dialog?.kind === 'verify' && <Form title="Verify this win" submit="Verify" done="Verified" fields={[{ key: 'evidence', label: 'How do you know?', type: 'area', hint: 'A results page, a photo, or who confirmed it.' }]} note="This doesn’t publish it." onSave={(values, key) => save('PUT', 'verification', { version: item.version, verified: true, ...values })(key)} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'consent' && <Form title={dialog.name ? `Consent from ${dialog.name}` : 'Record consent'} submit="Save" done="Saved" initial={{ name: dialog.name, status: 'given' }} fields={[...(dialog.name ? [] : [{ key: 'name', label: 'Who?' }]), { key: 'status', label: 'Their answer', options: [['given', 'Agreed'], ['refused', 'Said no'], ['withdrawn', 'Changed their mind']] as const }, { key: 'evidence', label: 'How did they say so?' }]} note="A no takes it off the site right away." onSave={(values, key) => save('PUT', 'consents', { name: dialog.name, ...values })(key)} onClose={() => setDialog(null)} />}
    </Panel>
  )
}
