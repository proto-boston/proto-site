import { useState } from 'react'
import { Link } from 'react-router'
import { EVIDENCE_FOR, EVIDENCE_LABELS, INTEREST_LABELS, OPPORTUNITY_STATUS_LABELS, OPPORTUNITY_STATUSES, OPPORTUNITY_TYPE_LABELS, OPPORTUNITY_TYPES, type Opportunity } from '../../../shared/scouting'
import ui from '../admin.module.css'
import { dayText, send, todayIn, useMe, useParams, useScouting } from './lib'
import { Act, Drawer, Form, Panel, Pick, Problem, Quiet, State, Stats, type Values } from './parts'
import styles from './scouting.module.css'
import { opportunityTone } from './tones'

export function OpportunityList({ team }: { team: boolean }) {
  const { get, set } = useParams()
  const status = get('status')
  const { data, error, reload } = useScouting<{ items: Opportunity[]; totals: Record<'open' | 'awaiting' | 'arranged' | 'connected', number> }>(`/opportunities?scope=${team ? 'team' : 'mine'}&status=${status}&type=${get('type')}`)
  const open = Number(get('opportunity'))
  return (
    <section aria-label="Opportunities">
      {data && <Stats items={[{ label: 'Open opportunities', value: data.totals.open }, { label: 'Awaiting review', value: data.totals.awaiting }, { label: 'Introductions arranged', value: data.totals.arranged }, { label: 'Confirmed connections', value: data.totals.connected }]} />}
      <div className={styles.filters} style={{ marginBlock: 12 }}>
        <Pick label="Stage" value={status} onChange={(value) => set({ status: value }, true)} options={[['', 'All stages'], ...OPPORTUNITY_STATUSES.map((entry) => [entry, OPPORTUNITY_STATUS_LABELS[entry]] as const)]} />
        <Pick label="Type" value={get('type')} onChange={(value) => set({ type: value }, true)} options={[['', 'All types'], ...OPPORTUNITY_TYPES.map((entry) => [entry, OPPORTUNITY_TYPE_LABELS[entry]] as const)]} />
      </div>
      <Problem>{error?.message}</Problem>
      {data && (
        <div className={ui.panelFlush}>
          {data.items.length === 0 ? <div className={ui.empty}><h2>No opportunities match</h2><p>Track one from a builder’s or prospect’s record.</p></div> : (
            <table className={`${ui.table} ${styles.cards}`}>
              <thead><tr>{['Opportunity', 'Person', 'Interest', 'Status', 'Owner', 'Outcome or next step'].map((title) => <th key={title} scope="col">{title}</th>)}</tr></thead>
              <tbody>{data.items.map((item) => (
                <tr key={item.id}>
                  <td><button type="button" className={styles.name} onClick={() => set({ opportunity: item.id })}>{item.title}</button><span className={styles.sub}>{OPPORTUNITY_TYPE_LABELS[item.type]}</span></td>
                  <td data-label="Person">{item.person}</td>
                  <td data-label="Interest">{INTEREST_LABELS[item.interest]}</td>
                  <td data-label="Status"><State tone={opportunityTone[item.status]}>{OPPORTUNITY_STATUS_LABELS[item.status]}</State></td>
                  <td data-label="Owner">{item.owner.name}<span className={styles.sub}>{item.dueOn ? dayText(item.dueOn) : 'No due date'}</span></td>
                  <td data-label="Outcome">{item.outcome || item.nextStep || <span className={ui.dim}>Not recorded</span>}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      )}
      <Quiet after>A review, an introduction and a connection are separate steps. None of them gives anyone access or membership.</Quiet>
      {open > 0 && <OpportunityDrawer key={open} id={open} onClose={() => { set({ opportunity: null }); reload() }} />}
    </section>
  )
}

/** On a person's record. */
export function OpportunityRows({ items }: { items: Opportunity[] }) {
  if (!items.length) return <Quiet>None yet.</Quiet>
  return (
    <ul className={styles.rows}>{items.map((item) => (
      <li key={item.id}>
        <span className={styles.grow}><Link className={styles.name} to={`/admin/scouting/directory?list=opportunities&scope=team&opportunity=${item.id}`}>{item.title}</Link><span className={styles.sub}>{[OPPORTUNITY_TYPE_LABELS[item.type], item.owner.name, item.outcome || INTEREST_LABELS[item.interest]].join(' · ')}</span></span>
        <State tone={opportunityTone[item.status]}>{OPPORTUNITY_STATUS_LABELS[item.status]}</State>
      </li>
    ))}</ul>
  )
}

export function OpportunityCreate({ trackId, onDone, onClose }: { trackId: number; onDone: () => void; onClose: () => void }) {
  const { me } = useMe()
  return (
    <Form
      title="Track opportunity"
      submit="Add"
      done="Added"
      fields={[
        { key: 'title', label: 'Opportunity', placeholder: 'Technical mentorship' },
        { key: 'type', label: 'Type', options: OPPORTUNITY_TYPES.map((type) => [type, `${OPPORTUNITY_TYPE_LABELS[type]}${me.settings.opportunities[type].review ? ' (needs a review)' : ''}`]) },
        { key: 'context', label: 'Context', type: 'area', hint: 'Whoever reviews it reads this.' },
        { key: 'nextStep', label: 'Next step' },
        { key: 'dueOn', label: 'By', type: 'date' },
      ]}
      onSave={(values, key) => send('POST', '/opportunities', { ...values, trackId }, key).then(onDone)}
      onClose={onClose}
    />
  )
}

function OpportunityDrawer({ id, onClose }: { id: number; onClose: () => void }) {
  const { data, error, reload } = useScouting<{ item: Opportunity }>(`/opportunities/${id}`)
  const [dialog, setDialog] = useState<'edit' | 'interest' | 'back' | 'connect' | 'close' | null>(null)
  if (!data) return <Drawer title={error ? 'Not found' : 'Loading…'} onClose={onClose}>{error && <Quiet>This doesn’t exist, or it isn’t yours to open.</Quiet>}</Drawer>
  const item = data.item
  const step = (body: object) => (key: string) => send<{ item: Opportunity | null }>('POST', `/opportunities/${id}/step`, { version: item.version, ...body }, key).then((reply) => (reply.item ? reload() : onClose()))
  const close = () => setDialog(null)
  const button = (label: string, to: typeof dialog) => <button type="button" className={`${ui.button} ${ui.small}`} onClick={() => setDialog(to)}>{label}</button>
  const ready = item.interest === 'confirmed'
  const live = item.status !== 'connected' && item.status !== 'closed'
  return (
    <Drawer title={item.title} kicker={OPPORTUNITY_TYPE_LABELS[item.type]} onClose={onClose}>
      <div className={styles.actions}><State tone={opportunityTone[item.status]}>{OPPORTUNITY_STATUS_LABELS[item.status]}</State><span className={ui.dim}>For {item.person}, with {item.owner.name}</span></div>
      <Panel title="Details" actions={item.canEdit && live && button('Edit', 'edit')}>
        <dl className={styles.facts}>
          <dt>Interest</dt><dd>{INTEREST_LABELS[item.interest]}{item.interestScope && `: ${item.interestScope}`}{item.withdrawnOn && ` (withdrawn ${dayText(item.withdrawnOn)})`}</dd>
          <dt>Next step</dt><dd>{item.nextStep || 'Not set'}{item.dueOn && `, by ${dayText(item.dueOn)}`}</dd>
          {item.outcome && <><dt>Outcome</dt><dd>{item.outcome} ({dayText(item.connectedOn)})</dd><dt>Evidence</dt><dd>{item.evidence}</dd></>}
        </dl>
        {item.context && <p className={styles.body}>{item.context}</p>}
      </Panel>
      {item.canApprove && <Panel title="Your review"><Quiet>Approving lets the introduction go ahead. It gives no access to anything.</Quiet><div className={styles.actions}><Act primary done="Approved" work={step({ step: 'approve' })}>Approve</Act>{button('Send back', 'back')}</div></Panel>}
      {item.canEdit && (
        <Panel title="Move it along">
          <div className={styles.actions}>
            {live && button('Record interest', 'interest')}
            {item.status === 'needs_discussion' && (item.reviewRequired ? <Act primary disabled={!ready} title={ready ? undefined : 'Record that they’re interested first'} done="Sent for review" work={step({ step: 'request_review' })}>Request review</Act> : <Act primary disabled={!ready} title={ready ? undefined : 'Record that they’re interested first'} done="Arranged" work={step({ step: 'arrange' })}>Introduction arranged</Act>)}
            {item.status === 'needs_discussion' && !item.reviewRequired && <Act disabled={!ready} done="Sent for review" work={step({ step: 'request_review' })}>Ask for a review anyway</Act>}
            {item.status === 'approved' && <Act primary done="Arranged" work={step({ step: 'arrange' })}>Introduction arranged</Act>}
            {item.status === 'arranged' && button('It happened', 'connect')}
            {live && button('Close', 'close')}
            {item.status === 'closed' && <Act done="Open again" work={step({ step: 'reopen' })}>Open again</Act>}
          </div>
          {item.status === 'review_requested' && !item.canApprove && <Quiet>Waiting on a review by someone else.</Quiet>}
        </Panel>
      )}
      {dialog === 'edit' && <Form title="Edit opportunity" submit="Save" done="Saved" initial={{ title: item.title, context: item.context, nextStep: item.nextStep, dueOn: item.dueOn ?? '' }} fields={[{ key: 'title', label: 'Opportunity' }, { key: 'context', label: 'Context', type: 'area' }, { key: 'nextStep', label: 'Next step' }, { key: 'dueOn', label: 'By', type: 'date' }]} onSave={(values, key) => send('PATCH', `/opportunities/${id}`, { ...values, dueOn: values.dueOn || null, version: item.version }, key).then(reload)} onClose={close} />}
      {dialog === 'interest' && <Form title="Their interest" submit="Save" done="Saved" initial={{ interest: ready ? 'withdrawn' : 'confirmed', on: todayIn(), scope: item.interestScope }} fields={[{ key: 'interest', label: 'They', options: [['confirmed', 'Said yes'], ['declined', 'Said no'], ...(ready ? [['withdrawn', 'Changed their mind'] as const] : []), ['not_confirmed', 'Haven’t said']] }, { key: 'scope', label: 'What exactly did they say yes to?', type: 'area', when: (values) => values.interest === 'confirmed' }, { key: 'on', label: 'When', type: 'date' }]} note={['review_requested', 'approved'].includes(item.status) ? 'Anything but yes sends this back to the start.' : undefined} onSave={(values, key) => send('POST', `/opportunities/${id}/interest`, { ...values, version: item.version }, key).then(reload)} onClose={close} />}
      {dialog === 'back' && <Form title="Send it back" submit="Send back" done="Sent back" fields={[{ key: 'comment', label: 'What’s missing?', type: 'area' }]} onSave={(values, key) => step({ step: 'send_back', ...values })(key)} onClose={close} />}
      {dialog === 'close' && <Form title="Close this opportunity" submit="Close" done="Closed" fields={[{ key: 'reason', label: 'Why?', options: [['not_proceeding', 'Not going ahead'], ['declined', 'They declined'], ['interest_withdrawn', 'They changed their mind'], ['not_approved', 'Not approved'], ['other', 'Something else']] }]} onSave={(values, key) => step({ step: 'close', ...values })(key)} onClose={close} />}
      {dialog === 'connect' && <Connect item={item} onSave={(body, key) => step({ step: 'connect', ...body })(key)} onClose={close} />}
    </Drawer>
  )
}

function Connect({ item, onSave, onClose }: { item: Opportunity; onSave: (body: object, key: string) => Promise<unknown>; onClose: () => void }) {
  const { data } = useScouting<Record<string, { id: number; label: string }[]>>(`/opportunities/${item.id}/evidence`)
  if (!data) return null
  const written = (values: Values) => values.evidenceKind === 'meeting' || values.evidenceKind === 'statement'
  return (
    <Form
      title="Record the connection"
      submit="Mark connected"
      done="Connected"
      initial={{ on: todayIn() }}
      fields={[
        { key: 'on', label: 'When it happened', type: 'date' },
        { key: 'outcome', label: 'How did it go?', type: 'area' },
        { key: 'evidenceKind', label: 'What shows it happened?', options: EVIDENCE_FOR[item.type].map((kind) => [kind, EVIDENCE_LABELS[kind]]) },
        { key: 'evidenceText', label: 'Describe it', type: 'area', when: written },
        ...EVIDENCE_FOR[item.type].filter((kind) => kind !== 'meeting' && kind !== 'statement').map((kind) => ({ key: `ref_${kind}`, label: 'Which one?', options: [['', data[kind]?.length ? 'Pick one' : 'None recorded for them yet'], ...(data[kind] ?? []).map((entry) => [String(entry.id), entry.label] as const)] as const, when: (values: Values) => values.evidenceKind === kind })),
      ]}
      onSave={(values, key) => onSave({ on: values.on, outcome: values.outcome, evidenceKind: values.evidenceKind, evidenceText: values.evidenceText ?? '', evidenceRef: Number(values[`ref_${String(values.evidenceKind)}`]) || null }, key)}
      onClose={onClose}
    />
  )
}
