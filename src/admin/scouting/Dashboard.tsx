import { useState } from 'react'
import { Link } from 'react-router'
import {
  BUILDER_STAGES,
  METRIC_LABELS,
  METRICS,
  PROSPECT_STAGES,
  STAGE_LABELS,
  type BoardView,
  type Dashboard,
  type Metric,
  type Objective,
  type Post,
  type QueueItem,
  type QueueKind,
  type TargetCard,
} from '../../../shared/scouting'
import ui from '../admin.module.css'
import { ActivityIcon, AlertIcon, CalendarIcon, CheckIcon, CodeIcon, PeopleIcon, PersonIcon, PipelineIcon, RocketIcon, SendIcon, TrophyIcon } from '../components/icons'
import { formatRelative } from '../lib/format'
import type { Icon } from '../nav'
import { TaskForm } from './forms'
import { cardStats, mateOptions, useMates } from './helpers'
import { dayText, monthsAround, monthText, send, todayIn, useMe, useParams, useScouting } from './lib'
import { Act, Form, Panel, Pick, Problem, Quiet, State, Stats, Tabs } from './parts'
import { ReportPanel } from './Reports'
import { ScoutingPage } from './ScoutingPage'
import { SettingsButton } from './Settings'
import styles from './scouting.module.css'

export function Component() {
  return (
    <ScoutingPage>
      <Body />
    </ScoutingPage>
  )
}

function Body() {
  const { me, refresh } = useMe()
  const { get, set } = useParams()
  const view = get('view') === 'team' ? 'team' : 'my'
  const month = get('month') || todayIn().slice(0, 7)
  const { data, error, reload } = useScouting<{ dashboard?: Dashboard; board?: BoardView }>(`/dashboard?view=${view}&month=${month}`)
  const changed = () => { reload(); refresh() }
  if (error && !data) return <Problem>{error.message}</Problem>
  if (!data) return <Quiet>Loading…</Quiet>

  if (data.board) {
    return (
      <>
        <Announcements posts={data.board.announcements} reload={changed} />
        <Stats items={data.board.totals} />
        <Quiet>Totals only. Small groups aren’t given exactly, and nothing here leads to a person’s record.</Quiet>
        <ReportPanel schedules={data.board.reports} reload={changed} />
      </>
    )
  }
  const board = data.dashboard!
  const team = view === 'team'
  return (
    <>
      <Announcements posts={board.announcements} reload={changed} />
      <div className={styles.top}>
        <Tabs label="View" value={view} onChange={(next) => set({ view: next === 'team' ? 'team' : null })} options={[['my', 'My workspace'], ['team', 'Team overview']]} />
        <div className={styles.actions}>
          {me.can.set_targets && <SettingsButton onSaved={changed} />}
          <Pick label="Month" value={month} onChange={(value) => set({ month: value })} options={[...new Set([month, ...monthsAround()])].sort().reverse().map((value) => [value, monthText(value)])} />
        </div>
      </div>
      <Targets cards={board.cards} month={month} scout={team ? null : me.email} reload={changed} />
      {team && board.proposals.length > 0 && <Proposals board={board} reload={changed} />}
      <Queue items={board.queue} team={team} reload={changed} />
      {team ? (
        <>
          <div className={styles.two}>
            <Pipeline board={board} />
            <Outcomes board={board} team />
          </div>
          <More board={board} month={month} reload={changed} />
        </>
      ) : (
        <div className={styles.two}>
          <Objectives title="Your assignments" items={board.objectives} month={month} reload={changed} />
          <Outcomes board={board} />
        </div>
      )}
    </>
  )
}

function Announcements({ posts, reload }: { posts: Post[]; reload: () => void }) {
  const { me } = useMe()
  const [posting, setPosting] = useState(false)
  if (!posts.length && !me.can.announce) return null
  return (
    <Panel title="Announcements" actions={me.can.announce && <button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setPosting(true)}>Post announcement</button>}>
      {posts.length === 0 && <Quiet>No announcements right now.</Quiet>}
      {posts.map((post) => (
        <article key={post.id} className={styles.note}>
          <div className={styles.head}>
            <h3>{post.title}</h3>
            {post.canEdit && <Act work={(key) => send('DELETE', `/posts/${post.id}`, undefined, key).then(reload)} done="Taken down">Take down</Act>}
          </div>
          <p className={styles.body}>{post.body}</p>
          <span className={styles.sub}>{post.by.name}, {formatRelative(post.at)}</span>
        </article>
      ))}
      {posting && (
        <Form
          title="Post announcement"
          submit="Post"
          done="Posted"
          fields={[{ key: 'title', label: 'Title' }, { key: 'body', label: 'Message', type: 'area' }, { key: 'important', label: 'Keep it at the top', type: 'check' }, { key: 'expiresOn', label: 'Take down after', type: 'date', hint: 'Optional.' }]}
          note="Scouts and the board both see this here. Reports only say how many there were. Leave out anything about a particular person."
          onSave={(values, key) => send('POST', '/posts', { ...values, kind: 'announcement' }, key).then(reload)}
          onClose={() => setPosting(false)}
        />
      )}
    </Panel>
  )
}

function Targets({ cards, month, scout, reload }: { cards: TargetCard[]; month: string; scout: string | null; reload: () => void }) {
  const { me } = useMe()
  const [editing, setEditing] = useState(false)
  const official = me.can.set_targets
  return (
    <section aria-label="Targets">
      <div className={styles.head}>
        <h2>{scout ? 'Your monthly targets' : 'Team monthly targets'}</h2>
        {(official || scout) && <button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setEditing(true)}>{official ? 'Edit targets' : 'Propose targets'}</button>}
      </div>
      <Stats items={cardStats(cards)} />
      {editing && <TargetForm month={month} scout={scout} official={official} onDone={reload} onClose={() => setEditing(false)} />}
    </section>
  )
}
export function TargetForm({ month, scout, official, onDone, onClose }: { month: string; scout: string | null; official: boolean; onDone: () => void; onClose: () => void }) {
  const { data } = useScouting<{ items: TargetCard[] }>(`/targets?month=${month}${scout ? `&scout=${encodeURIComponent(scout)}` : ''}`)
  if (!data) return null
  return (
    <Form
      title={`Targets for ${monthText(month)}`}
      submit={official ? 'Save targets' : 'Send to the Head'}
      done={official ? 'Targets saved' : 'Sent for approval'}
      initial={Object.fromEntries(data.items.map((card) => [card.metric, card.proposed ?? card.target ?? '']))}
      fields={METRICS.map((metric) => ({ key: metric, label: METRIC_LABELS[metric], type: 'number' as const }))}
      note={official ? 'Leave one empty to have no target for it.' : 'These count once the Head of Scouting sets them.'}
      onSave={(values, key) => send('PUT', '/targets', { month, scoutEmail: scout, targets: Object.fromEntries(Object.entries(values).map(([metric, value]) => [metric, value === '' ? null : Number(value)])) }, key).then(onDone)}
      onClose={onClose}
    />
  )
}
function Proposals({ board, reload }: { board: Dashboard; reload: () => void }) {
  return (
    <Panel title="Proposed targets">
      <ul className={styles.rows}>
        {board.proposals.map((row) => (
          <li key={`${row.scout.email}${row.metric}`}>
            <span className={styles.grow}>{row.scout.name}: {METRIC_LABELS[row.metric]} {row.proposed}<span className={styles.sub}>{row.target === null ? 'No target now' : `Now ${row.target}`}</span></span>
            <Act done="Set" work={(key) => send('PUT', '/targets', { month: board.month, scoutEmail: row.scout.email, targets: { [row.metric as Metric]: row.proposed } }, key).then(reload)}>Approve</Act>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

/** What each thing on the queue is: its own icon and color, so a glance down the list tells them apart. */
const KIND: Record<QueueKind, [label: string, icon: Icon]> = {
  task: ['Next step', CheckIcon],
  trov: ['Trov', CodeIcon],
  meeting: ['Meeting', PeopleIcon],
  missing_step: ['Set a next step', AlertIcon],
  unassigned: ['Unassigned', PersonIcon],
  request: ['Request', SendIcon],
  opportunity: ['Opportunity', RocketIcon],
  content: ['Content', TrophyIcon],
  event: ['Event', CalendarIcon],
  objective: ['Objective', PipelineIcon],
  target: ['Target', ActivityIcon],
}
function Kind({ kind }: { kind: QueueKind }) {
  const [label, Mark] = KIND[kind]
  return <span className={styles.kind} data-kind={kind}><Mark />{label}</span>
}
function Queue({ items, team, reload }: { items: QueueItem[]; team: boolean; reload: () => void }) {
  const [adding, setAdding] = useState(false)
  const [all, setAll] = useState(false)
  const few = team ? 5 : 8
  const shown = all ? items : items.slice(0, few)
  return (
    <Panel
      title={team ? 'Overall work queue' : 'Your work queue'}
      actions={<><button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setAdding(true)}>Add work</button>{!team && <Link className={`${ui.ghost} ${ui.small}`} to="/admin/scouting/directory?scope=mine">View my directory</Link>}</>}
    >
      {items.length === 0 && <Quiet>Nothing waiting. Next steps, requests, reviews and due dates land here by themselves.</Quiet>}
      <ul className={styles.rows}>
        {shown.map((item) => (
          <li key={item.key}>
            <div className={styles.grow}>
              {item.to ? <Link className={styles.name} to={item.to}>{item.title}</Link> : item.href ? <a className={styles.name} href={item.href} target="_blank" rel="noreferrer">{item.title}</a> : item.title}
              {item.detail && <span className={styles.sub}>{item.detail}</span>}
            </div>
            {item.dueOn && <span className={item.overdue ? styles.late : ui.dim}>{item.overdue ? 'Overdue, ' : ''}{dayText(item.dueOn)}</span>}
            {team && <span className={ui.dim}>{item.owner?.name ?? 'Nobody yet'}</span>}
            <Kind kind={item.kind} />
            <span className={styles.slot}>{item.task && <Act done="Done" title={`Mark “${item.title}” done`} work={(key) => send('PATCH', `/tasks/${item.task!.id}`, { version: item.task!.version, done: true }, key).then(reload)}>Done</Act>}</span>
          </li>
        ))}
      </ul>
      {items.length > few && <button type="button" className={`${ui.ghost} ${ui.small}`} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${items.length}`}</button>}
      {adding && <TaskForm onDone={reload} onClose={() => setAdding(false)} />}
    </Panel>
  )
}

/** Where everyone is, one track at a time. */
function Pipeline({ board }: { board: Dashboard }) {
  const [track, setTrack] = useState<'builder' | 'prospect'>('builder')
  const builder = track === 'builder'
  return (
    <Panel title={builder ? 'Builder outreach' : 'Prospect development'} actions={<Tabs label="Track" value={track} onChange={setTrack} options={[['builder', 'Builders'], ['prospect', 'Prospects']]} />}>
      <div><Bars counts={board.pipeline?.[track] ?? {}} stages={builder ? BUILDER_STAGES : PROSPECT_STAGES} list={`${track}s`} /></div>
    </Panel>
  )
}

/** The parts of running the team that aren't needed on every visit, one at a time. */
function More({ board, month, reload }: { board: Dashboard; month: string; reload: () => void }) {
  const [tab, setTab] = useState<'assignments' | 'focus' | 'reports'>('assignments')
  const open = board.objectives.filter((item) => !item.done).length
  return (
    <section aria-label="Running the team" className={styles.stack}>
      <Tabs label="Running the team" value={tab} onChange={setTab} options={[['assignments', open ? `Assignments (${open})` : 'Assignments'], ['focus', 'Monthly focus'], ['reports', 'Reports']]} />
      {tab === 'assignments' ? <Objectives title="Team assignments" items={board.objectives} month={month} reload={reload} /> : tab === 'focus' ? <Focus items={board.focus} month={month} reload={reload} /> : <ReportPanel schedules={board.reports} reload={reload} />}
    </section>
  )
}

function Bars({ counts, stages, list }: { counts: Record<string, number>; stages: readonly string[]; list: string }) {
  const all = [...stages, 'closed']
  const max = Math.max(1, ...all.map((stage) => counts[stage] ?? 0))
  return all.map((stage) => (
    <div key={stage} className={styles.bar}>
      <Link className={styles.name} to={`/admin/scouting/directory?list=${list}&scope=team&stage=${stage}${stage === 'closed' ? '&archived=1' : ''}`}>{STAGE_LABELS[stage]}</Link>
      <span className={styles.track} aria-hidden="true"><span style={{ width: `${((counts[stage] ?? 0) / max) * 100}%` }} /></span>
      <b>{counts[stage] ?? 0}</b>
    </div>
  ))
}

function Outcomes({ board, team }: { board: Dashboard; team?: boolean }) {
  const { attendance, returning, openOpportunities, connections } = board.outcomes
  const scope = team ? '&scope=team' : '&scope=mine'
  const rows = [['Event attendance', attendance], ['Returning builders', returning], ['Open support opportunities', openOpportunities], ['Confirmed connections', connections]] as const
  return (
    <Panel
      title={team ? 'Outcomes so far' : 'Your outcomes'}
      actions={<><Link className={`${ui.ghost} ${ui.small}`} to={`/admin/scouting/directory?list=engagement${scope}`}>Attendance</Link><Link className={`${ui.ghost} ${ui.small}`} to={`/admin/scouting/directory?list=opportunities${scope}`}>Opportunities</Link></>}
    >
      <ul className={styles.rows}>{rows.map(([label, value]) => <li key={label}><span className={styles.grow}>{label}</span><b className={ui.num}>{value}</b></li>)}</ul>
      <Quiet>So far, not only this month.</Quiet>
    </Panel>
  )
}

export function Objectives({ title, items, month, reload, assignTo }: { title: string; items: Objective[]; month: string; reload: () => void; assignTo?: string }) {
  const { me } = useMe()
  const mates = useMates()
  const [adding, setAdding] = useState(false)
  return (
    <Panel title={title} actions={<button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setAdding(true)}>{me.can.set_targets ? 'Assign' : 'Add objective'}</button>}>
      {items.length === 0 && <Quiet>No objectives for {monthText(month)}.</Quiet>}
      <ul className={styles.rows}>
        {items.map((item) => (
          <li key={item.id}>
            <div className={styles.grow}>{item.title}{item.detail && <span className={styles.sub}>{item.detail}</span>}<span className={styles.sub}>{[item.owner?.name, item.dueOn && `due ${dayText(item.dueOn)}`, item.proposedTo && `offered to ${item.proposedTo.name}`].filter(Boolean).join(' · ')}</span></div>
            {item.done && <State tone="good">Done</State>}
            {item.canEdit && <Act work={(key) => send('PATCH', `/objectives/${item.id}`, { version: item.version, done: !item.done }, key).then(reload)}>{item.done ? 'Reopen' : 'Mark done'}</Act>}
          </li>
        ))}
      </ul>
      {adding && (
        <Form
          title="Create objective"
          submit="Create"
          done="Created"
          initial={{ ownerEmail: assignTo ?? me.email }}
          fields={[{ key: 'title', label: 'Objective' }, { key: 'detail', label: 'Details', type: 'area' }, { key: 'ownerEmail', label: 'For', options: mateOptions(mates) }, { key: 'dueOn', label: 'By', type: 'date' }]}
          note={me.can.set_targets ? undefined : 'For someone else, it’s an offer: theirs once they or the Head of Scouting say yes.'}
          onSave={(values, key) => send('POST', '/objectives', { ...values, month }, key).then(reload)}
          onClose={() => setAdding(false)}
        />
      )}
    </Panel>
  )
}

function Focus({ items, month, reload }: { items: Objective[]; month: string; reload: () => void }) {
  const { me } = useMe()
  const [adding, setAdding] = useState(false)
  return (
    <Panel title="Team monthly focus" actions={me.can.set_targets && <button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setAdding(true)}>Add</button>}>
      {items.length === 0 && <Quiet>No focus set for {monthText(month)}.</Quiet>}
      <ul className={styles.rows}>
        {items.map((item) => (
          <li key={item.id}>
            <div className={styles.grow}>{item.title}{item.detail && <span className={styles.sub}>{item.detail}</span>}</div>
            {item.canEdit && <Act work={(key) => send('PATCH', `/objectives/${item.id}`, { version: item.version, archived: true }, key).then(reload)}>Remove</Act>}
          </li>
        ))}
      </ul>
      {adding && <Form title="Add a focus" submit="Add" done="Added" fields={[{ key: 'title', label: 'Focus' }, { key: 'detail', label: 'Details', type: 'area' }]} onSave={(values, key) => send('POST', '/objectives', { ...values, month, ownerEmail: null }, key).then(reload)} onClose={() => setAdding(false)} />}
    </Panel>
  )
}
