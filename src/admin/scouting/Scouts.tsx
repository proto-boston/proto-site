import { useState } from 'react'
import { Link } from 'react-router'
import { METRIC_LABELS, REQUEST_STATUS_LABELS, REQUEST_TYPE_LABELS, STAGE_LABELS, type Post, type RequestStatus, type ScoutCard, type ScoutProfile, type ScoutRequest } from '../../../shared/scouting'
import ui from '../admin.module.css'
import { formatRelative } from '../lib/format'
import { Objectives, TargetForm } from './Dashboard'
import { RequestForm } from './forms'
import { cardStats } from './helpers'
import { dayText, send, todayIn, useMe, useParams, useScouting } from './lib'
import { Act, Avatar, Drawer, Form, Panel, Problem, Quiet, State, Stats, Tabs } from './parts'
import { ScoutingPage } from './ScoutingPage'
import styles from './scouting.module.css'
import { requestTone, stageTone } from './tones'

export function Component() {
  return (
    <ScoutingPage needs={(me) => ['scout', 'head', 'admin'].includes(me.role ?? '')}>
      <Body />
    </ScoutingPage>
  )
}

function Body() {
  const { get, set } = useParams()
  const box = (get('box') || 'all') as 'all' | 'incoming' | 'sent'
  const scouts = useScouting<{ items: ScoutCard[]; notes: Post[] }>('/scouts')
  const requests = useScouting<{ items: ScoutRequest[] }>(`/requests?box=${box}`)
  const [asking, setAsking] = useState<string | null>(null)
  const [noting, setNoting] = useState(false)
  const reload = () => { scouts.reload(); requests.reload() }
  const waiting = requests.data?.items.filter((item) => item.steps.length > 0).length ?? 0
  return (
    <>
      <div className={styles.top}><span className={ui.dim}>What the team needs from each other, then who’s on it</span><button type="button" className={ui.primary} onClick={() => setAsking('')}>Request help</button></div>
      <Problem>{scouts.error?.message ?? requests.error?.message}</Problem>
      <Panel title="Requests and handoffs" actions={<Tabs label="Requests" value={box} onChange={(value) => set({ box: value === 'all' ? null : value }, true)} options={[['all', 'All'], ['incoming', 'Incoming'], ['sent', 'Sent']]} />}>
        {requests.data?.items.length === 0 ? <Quiet>No requests in this view.</Quiet> : <Quiet>{waiting} open. Only the two people in one, and the Head of Scouting, can see it.</Quiet>}
        <ul className={styles.rows}>{requests.data?.items.map((item) => (
          <li key={item.id}>
            <div className={styles.grow}><button type="button" className={styles.name} onClick={() => set({ request: item.id })}>{item.title}</button><span className={styles.sub}>{[`${item.from.name} to ${item.to.name}`, REQUEST_TYPE_LABELS[item.type], item.record?.label].filter(Boolean).join(' · ')}</span></div>
            {item.dueOn && <span className={item.overdue ? styles.late : ui.dim}>{item.overdue ? 'Overdue, ' : ''}{dayText(item.dueOn)}</span>}
            <State tone={requestTone[item.status]}>{REQUEST_STATUS_LABELS[item.status]}</State>
          </li>
        ))}</ul>
      </Panel>
      <Panel title="Team notes" actions={<button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setNoting(true)}>Add note</button>}>
        {scouts.data?.notes.length === 0 && <Quiet>Coordination every scout should see goes here.</Quiet>}
        {scouts.data?.notes.map((note) => (
          <article key={note.id} className={`${styles.note} ${styles.said}`}><div className={styles.grow}><p className={styles.body}>{note.body}</p><span className={styles.sub}>{note.by.name}, {formatRelative(note.at)}</span></div>{note.canEdit && <Act done="Removed" work={(key) => send('DELETE', `/posts/${note.id}`, undefined, key).then(reload)}>Remove</Act>}</article>
        ))}
      </Panel>
      <section aria-label="Scouting team">
        <div className={styles.head}><h2>Scouting team</h2><span className={ui.dim}>{scouts.data && `${scouts.data.items.length} ${scouts.data.items.length === 1 ? 'person' : 'people'}`}</span></div>
        <div className={ui.panelFlush}>
          {scouts.data?.items.length === 0 ? <div className={ui.empty}><h2>No scouts yet</h2><p>A president makes someone a scout on the Roles page.</p></div> : (
            <table className={`${ui.table} ${styles.cards}`}>
              <thead><tr>{['Name', 'Builders', 'Prospects', 'Campus', 'Open requests', 'This month'].map((title) => <th key={title} scope="col">{title}</th>)}</tr></thead>
              <tbody>{scouts.data?.items.map((card) => <Row key={card.scout.email} card={card} />)}</tbody>
            </table>
          )}
        </div>
      </section>
      {asking !== null && <RequestForm to={asking || undefined} onDone={reload} onClose={() => setAsking(null)} />}
      {noting && <Form title="Add team note" submit="Post note" done="Posted" fields={[{ key: 'body', label: 'Note', type: 'area' }]} note="Every scout reads these. Keep what’s private about a person on their record." onSave={(values, key) => send('POST', '/posts', { ...values, kind: 'team_note' }, key).then(reload)} onClose={() => setNoting(false)} />}
      {get('scout') && <Profile key={get('scout')} email={get('scout')} onAsk={setAsking} onClose={() => set({ scout: null })} />}
      {Number(get('request')) > 0 && <Request key={get('request')} id={Number(get('request'))} onClose={() => { set({ request: null }); reload() }} />}
    </>
  )
}

/** One scout, in the Team page's style. The whole row opens them. */
function Row({ card }: { card: ScoutCard }) {
  return (
    <tr>
      <td><span className={styles.who}><Avatar name={card.scout.name} /><span><Link className={ui.rowTitle} to={`?scout=${encodeURIComponent(card.scout.email)}`}>{card.scout.name}</Link><span className={styles.sub}>{card.role === 'head' ? 'Head of Scouting' : 'Talent scout'}{card.headline && ` · ${card.headline}`}</span></span></span></td>
      <td data-label="Builders">{card.builders}</td>
      <td data-label="Prospects">{card.prospects}</td>
      <td data-label="Campus">{card.campus}</td>
      <td data-label="Open requests">{card.openRequests > 0 ? <State tone="wait">{card.openRequests}</State> : <span className={ui.dim}>None</span>}</td>
      <td data-label="This month">{card.progress && <>{card.progress.actual}{card.progress.target !== null && ` of ${card.progress.target}`}<span className={styles.sub}>{METRIC_LABELS[card.progress.metric].toLowerCase()}</span></>}</td>
    </tr>
  )
}

function Profile({ email, onAsk, onClose }: { email: string; onAsk: (email: string) => void; onClose: () => void }) {
  const { me } = useMe()
  const month = todayIn().slice(0, 7)
  const { data, error, reload } = useScouting<{ item: ScoutProfile }>(`/scouts/${encodeURIComponent(email)}`)
  const [editing, setEditing] = useState(false)
  if (!data) return <Drawer title={error ? 'Not found' : 'Loading…'} onClose={onClose}>{error && <Quiet>{error.message}</Quiet>}</Drawer>
  const scout = data.item
  return (
    <Drawer title={scout.scout.name} kicker={scout.role === 'head' ? 'Head of Scouting' : 'Talent scout'} onClose={onClose}>
      <div className={styles.actions}>{email !== me.email && <button type="button" className={ui.primary} onClick={() => { onClose(); onAsk(email) }}>Request help</button>}{me.can.set_targets && <button type="button" className={ui.button} onClick={() => setEditing(true)}>Set targets</button>}</div>
      <Stats items={cardStats(scout.cards)} />
      <Panel title="Relationships">
        {scout.relationships.length === 0 && <Quiet>None assigned.</Quiet>}
        <ul className={styles.rows}>{scout.relationships.map((row) => <li key={`${row.kind}${row.personId ?? row.campusId}`}><Link className={`${styles.name} ${styles.grow}`} to={row.personId ? `/admin/scouting/directory?list=${row.kind}s&scope=team&person=${row.personId}` : `/admin/scouting/directory?list=campus&scope=team&campus=${row.campusId}`}>{row.name}</Link><span className={ui.dim}>{row.kind}</span><State tone={stageTone({ stage: row.stage, state: row.stage === 'closed' ? 'closed' : 'active' })}>{STAGE_LABELS[row.stage]}</State></li>)}</ul>
      </Panel>
      <Objectives title="Objectives" items={scout.objectives} month={month} reload={reload} assignTo={email} />
      {editing && <TargetForm month={month} scout={email} official onDone={reload} onClose={() => setEditing(false)} />}
    </Drawer>
  )
}

const recordPath = (record: NonNullable<ScoutRequest['record']>): string | null =>
  record.kind === 'track' ? `directory?scope=team&person=${record.personId}` : record.kind === 'campus' ? `directory?list=campus&scope=team&campus=${record.id}` : record.kind === 'opportunity' ? `directory?list=opportunities&scope=team&opportunity=${record.id}` : record.kind === 'content' ? `content?item=${record.id}` : null

function Request({ id, onClose }: { id: number; onClose: () => void }) {
  const { me } = useMe()
  const { data, error, reload } = useScouting<{ item: ScoutRequest }>(`/requests/${id}`)
  const [replying, setReplying] = useState(false)
  if (!data) return <Drawer title={error ? 'Not found' : 'Loading…'} onClose={onClose}>{error && <Quiet>This request doesn’t exist, or it isn’t yours to open.</Quiet>}</Drawer>
  const item = data.item
  const transfer = item.type === 'handoff' || item.type === 'exchange'
  const recipient = item.to.email === me.email
  const verbs: Partial<Record<RequestStatus, string>> = { accepted: transfer && !recipient ? 'Approve' : 'Accept', in_progress: 'Start', done: 'Mark done', declined: 'Decline', cancelled: 'Cancel request', expired: 'Expire' }
  const path = item.record && recordPath(item.record)
  return (
    <Drawer title={item.title} kicker={`${REQUEST_TYPE_LABELS[item.type]} request`} onClose={onClose}>
      <div className={styles.actions}><State tone={requestTone[item.status]}>{REQUEST_STATUS_LABELS[item.status]}</State><span className={ui.dim}>{item.from.name} to {item.to.name}{item.dueOn && `, due ${dayText(item.dueOn)}`}</span></div>
      <Panel title="What’s needed">
        <p className={styles.body}>{item.context || 'No more detail.'}</p>
        {item.record && <p className={styles.quiet}>About {path ? <Link className={styles.name} to={`/admin/scouting/${path}`}>{item.record.label}</Link> : item.record.label}{item.swap && <>, in exchange for {item.swap.label}</>}</p>}
        {transfer && item.status === 'open' && <Quiet>{item.newOwner?.name} becomes its scout once {item.to.name} accepts or the Head of Scouting approves. Either one is enough. Until then nothing changes.</Quiet>}
        {item.decidedBy && <Quiet>Settled by {item.decidedBy.name}.</Quiet>}
      </Panel>
      {item.steps.length > 0 && <div className={styles.actions}>{item.steps.map((status) => <Act key={status} primary={status === 'accepted'} done="Updated" work={(key) => send('POST', `/requests/${id}/status`, { version: item.version, status }, key).then(reload)}>{verbs[status] ?? REQUEST_STATUS_LABELS[status]}</Act>)}</div>}
      <Panel title="Replies" actions={!['cancelled', 'expired'].includes(item.status) && <button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setReplying(true)}>Reply</button>}>
        {item.messages.length === 0 && <Quiet>No replies yet.</Quiet>}
        {item.messages.map((message) => <article key={message.id} className={styles.note}><p className={styles.body}>{message.body}</p><span className={styles.sub}>{message.by.name}, {formatRelative(message.at)}</span></article>)}
      </Panel>
      {replying && <Form title="Reply" submit="Send" done="Sent" fields={[{ key: 'body', label: 'Your reply', type: 'area' }]} onSave={(values, key) => send('POST', `/requests/${id}/messages`, values, key).then(reload)} onClose={() => setReplying(false)} />}
    </Drawer>
  )
}
