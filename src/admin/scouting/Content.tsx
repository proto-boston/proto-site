import { useState } from 'react'
import { Link } from 'react-router'
import { CHANNEL_LABELS, CHANNELS, CONSENT_LABELS, CONSENT_STATUSES, CONTENT_KIND_LABELS, CONTENT_STATUS_LABELS, CONTENT_STATUSES, type ContentRecord, type ContentRow } from '../../../shared/scouting'
import ui from '../admin.module.css'
import { formatTimestamp } from '../lib/format'
import { NewContent } from './ContentForm'
import { send, useMe, useParams, useScouting } from './lib'
import { Act, Drawer, Form, Panel, Pick, Problem, Quiet, State, Stats, Tabs } from './parts'
import { ScoutingPage } from './ScoutingPage'
import styles from './scouting.module.css'
import { consentTone, contentTone } from './tones'

export function Component() {
  return (
    <ScoutingPage needs={(me) => ['scout', 'head', 'admin'].includes(me.role ?? '') || me.reviewer || me.publisher}>
      <Body />
    </ScoutingPage>
  )
}

function Body() {
  const { me } = useMe()
  const { get, set } = useParams()
  // Someone here only to review or publish has nothing of their own to start from.
  const scope = get('scope') || (me.role === 'scout' ? 'mine' : 'team')
  const status = get('status')
  const { data, error, reload } = useScouting<{ items: ContentRow[]; counts: Record<string, number> }>(`/content?scope=${scope}&status=${status}`)
  const [adding, setAdding] = useState<'new' | 'trov' | 'win' | null>(null)
  const open = Number(get('item'))
  return (
    <>
      <div className={styles.top}>
        <Tabs label="Whose" value={scope} onChange={(value) => set({ scope: value })} options={[['mine', 'Mine'], ['team', 'Everyone’s']]} />
        <div className={styles.actions}>
          <button type="button" className={ui.button} onClick={() => setAdding('win')}>Nominate a win</button>
          <button type="button" className={ui.button} onClick={() => setAdding('trov')}>Link Trov artifact</button>
          <button type="button" className={ui.primary} onClick={() => setAdding('new')}>Submit content</button>
        </div>
      </div>
      <Stats items={(['submitted', 'in_review', 'ready'] as const).map((key) => ({ label: CONTENT_STATUS_LABELS[key], value: data?.counts[key] ?? 0 }))} />
      <div className={styles.head}><h2>Content and recognition queue</h2><Pick label="Status" value={status} onChange={(value) => set({ status: value }, true)} options={[['', 'All'], ...CONTENT_STATUSES.map((entry) => [entry, CONTENT_STATUS_LABELS[entry]] as const)]} /></div>
      <Problem>{error?.message}</Problem>
      {data && (
        <div className={ui.panelFlush}>
          {data.items.length === 0 ? <div className={ui.empty}><h2>No submissions here</h2><p>Submit a photo, a video or a win worth sharing.</p></div> : (
            <table className={`${ui.table} ${styles.cards}`}>
              <thead><tr>{['Submission', 'Channel', 'Source', 'Review status', 'Owner'].map((title) => <th key={title} scope="col">{title}</th>)}</tr></thead>
              <tbody>{data.items.map((item) => (
                <tr key={item.id}>
                  <td>{item.canOpen ? <button type="button" className={styles.name} onClick={() => set({ item: item.id })}>{item.title}</button> : item.title}<span className={styles.sub}>{[CONTENT_KIND_LABELS[item.kind], item.related].filter(Boolean).join(' · ')}</span></td>
                  <td data-label="Channel">{CHANNEL_LABELS[item.channel]}</td>
                  <td data-label="Source">{{ trov: 'Trov artifact', file: 'Uploaded file', link: 'Link', none: 'Nothing attached' }[item.source]}{item.source === 'trov' && <span className={styles.sub}>{item.reference}</span>}</td>
                  <td data-label="Status"><State tone={contentTone[item.status]}>{CONTENT_STATUS_LABELS[item.status]}</State></td>
                  <td data-label="Owner">{item.owner.name}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      )}
      <Quiet>Nothing here posts to social media. A publisher posts it, then records it.</Quiet>
      {adding && <NewContent nomination={adding === 'win'} trov={adding === 'trov'} onDone={(item) => { reload(); set({ item: item.id }) }} onClose={() => setAdding(null)} />}
      {open > 0 && <Record key={open} id={open} onClose={() => { set({ item: null }); reload() }} />}
    </>
  )
}

function Record({ id, onClose }: { id: number; onClose: () => void }) {
  const { me } = useMe()
  const { data, error, reload } = useScouting<{ item: ContentRecord }>(`/content/${id}`)
  const [dialog, setDialog] = useState<'edit' | 'approve' | 'request_changes' | 'schedule' | 'publish' | 'consent' | null>(null)
  if (!data) return <Drawer title={error ? 'Not found' : 'Loading…'} onClose={onClose}>{error && <Quiet>This doesn’t exist, or it isn’t yours to open.</Quiet>}</Drawer>
  const item = data.item
  const can = (step: string) => item.steps.includes(step)
  const step = (body: object) => (key: string) => send('POST', `/content/${id}/step`, { version: item.version, ...body }, key).then(reload)
  const close = () => setDialog(null)
  const button = (label: string, to: typeof dialog, primary = false) => <button type="button" className={`${primary ? ui.primary : ui.button} ${ui.small}`} onClick={() => setDialog(to)}>{label}</button>
  return (
    <Drawer title={item.title} kicker={`${CONTENT_KIND_LABELS[item.kind]} · ${CHANNEL_LABELS[item.channel]}`} onClose={onClose}>
      <div className={styles.actions}><State tone={contentTone[item.status]}>{CONTENT_STATUS_LABELS[item.status]}</State><span className={ui.dim}>By {item.owner.name}, version {item.revision}</span></div>
      {item.takedownNeeded && <Problem>Someone withdrew their consent after this went out. Take it down, then withdraw it here.</Problem>}
      <Panel title="Submission" actions={item.canEdit && item.status !== 'in_review' && button('Edit', 'edit')}>
        <p className={styles.body}>{item.body || 'No text.'}</p>
        <dl className={styles.facts}>
          {item.person && <><dt>About</dt><dd>{item.person.name}</dd></>}
          {item.event && <><dt>Event</dt><dd>{item.event.title}</dd></>}
          {item.scheduledFor && <><dt>Scheduled</dt><dd>{formatTimestamp(item.scheduledFor)}</dd></>}
          {item.publishedAt && <><dt>Published</dt><dd>{formatTimestamp(item.publishedAt)}{item.publishedUrl && <> <a className={styles.name} href={item.publishedUrl} target="_blank" rel="noreferrer">See it</a></>}</dd></>}
          {item.winId && <><dt>Win</dt><dd><Link className={styles.name} to={`/admin/wins/${item.winId}`}>Its checks and approvals are on the Wins page</Link></dd></>}
        </dl>
      </Panel>
      <Panel title="Files and links">
        {item.assets.length === 0 && <Quiet>Nothing attached.</Quiet>}
        {item.assets.map((asset) => (
          <div key={asset.id} className={styles.note}>
            {asset.contentType?.startsWith('image/') && asset.url && <img src={asset.url} alt={asset.label} style={{ maxWidth: '100%' }} />}
            {asset.contentType?.startsWith('video/') && asset.url && <video src={asset.url} controls preload="metadata" style={{ maxWidth: '100%' }} />}
            {asset.url && <a className={styles.name} href={asset.url} target="_blank" rel="noreferrer">{asset.label}</a>}
          </div>
        ))}
        {me.uploads && item.canEdit && ['draft', 'submitted', 'changes_requested'].includes(item.status) && <Upload id={id} onDone={reload} />}
        {!me.uploads && <Quiet>Uploads aren’t set up yet, so link the file or its Trov artifact.</Quiet>}
      </Panel>
      <Panel title="Consent to publish" actions={item.canConsent && button('Record consent', 'consent')}>
        {item.consents.length === 0 && <Quiet>Nobody listed. Add everyone who can be recognized.</Quiet>}
        <ul className={styles.rows}>{item.consents.map((entry) => <li key={entry.id}><span className={styles.grow}>{entry.personName}<span className={styles.sub}>{[CHANNEL_LABELS[entry.channel], entry.evidence].filter(Boolean).join(' · ')}</span></span><State tone={consentTone[entry.status]}>{CONSENT_LABELS[entry.status]}</State></li>)}</ul>
      </Panel>
      {item.steps.length > 0 && (
        <Panel title="Next">
          <div className={styles.actions}>
            {can('submit') && (item.status === 'draft' ? <Act primary done="Submitted" work={step({ step: 'submit' })}>Submit for review</Act> : <Quiet>Edit it to send a new version.</Quiet>)}
            {can('start_review') && <Act done="Yours to review" work={step({ step: 'start_review' })}>Start review</Act>}
            {can('approve') && button('Approve', 'approve', true)}
            {can('request_changes') && button('Request changes', 'request_changes')}
            {can('schedule') && button('Schedule', 'schedule')}
            {can('publish') && button('Mark published', 'publish', true)}
            {can('nominate') && <Act primary done="Added to the Wins page, unpublished" work={(key) => send('POST', `/content/${id}/nominate`, {}, key).then(reload)}>Add to Wins</Act>}
            {can('withdraw') && <Act done="Withdrawn" work={step({ step: 'withdraw' })}>Withdraw</Act>}
          </div>
        </Panel>
      )}
      <Panel title="Reviews">
        {item.revisions.map((entry) => (
          <div key={entry.revision} className={styles.note}>
            Version {entry.revision}{entry.decision ? `: ${entry.decision === 'approved' ? 'approved' : 'changes requested'} by ${entry.reviewer?.name}` : ': not reviewed'}
            {entry.comment && <p className={styles.body}>{entry.comment}</p>}
            <span className={styles.sub}>{entry.by.name}, {formatTimestamp(entry.at)}</span>
          </div>
        ))}
      </Panel>
      {dialog === 'edit' && <Form title="Edit submission" submit="Send new version" done="Sent for review" initial={{ title: item.title, body: item.body, channel: item.channel }} fields={[{ key: 'title', label: 'Title' }, { key: 'body', label: 'Caption or details', type: 'area' }, ...(item.kind === 'win_nomination' ? [] : [{ key: 'channel', label: 'Channel', options: CHANNELS.map((channel) => [channel, CHANNEL_LABELS[channel]] as const), hint: 'A new channel needs everyone’s consent again.' }]), { key: 'reference', label: 'Add a Trov ticket or artifact' }, { key: 'url', label: 'Add a link', type: 'url' }]} note={item.status === 'draft' ? undefined : 'Any earlier approval was for the old version, so this one gets reviewed too.'} onSave={({ reference, url, ...values }, key) => send('POST', `/content/${id}/revisions`, { channel: item.channel, ...values, version: item.version, addAssets: [...(reference ? [{ kind: 'trov', reference }] : []), ...(url ? [{ kind: 'link', url }] : [])] }, key).then(reload)} onClose={close} />}
      {dialog === 'approve' && <Form title="Approve this version" submit="Approve" done="Approved" fields={[{ key: 'consentNeeded', label: 'Someone in it can be recognized', type: 'check', hint: 'Then it can’t go out until they’ve agreed.' }, { key: 'comment', label: 'Comment', type: 'area' }]} initial={{ consentNeeded: item.consents.length > 0 }} onSave={(values, key) => step({ step: 'approve', ...values })(key)} onClose={close} />}
      {dialog === 'request_changes' && <Form title="Request changes" submit="Send back" done="Sent back" fields={[{ key: 'comment', label: 'What should change?', type: 'area' }]} onSave={(values, key) => step({ step: 'request_changes', ...values })(key)} onClose={close} />}
      {dialog === 'schedule' && <Form title="Record a schedule" submit="Save" done="Scheduled" fields={[{ key: 'at', label: 'Going out', type: 'datetime-local' }]} note="This records your plan. You still post it yourself." onSave={(values, key) => step({ step: 'schedule', at: values.at ? new Date(String(values.at)).toISOString() : '' })(key)} onClose={close} />}
      {dialog === 'publish' && <Form title="Mark as published" submit="Mark published" done="Published" fields={[{ key: 'url', label: 'Where is it?', type: 'url', hint: 'Optional link to the post.' }]} note="Only once you’ve posted it." onSave={(values, key) => step({ step: 'publish', ...values })(key)} onClose={close} />}
      {dialog === 'consent' && <Form title="Record consent" submit="Save" done="Saved" initial={{ personName: item.consents.find((entry) => entry.status === 'pending')?.personName ?? item.person?.name ?? '', channel: item.channel, status: 'given' }} fields={[{ key: 'personName', label: 'Who?' }, { key: 'channel', label: 'For', options: CHANNELS.map((channel) => [channel, CHANNEL_LABELS[channel]]) }, { key: 'status', label: 'They', options: CONSENT_STATUSES.map((status) => [status, CONSENT_LABELS[status]]) }, { key: 'evidence', label: 'How do we know?', hint: 'A message, an email, in person and when.' }]} onSave={(values, key) => send('PUT', `/content/${id}/consents`, { ...values, contactId: values.personName === item.person?.name ? item.person?.id : null }, key).then(reload)} onClose={close} />}
    </Drawer>
  )
}

function Upload({ id, onDone }: { id: number; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  return (
    <div className={styles.actions}>
      <input type="file" aria-label="Photo, video or PDF" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,application/pdf" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
      {file && <Act done="Uploaded" work={(key) => send('POST', `/content/${id}/files`, file, key).then(() => { setFile(null); onDone() })}>Upload</Act>}
    </div>
  )
}
