import { useState } from 'react'
import { Link } from 'react-router'
import { CLOSE_REASON_LABELS, CLOSE_REASONS, CONVERSATION_LABELS, ENGAGEMENT_LABELS, STAGE_LABELS, STAGES, type Conversation, type HistoryRow, type PersonRecord, type Task, type TrackDetail, type TrackKind } from '../../../shared/scouting'
import ui from '../admin.module.css'
import { formatRelative } from '../lib/format'
import { useToast } from '../lib/toast'
import { NewContent } from './ContentForm'
import { FitPanel } from './FitPanel'
import { ConversationForm, EngagementForm, RequestForm, TaskForm } from './forms'
import { mateOptions, useMates } from './helpers'
import { dayText, send, useMe, useParams, useScouting } from './lib'
import { OpportunityCreate, OpportunityRows } from './Opportunities'
import { Act, Drawer, Form, Panel, Pick, Problem, Quiet, State, Tabs } from './parts'
import styles from './scouting.module.css'
import { engagementTone, stageTone } from './tones'

type Dialog = 'profile' | 'track' | 'close' | 'log' | 'task' | 'artifact' | 'event' | 'opportunity' | 'nominate' | 'request' | 'handoff' | 'share' | 'delete' | 'erase' | 'merge' | 'member' | null

/** Everything Scouting has on someone, as a file to send them when they ask. Look it over first: it holds what others wrote. */
async function saveCopy(id: number): Promise<void> {
  const url = URL.createObjectURL(new Blob([JSON.stringify(await send('GET', `/people/${id}/copy`), null, 2)], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: url, download: `scouting-copy-${id}.json` }).click()
  URL.revokeObjectURL(url)
}

export function PersonDrawer({ id, track: preferred, onClose }: { id: number; track: TrackKind; onClose: () => void }) {
  const { set } = useParams()
  const { data, error, reload } = useScouting<{ item: PersonRecord }>(`/people/${id}`)
  if (!data) return <Drawer title={error ? 'Not found' : 'Loading…'} onClose={onClose}>{error && <Quiet>This record doesn’t exist, or it isn’t yours to open.</Quiet>}</Drawer>
  const person = data.item
  const track = person[preferred] ?? person.builder ?? person.prospect!
  return (
    <Drawer title={person.name} kicker={`${track.kind === 'builder' ? 'Builder' : 'Prospect'} profile${person.builder && person.prospect ? ' · linked tracks' : ''}`} onClose={onClose}>
      {person.builder && person.prospect && <Tabs label="Track" value={track.kind} onChange={(kind) => set({ list: `${kind}s` })} options={[['builder', 'Builder profile'], ['prospect', 'Prospect profile']]} />}
      <Record key={track.id} person={person} track={track} reload={reload} onClose={onClose} />
    </Drawer>
  )
}

function Record({ person, track, reload, onClose }: { person: PersonRecord; track: TrackDetail; reload: () => void; onClose: () => void }) {
  const { me } = useMe()
  const mates = useMates()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [correcting, setCorrecting] = useState<Conversation | null>(null)
  const toast = useToast()
  const close = () => setDialog(null)
  const path = `/tracks/${track.id}`
  const patch = (change: object) => (key: string) => send('PATCH', path, { version: track.version, ...change }, key).then(reload)
  const open = track.private
  const small = `${ui.button} ${ui.small}`
  const button = (label: string, to: Dialog) => <button type="button" className={small} onClick={() => setDialog(to)}>{label}</button>
  const record = { kind: 'track' as const, id: track.id, label: `${person.name} (${track.kind})` }

  return (
    <>
      <div className={styles.actions}>
        <State tone={stageTone(track)}>{track.state === 'closed' ? 'Closed' : STAGE_LABELS[track.stage]}</State>
        <span className={ui.dim}>{track.owner ? `Scout: ${track.owner.name}` : 'No scout yet'}</span>
        {track.visibility === 'restricted' && <State tone="wait">Restricted</State>}
        {track.archived && <State>Archived</State>}
        {person.doNotContact && <State tone="bad">Asked not to be contacted</State>}
      </div>
      {track.transfer && <Quiet>Offered to {track.transfer.to.name}. <Link className={styles.name} to={`/admin/scouting/scouts?request=${track.transfer.requestId}`}>See the request</Link></Quiet>}
      {track.canClaim && <div className={styles.actions}><Act primary done="Yours now" work={(key) => send('POST', `${path}/claim`, { version: track.version }, key).then(reload)}>Claim</Act></div>}
      {!open && <Panel title="Summary only"><p className={styles.body}>{[person.headline, person.project].filter(Boolean).join('\n')}</p><Quiet>Conversations, notes, fit and opportunities stay with this person’s scouts and the Head of Scouting.</Quiet>{track.owner && <div className={styles.actions}>{button('Request help', 'request')}{button('Ask for a handoff', 'handoff')}</div>}</Panel>}

      {open && (
        <>
          <Panel title="Identity" actions={button('Edit', 'profile')}>
            <dl className={styles.facts}>
              <dt>Email</dt><dd>{person.identity?.email || 'Not known'}</dd>
              <dt>Profile</dt><dd>{person.identity?.url ? <a className={styles.name} href={person.identity.url} target="_blank" rel="noreferrer">{person.identity.url}</a> : 'Not recorded'}</dd>
              <dt>Membership</dt><dd>{person.identity?.member ? `Linked to ${person.identity.member.name}` : person.identity?.suggestedMember ? `Same email as member ${person.identity.suggestedMember.name}, not linked yet` : 'Not linked to a member'}</dd>
              <dt>People</dt><dd><Link className={styles.name} to={`/admin/people/${person.personKey}`}>Open in People</Link></dd>
            </dl>
            {me.can.see_all && !person.identity?.member && button('Link to a member', 'member')}
          </Panel>
          <Panel title="Project">
            <p className={styles.body}>{person.project || person.headline || 'Not recorded'}</p>
            <dl className={styles.facts}>
              {open.source && <><dt>Source</dt><dd>{open.source}</dd></>}
              {person.interests.length > 0 && <><dt>Interests</dt><dd>{person.interests.join(', ')}</dd></>}
              {open.venture && <><dt>Venture</dt><dd>{open.venture}</dd></>}
              {open.supportNeeds && <><dt>Support needs</dt><dd>{open.supportNeeds}</dd></>}
            </dl>
          </Panel>
          <Panel title={track.kind === 'builder' ? 'Builder outreach' : 'Prospect development'} actions={button('Edit details', 'track')}>
            <Moves person={person} track={track} patch={patch} reload={reload} />
            {open.engaged?.met && track.stage !== 'engaged' && track.state === 'active' && <div className={styles.actions}><Quiet>Looks engaged: {open.engaged.signs.join(', ')}.</Quiet><Act done="Moved" work={patch({ stage: 'engaged' })}>Move to Engaged</Act></div>}
            <div className={styles.actions}>
              {track.state === 'active' && <Act done="Paused" work={patch({ state: 'paused' })}>Pause</Act>}
              {track.state !== 'active' && <Act done="Active again" work={patch({ state: 'active' })}>{track.state === 'closed' ? 'Reopen' : 'Resume'}</Act>}
              {track.state !== 'closed' && button('Close', 'close')}
              {track.owner && button('Offer to another scout', 'handoff')}
              {button('Share', 'share')}
              {me.can.archive && track.state !== 'closed' && <Act done={track.archived ? 'Restored' : 'Archived'} work={patch({ archived: !track.archived })}>{track.archived ? 'Restore' : 'Archive'}</Act>}
              {me.can.restrict && track.kind === 'prospect' && <Act done="Saved" work={patch({ visibility: track.visibility === 'team' ? 'restricted' : 'team' })}>{track.visibility === 'team' ? 'Restrict' : 'Show to the team'}</Act>}
            </div>
            {open.collaborators.length > 0 && <ul className={styles.rows}>{open.collaborators.map((mate) => <li key={mate.email}><span className={styles.grow}>{mate.name}<span className={styles.sub}>Can open and change everything here</span></span><Act done="Removed" work={(key) => send('DELETE', `${path}/collaborators/${encodeURIComponent(mate.email)}`, undefined, key).then(mate.email === me.email ? onClose : reload)}>Remove</Act></li>)}</ul>}
          </Panel>
          <Tasks tasks={open.tasks} reload={reload} onAdd={() => setDialog('task')} />
          <FitPanel person={person} track={track} reload={reload} />
          <Panel title="Project artifacts" actions={button('Link artifact', 'artifact')}>
            {open.artifacts.length === 0 && <Quiet>Nothing linked yet.</Quiet>}
            <ul className={styles.rows}>{open.artifacts.map((item) => <li key={item.id}><a className={`${styles.name} ${styles.grow}`} href={item.url} target="_blank" rel="noreferrer">{item.label}</a><Act done="Removed" work={(key) => send('DELETE', `/artifacts/${item.id}`, undefined, key).then(reload)}>Remove</Act></li>)}</ul>
          </Panel>
          <Conversations items={open.conversations} onLog={() => setDialog('log')} onCorrect={setCorrecting} />
        </>
      )}

      <Panel title="Campus and collaborations">
        {person.campus.length === 0 && <Quiet>None linked. Add people from an organization’s or collaboration’s own record.</Quiet>}
        <ul className={styles.rows}>{person.campus.map((item) => <li key={item.id}><Link className={`${styles.name} ${styles.grow}`} to={`/admin/scouting/directory?list=campus&scope=team&campus=${item.id}`}>{item.title}</Link><span className={ui.dim}>{item.part}</span></li>)}</ul>
      </Panel>
      <Panel title={`Community engagement: ${person.engagement.filter((item) => item.status === 'attended').length} attended`} actions={person.canEdit && me.can.record_attendance && button('Record event activity', 'event')}>
        {person.engagement.length === 0 && <Quiet>No event activity recorded.</Quiet>}
        <ul className={styles.rows}>{person.engagement.map((item) => <li key={item.id}><span className={styles.grow}>{item.event.title}<span className={styles.sub}>{dayText(item.event.date)}{item.evidence && ` · ${item.evidence}`}</span></span><State tone={engagementTone[item.status]}>{ENGAGEMENT_LABELS[item.status]}</State></li>)}</ul>
      </Panel>
      {open && (
        <>
          <Panel title="Opportunities" actions={me.can.create_opportunities && button('Track opportunity', 'opportunity')}>
            <OpportunityRows items={open.opportunities} />
            <Quiet>A referral never gives anyone access or membership.</Quiet>
          </Panel>
          <div className={styles.actions}>{button('Nominate for Wins Wall', 'nominate')}{button('Request help', 'request')}</div>
          <History rows={open.history} />
          {(me.can.delete_records || me.role === 'admin') && <div className={styles.actions}>{me.can.delete_records && button('Delete this track', 'delete')}{me.role === 'admin' && <>{button('Merge with someone', 'merge')}<Act done="Saved to your downloads" work={() => saveCopy(person.id)}>Copy of what we hold</Act>{button('Erase this person', 'erase')}</>}</div>}
        </>
      )}

      {dialog === 'profile' && <Form title="Edit identity" submit="Save" done="Saved" initial={{ headline: person.headline, project: person.project, url: person.identity?.url ?? '', email: person.identity?.email ?? '', interests: person.interests.join(', '), doNotContact: person.doNotContact }} fields={[{ key: 'headline', label: 'In a line' }, { key: 'project', label: 'Project', type: 'area' }, { key: 'email', label: 'Email', type: 'email', hint: 'Only one you know is theirs.' }, { key: 'url', label: 'Public profile or project', type: 'url' }, { key: 'interests', label: 'Interests', hint: 'Separated by commas.' }, { key: 'doNotContact', label: 'They asked not to be contacted', type: 'check' }]} note="Every scout sees the line and the project. Keep anything private in notes." onSave={(values, key) => send('PATCH', `/people/${person.id}`, { ...values, version: person.version, interests: String(values.interests).split(',').map((item) => item.trim()).filter(Boolean) }, key).then(reload)} onClose={close} />}
      {dialog === 'track' && open && <Form title="Edit details" submit="Save" done="Saved" initial={{ source: open.source, venture: open.venture, supportNeeds: open.supportNeeds }} fields={[{ key: 'source', label: 'Source' }, { key: 'venture', label: 'Venture', type: 'area' }, { key: 'supportNeeds', label: 'Support needs, in their words', type: 'area' }]} onSave={(values, key) => patch(values)(key)} onClose={close} />}
      {dialog === 'close' && <Form title={`Close this ${track.kind} track`} submit="Close" done="Closed" fields={[{ key: 'closeReason', label: 'Why?', options: CLOSE_REASONS.map((reason) => [reason, CLOSE_REASON_LABELS[reason]]) }]} note={`It moves to the archive with everything on it, and can be reopened.${person.builder && person.prospect ? ' Their other track stays open.' : ''}`} onSave={(values, key) => patch({ ...values, state: 'closed' })(key)} onClose={close} />}
      {dialog === 'log' && <ConversationForm path={`${path}/conversations`} canShare={track.kind === 'builder'} onDone={reload} onClose={close} />}
      {correcting && <ConversationForm path={`${path}/conversations`} canShare={false} corrects={correcting} onDone={reload} onClose={() => setCorrecting(null)} />}
      {dialog === 'task' && <TaskForm on={{ trackId: track.id }} onDone={reload} onClose={close} />}
      {dialog === 'artifact' && <Form title="Link artifact" submit="Link" done="Linked" fields={[{ key: 'label', label: 'What is it?' }, { key: 'url', label: 'Link', type: 'url', placeholder: 'https://' }]} onSave={(values, key) => send('POST', `${path}/artifacts`, values, key).then(reload)} onClose={close} />}
      {dialog === 'event' && <EngagementForm person={person} onDone={reload} onClose={close} />}
      {dialog === 'opportunity' && <OpportunityCreate trackId={track.id} onDone={reload} onClose={close} />}
      {dialog === 'nominate' && <NewContent about={person} nomination onDone={reload} onClose={close} />}
      {dialog === 'request' && <RequestForm to={track.owner && track.owner.email !== me.email ? track.owner.email : undefined} record={record} onDone={reload} onClose={close} />}
      {dialog === 'handoff' && <RequestForm type="handoff" to={track.owner && track.owner.email !== me.email && !open ? track.owner.email : undefined} record={record} onDone={reload} onClose={close} />}
      {dialog === 'share' && <Form title="Share with another scout" submit="Share" done="Shared" fields={[{ key: 'email', label: 'Scout', options: mateOptions(mates.filter((mate) => mate.email !== track.owner?.email), 'Pick a scout') }]} note="They can open and change everything on this track, private notes included." onSave={(values, key) => send('PUT', `${path}/collaborators/${encodeURIComponent(String(values.email))}`, undefined, key).then(reload)} onClose={close} />}
      {dialog === 'member' && <Form title="Link to a member" submit="Link" done="Linked" initial={{ memberId: person.identity?.suggestedMember?.id ?? '' }} fields={[{ key: 'memberId', label: 'Member number', type: 'number', hint: 'In their People page’s address: m12 is 12.' }, { key: 'evidence', label: 'How do you know it’s them?' }]} onSave={(values, key) => send('POST', `/people/${person.id}/member-link`, { ...values, memberId: Number(values.memberId) }, key).then(reload)} onClose={close} />}
      {dialog === 'delete' && <Form title={`Delete this ${track.kind} track?`} submit="Delete" done="Deleted" fields={[{ key: 'confirmName', label: `Type ${person.name} to confirm` }]} note="Its notes, fit, opportunities and history go for good. The person stays in People, and past totals don’t change." onSave={(values, key) => send('DELETE', path, values, key).then(onClose)} onClose={close} />}
      {dialog === 'erase' && <Form title={`Erase ${person.name}?`} submit="Erase for good" fields={[{ key: 'confirmName', label: `Type ${person.name} to confirm` }]} note="Their scouting, their People entry, membership and sign-ups, and email to and from them. A student home account or portal sign-in is separate and stays. It can’t be undone." onSave={(values, key) => send<{ mentions: { where: string; id: number }[] }>('POST', `/people/${person.id}/erase`, values, key).then(({ mentions }) => { toast(mentions.length ? { text: `Erased. Teammates’ own words may still name them: ${[...new Set(mentions.map((row) => `${row.where.toLowerCase()} ${row.id}`))].join(', ')}.`, tone: 'info' } : 'Erased'); onClose() })} onClose={close} />}
      {dialog === 'merge' && <Merge person={person} onDone={reload} onClose={close} />}
    </>
  )
}

function Moves({ person, track, patch, reload }: { person: PersonRecord; track: TrackDetail; patch: (change: object) => (key: string) => Promise<unknown>; reload: () => void }) {
  const { me } = useMe()
  const mates = useMates()
  const [error, setError] = useState('')
  const go = (work: Promise<unknown>) => { setError(''); void work.catch((failure: Error) => { setError(failure.message); reload() }) }
  return (
    <>
      <div className={styles.controls}>
        <label>Stage<Pick label={`Stage for ${person.name}`} value={track.stage} onChange={(stage) => go(patch({ stage })(crypto.randomUUID()))} options={STAGES[track.kind].map((stage) => [stage, STAGE_LABELS[stage]])} /></label>
        {me.can.assign && <label>Scout<Pick label={`Scout for ${person.name}`} value={track.owner?.email ?? ''} onChange={(ownerEmail) => go(send('PUT', `/tracks/${track.id}/owner`, { version: track.version, ownerEmail: ownerEmail || null }).then(reload))} options={mateOptions(track.owner && !mates.some((mate) => mate.email === track.owner!.email) ? [track.owner, ...mates] : mates, 'Unassigned')} /></label>}
      </div>
      <Problem>{error}</Problem>
    </>
  )
}

export function Tasks({ tasks, reload, onAdd }: { tasks: Task[]; reload: () => void; onAdd: () => void }) {
  const waiting = tasks.filter((task) => !task.done)
  const done = tasks.filter((task) => task.done).slice(0, 5)
  return (
    <Panel title="Next steps" actions={<button type="button" className={`${ui.button} ${ui.small}`} onClick={onAdd}>Add next step</button>}>
      {tasks.length === 0 && <Quiet>None set.</Quiet>}
      <ul className={styles.rows}>{[...waiting, ...done].map((task) => <li key={task.id}><span className={styles.grow}>{task.title}<span className={styles.sub}>{[task.dueOn && dayText(task.dueOn), task.owner.name, task.done && 'done'].filter(Boolean).join(' · ')}</span></span><Act work={(key) => send('PATCH', `/tasks/${task.id}`, { version: task.version, done: !task.done }, key).then(reload)}>{task.done ? 'Reopen' : 'Done'}</Act></li>)}</ul>
    </Panel>
  )
}
export function Conversations({ items, onLog, onCorrect }: { items: Conversation[]; onLog: () => void; onCorrect: (item: Conversation) => void }) {
  return (
    <Panel title="Conversations" actions={<button type="button" className={`${ui.button} ${ui.small}`} onClick={onLog}>Log conversation</button>}>
      {items.length === 0 && <Quiet>Nothing recorded yet.</Quiet>}
      {items.map((item) => (
        <article key={item.id} className={styles.note}>
          <p className={styles.body}>{item.body}</p>
          <span className={styles.sub}>{[CONVERSATION_LABELS[item.kind], dayText(item.happenedOn), item.by.name, item.shared && 'also in the activity log', item.corrected && 'corrected'].filter(Boolean).join(' · ')}</span>
          {item.mine && <button type="button" className={`${ui.ghost} ${ui.small}`} onClick={() => onCorrect(item)}>Correct</button>}
        </article>
      ))}
    </Panel>
  )
}
export function History({ rows }: { rows: HistoryRow[] }) {
  return (
    <details className={ui.panel}>
      <summary>Record history</summary>
      <ul className={styles.rows}>{rows.map((row) => <li key={row.id}><span className={styles.grow}>{row.text}<span className={styles.sub}>{row.by.name}, {formatRelative(row.at)}</span></span></li>)}</ul>
    </details>
  )
}

function Merge({ person, onDone, onClose }: { person: PersonRecord; onDone: () => void; onClose: () => void }) {
  return (
    <Form
      title={`Merge into ${person.name}`}
      submit="Merge"
      done="Merged"
      fields={[{ key: 'mergeContactId', label: 'The other record’s number', type: 'number', hint: 'In its People page’s address: c12 is 12. That record is deleted, and everything on it moves here.' }]}
      note="Only when you’re sure they’re the same person. It can’t be undone."
      onSave={(values, key) => send('POST', '/people/merge', { keepContactId: person.id, mergeContactId: Number(values.mergeContactId), preview: false }, key).then(onDone)}
      onClose={onClose}
    />
  )
}
