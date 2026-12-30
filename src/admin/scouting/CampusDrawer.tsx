import { useState } from 'react'
import { Link } from 'react-router'
import { CAMPUS_STAGES, STAGE_LABELS, type CampusRecord, type Conversation } from '../../../shared/scouting'
import ui from '../admin.module.css'
import { useApi } from '../pages/people/useApi'
import { ConversationForm, RequestForm, TaskForm } from './forms'
import { mateOptions, personField, useMates } from './helpers'
import { dayText, send, useMe, useScouting } from './lib'
import { Act, Drawer, Form, Panel, Pick, Problem, Quiet, State } from './parts'
import { Conversations, History, Tasks } from './PersonDrawer'
import styles from './scouting.module.css'
import { stageTone } from './tones'

type Dialog = 'edit' | 'org' | 'person' | 'event' | 'scout' | 'task' | 'log' | 'handoff' | 'delete' | null

export function CampusDrawer({ id, onClose }: { id: number; onClose: () => void }) {
  const { me } = useMe()
  const mates = useMates()
  const { data, error, reload } = useScouting<{ item: CampusRecord }>(`/campus/${id}`)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [correcting, setCorrecting] = useState<Conversation | null>(null)
  const [problem, setProblem] = useState('')
  const orgs = useApi<{ items: { id: number; name: string }[] }>(dialog === 'org' ? '/admin/orgs' : null).data?.items
  const events = useScouting<{ items: { id: number; title: string; date: string }[] }>(dialog === 'event' ? '/events' : null).data?.items
  if (!data) return <Drawer title={error ? 'Not found' : 'Loading…'} onClose={onClose}>{error && <Quiet>{error.message}</Quiet>}</Drawer>
  const item = data.item
  const path = `/campus/${id}`
  const close = () => setDialog(null)
  const patch = (change: object) => (key: string) => send('PATCH', path, { version: item.version, ...change }, key).then(reload)
  const go = (work: Promise<unknown>) => { setProblem(''); void work.catch((failure: Error) => { setProblem(failure.message); reload() }) }
  const button = (label: string, to: Dialog) => item.canEdit && <button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setDialog(to)}>{label}</button>
  const link = (body: object) => (_: unknown, key: string) => send('POST', `${path}/links`, body, key).then(reload)
  const unlink = (kind: string, target: string | number) => item.canEdit && <Act done="Removed" work={(key) => send('DELETE', `${path}/links/${kind}/${encodeURIComponent(target)}`, undefined, key).then(reload)}>Remove</Act>
  const collaboration = item.kind === 'collaboration'

  return (
    <Drawer title={item.title} kicker={collaboration ? 'Collaboration' : 'Campus organization'} onClose={onClose}>
      <div className={styles.actions}>
        <State tone={stageTone(item)}>{item.state === 'closed' ? 'Closed' : STAGE_LABELS[item.stage]}</State>
        <span className={ui.dim}>{item.owner ? `Scout: ${item.owner.name}` : 'No scout yet'}</span>
        {item.archived && <State>Archived</State>}
        {item.orgId && <Link className={styles.name} to={`/admin/orgs/${item.orgId}`}>Open in Orgs</Link>}
        {!item.owner && me.can.claim && <Act primary done="Yours now" work={(key) => send('PUT', `${path}/owner`, { version: item.version, ownerEmail: me.email }, key).then(reload)}>Claim</Act>}
      </div>
      {item.transfer && <Quiet>Offered to {item.transfer.to.name}. <Link className={styles.name} to={`/admin/scouting/scouts?request=${item.transfer.requestId}`}>See the request</Link></Quiet>}
      <Panel title="Relationship" actions={button('Edit', 'edit')}>
        <p className={styles.body}>{item.project || 'Not described yet'}</p>
        {item.source && <Quiet>Source: {item.source}</Quiet>}
        {item.canEdit && (
          <>
            <div className={styles.controls}>
              <label>Stage<Pick label="Stage" value={item.stage} onChange={(stage) => go(patch({ stage })(crypto.randomUUID()))} options={CAMPUS_STAGES.map((stage) => [stage, STAGE_LABELS[stage]])} /></label>
              {me.can.assign && <label>Scout<Pick label="Scout" value={item.owner?.email ?? ''} onChange={(email) => go(send('PUT', `${path}/owner`, { version: item.version, ownerEmail: email || null }).then(reload))} options={mateOptions(mates, 'Unassigned')} /></label>}
            </div>
            <Problem>{problem}</Problem>
            <div className={styles.actions}>
              <Act done="Saved" work={patch({ state: item.state === 'closed' ? 'active' : 'closed' })}>{item.state === 'closed' ? 'Reopen' : 'Close'}</Act>
              {item.owner && button('Offer to another scout', 'handoff')}
              {me.can.archive && item.state !== 'closed' && <Act done="Saved" work={patch({ archived: !item.archived })}>{item.archived ? 'Restore' : 'Archive'}</Act>}
              {me.can.delete_records && button('Delete', 'delete')}
            </div>
          </>
        )}
      </Panel>
      <Panel title="Scouts working on this" actions={button('Add a scout', 'scout')}>
        {item.scouts.length === 0 && <Quiet>{item.owner ? `Just ${item.owner.name}.` : 'Nobody yet.'}</Quiet>}
        <ul className={styles.rows}>{item.scouts.map((mate) => <li key={mate.email}><span className={styles.grow}>{mate.name}</span>{unlink('scout', mate.email)}</li>)}</ul>
      </Panel>
      {collaboration ? (
        <Panel title="Organizations" actions={button('Add organization', 'org')}>
          {item.linkedOrgs.length === 0 && <Quiet>None yet.</Quiet>}
          <ul className={styles.rows}>{item.linkedOrgs.map((org) => <li key={org.id}><Link className={`${styles.name} ${styles.grow}`} to={`/admin/orgs/${org.id}`}>{org.name}</Link>{unlink('org', org.id)}</li>)}</ul>
        </Panel>
      ) : (
        item.collaborations.length > 0 && <Panel title="Collaborations"><ul className={styles.rows}>{item.collaborations.map((other) => <li key={other.id}><Link className={styles.name} to={`/admin/scouting/directory?list=campus&scope=team&campus=${other.id}`}>{other.title}</Link></li>)}</ul></Panel>
      )}
      <Panel title={collaboration ? 'People' : 'Representatives'} actions={button('Add person', 'person')}>
        {item.linkedPeople.length === 0 && <Quiet>None yet.</Quiet>}
        <ul className={styles.rows}>{item.linkedPeople.map((person) => <li key={person.id}><span className={styles.grow}>{person.open ? <Link className={styles.name} to={`/admin/scouting/directory?person=${person.id}`}>{person.name}</Link> : person.name}<span className={styles.sub}>{person.part}</span></span>{unlink('person', person.id)}</li>)}</ul>
      </Panel>
      <Panel title="Events" actions={button('Add event', 'event')}>
        {item.linkedEvents.length === 0 && <Quiet>None yet.</Quiet>}
        <ul className={styles.rows}>{item.linkedEvents.map((event) => <li key={event.id}><span className={styles.grow}>{event.title}<span className={styles.sub}>{dayText(event.date)}</span></span>{unlink('event', event.id)}</li>)}</ul>
      </Panel>
      {item.canEdit && (
        <>
          <Tasks tasks={item.tasks} reload={reload} onAdd={() => setDialog('task')} />
          <Conversations items={item.conversations} onLog={() => setDialog('log')} onCorrect={setCorrecting} />
          <History rows={item.history} />
        </>
      )}
      {dialog === 'edit' && <Form title="Edit relationship" submit="Save" done="Saved" initial={{ title: item.title, project: item.project, source: item.source }} fields={[...(collaboration ? [{ key: 'title', label: 'Title' }] : []), { key: 'project', label: 'What it’s about', type: 'area' as const }, { key: 'source', label: 'Source' }]} onSave={(values, key) => patch(values)(key)} onClose={close} />}
      {dialog === 'org' && orgs && <Form title="Add an organization" submit="Add" done="Added" fields={[{ key: 'orgId', label: 'Organization', options: [['', 'Pick one'], ...orgs.map((org) => [String(org.id), org.name] as const)] }]} onSave={(values, key) => link({ orgId: Number(values.orgId) })(values, key)} onClose={close} />}
      {dialog === 'person' && <Form title="Add a person" submit="Add" done="Added" fields={[personField('personKey', 'Person'), { key: 'part', label: 'Their part', placeholder: collaboration ? 'Builder, organizer' : 'President, events lead' }]} onSave={(values, key) => link(values)(values, key)} onClose={close} />}
      {dialog === 'event' && events && <Form title="Add an event" submit="Add" done="Added" fields={[{ key: 'eventId', label: 'Event', options: [['', 'Pick one'], ...events.map((event) => [String(event.id), `${event.title}, ${event.date}`] as const)] }]} onSave={(values, key) => link({ eventId: Number(values.eventId) })(values, key)} onClose={close} />}
      {dialog === 'scout' && <Form title="Add a scout" submit="Add" done="Added" fields={[{ key: 'scoutEmail', label: 'Scout', options: mateOptions(mates.filter((mate) => mate.email !== item.owner?.email), 'Pick a scout') }]} onSave={(values, key) => link(values)(values, key)} onClose={close} />}
      {dialog === 'task' && <TaskForm on={{ campusId: id }} onDone={reload} onClose={close} />}
      {dialog === 'log' && <ConversationForm path={`${path}/conversations`} canShare={!collaboration} onDone={reload} onClose={close} />}
      {correcting && <ConversationForm path={`${path}/conversations`} canShare={false} corrects={correcting} onDone={reload} onClose={() => setCorrecting(null)} />}
      {dialog === 'handoff' && <RequestForm type="handoff" record={{ kind: 'campus', id, label: item.title }} onDone={reload} onClose={close} />}
      {dialog === 'delete' && <Form title="Delete this relationship?" submit="Delete" done="Deleted" fields={[{ key: 'confirmName', label: `Type ${item.title} to confirm` }]} note="Its notes and history go for good. The organization stays in Orgs." onSave={(values, key) => send('DELETE', path, values, key).then(onClose)} onClose={close} />}
    </Drawer>
  )
}
