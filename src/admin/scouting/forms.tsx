import { useState } from 'react'
import { useNavigate } from 'react-router'
import { CONVERSATION_KINDS, CONVERSATION_LABELS, ENGAGEMENT_LABELS, ENGAGEMENT_STATUSES, FOUND_LABELS, REQUEST_TYPE_LABELS, REQUEST_TYPES, type FoundPerson, type PersonRecord, type RecordRef } from '../../../shared/scouting'
import ui from '../admin.module.css'
import type { ControlProps } from '../components/Field'
import type { PickedPerson, PickerSource } from '../components/PersonPicker'
import { useToast } from '../lib/toast'
import { useApi } from '../pages/people/useApi'
import { mateOptions, text, useMates } from './helpers'
import { send, todayIn, useMe, useScouting } from './lib'
import { Chooser, Form, Tabs, type FormField, type Values } from './parts'

// The forms more than one page opens.

/** Everyone Proto knows, not only People: leads and anyone who has signed up for something. */
const KNOWN: PickerSource = {
  path: (query) => `/admin/scouting/find?q=${encodeURIComponent(query)}`,
  read: (data) =>
    (data as { items: FoundPerson[] }).items.map((item) => ({
      key: item.key,
      name: item.name,
      detail: [item.tracks.length ? `Already in Scouting (${item.tracks.join(' and ')})` : item.from.map((from) => FOUND_LABELS[from] ?? 'Contact').join(', '), item.email, item.unsubscribed && 'unsubscribed from list email'].filter(Boolean).join(' · '),
    })),
}

export function AddRecord({ person: sent, onClose }: { person: PickedPerson | null; onClose: () => void }) {
  const { me } = useMe()
  const mates = useMates()
  const navigate = useNavigate()
  const toast = useToast()
  const [type, setType] = useState<'person' | 'organization' | 'collaboration'>('person')
  const [possible, setPossible] = useState(false)
  const orgs = useApi<{ items: { id: number; name: string }[] }>(type === 'organization' ? '/admin/orgs' : null).data?.items ?? []
  const lead = me.can.assign
  const person = type === 'person'
  const fields: FormField[] = [
    { key: 'type', label: 'Record type', render: () => <Tabs label="Record type" value={type} onChange={setType} options={[['person', 'Person'], ['organization', 'Campus organization'], ['collaboration', 'Collaboration']]} /> },
    ...(person ? [{ key: 'personKey', label: 'Already known to Proto?', hint: 'Search members, contacts, leads and sign-ups first. Leave empty for someone new.', render: (control: ControlProps, _value: Values[string], set: (value: Values[string]) => void) => <Chooser control={control} source={KNOWN} initial={sent} onPick={(picked) => set(picked?.key ?? '')} /> }] : []),
    ...(type === 'organization' ? [{ key: 'orgId', label: 'Organization', options: [['', 'Someone new'], ...orgs.map((org) => [String(org.id), org.name] as const)] as const }] : []),
    { key: person ? 'name' : 'title', label: person ? 'Name' : 'Name or title', when: (values) => !values.personKey && !values.orgId },
    { key: 'project', label: 'Project or focus', placeholder: 'What are they working on?' },
    ...(person
      ? ([
          { key: 'email', label: 'Email', type: 'email', hint: 'Only if you know it. Never guess one.', when: (values) => !values.personKey },
          { key: 'url', label: 'Public profile or project', type: 'url', placeholder: 'https://' },
          { key: 'track', label: 'Track', options: [['builder', 'Builder outreach'], ['prospect', 'Prospect development'], ['both', 'Both']] },
        ] satisfies FormField[])
      : []),
    { key: 'ownerEmail', label: 'Scout', options: mateOptions(mates, lead ? 'Unassigned' : undefined), hint: lead ? undefined : 'Picking someone else asks them first. It’s yours until they accept.' },
    { key: 'source', label: 'Source', placeholder: 'Hackathon, referral, public project' },
    { key: 'nextStep', label: 'Next step' },
    { key: 'nextDue', label: 'By', type: 'date', when: (values) => Boolean(values.nextStep) },
    ...(possible ? [{ key: 'confirmNew', label: 'This is a different person', type: 'check', hint: 'Someone in People looks the same. If it’s them, pick them above instead.' } as const] : []),
  ]
  return (
    <Form
      title="Add record"
      submit="Add"
      fields={fields}
      initial={{ ownerEmail: me.email, personKey: sent?.key ?? '' }}
      onClose={onClose}
      onSave={async (values, key) => {
        const { type: _type, track, personKey, orgId, ownerEmail, ...rest } = values
        const owner = { ownerEmail: text(ownerEmail) || null, nextDue: text(rest.nextDue) }
        if (!person) {
          const reply = await send<{ item: { id: number }; proposed: boolean }>('POST', '/campus', { ...rest, ...owner, kind: type, ...(orgId && { orgId: Number(orgId) }) }, key)
          toast(reply.proposed ? 'Added. They’ve been asked to take it on.' : 'Added')
          return navigate(`/admin/scouting/directory?list=campus&campus=${reply.item.id}`)
        }
        try {
          const reply = await send<{ item?: PersonRecord; pending?: boolean; message?: string; existing?: boolean; proposed?: boolean }>('POST', '/people', { ...rest, ...owner, tracks: track === 'both' ? ['builder', 'prospect'] : [track], ...(personKey && { personKey }) }, key)
          toast(reply.pending ? { text: reply.message ?? '', tone: 'info' } : reply.existing ? 'They’re already here' : reply.proposed ? 'Added. They’ve been asked to take it on.' : 'Added')
          if (reply.item) navigate(`/admin/scouting/directory?list=${track === 'prospect' ? 'prospects' : 'builders'}&person=${reply.item.id}`)
        } catch (error) {
          if (error instanceof Error && 'issues' in error && (error.issues as Record<string, string>).possible) setPossible(true)
          throw error
        }
      }}
    />
  )
}

export function ConversationForm({ path, canShare, corrects, onDone, onClose }: { path: string; canShare: boolean; corrects?: { id: number; kind: string; happenedOn: string; body: string }; onDone: () => void; onClose: () => void }) {
  return (
    <Form
      title={corrects ? 'Correct this entry' : 'Log a conversation'}
      submit="Save"
      done="Saved"
      initial={corrects ? { kind: corrects.kind, happenedOn: corrects.happenedOn, body: corrects.body } : { happenedOn: todayIn(), kind: 'meeting' }}
      fields={[
        { key: 'kind', label: 'Kind', options: CONVERSATION_KINDS.map((kind) => [kind, CONVERSATION_LABELS[kind]]) },
        { key: 'happenedOn', label: 'Day', type: 'date' },
        { key: 'body', label: 'What happened?', type: 'area' },
        ...(canShare && !corrects ? [{ key: 'alsoShare', label: 'Also add it to the shared activity log', type: 'check' as const, hint: 'Everyone in the portal can read that. Otherwise it stays with this record’s scouts.', when: (values: Values) => values.kind !== 'note' }] : []),
      ]}
      note={canShare ? undefined : 'Only this person’s scouts and the Head of Scouting can read this.'}
      onSave={(values, key) => send('POST', path, { ...values, ...(corrects && { correctsId: corrects.id }) }, key).then(onDone)}
      onClose={onClose}
    />
  )
}

export function TaskForm({ on, onDone, onClose }: { on?: { trackId?: number; campusId?: number; opportunityId?: number }; onDone: () => void; onClose: () => void }) {
  return (
    <Form
      title={on ? 'Add a next step' : 'Add work'}
      submit="Add"
      done="Added"
      fields={[
        { key: 'title', label: 'What needs doing?' },
        { key: 'dueOn', label: 'By', type: 'date' },
        ...(on
          ? []
          : ([
              { key: 'source', label: 'Where it comes from', options: [['scouting', 'Scouting'], ['trov', 'A Trov ticket'], ['meeting', 'A meeting']] },
              { key: 'reference', label: 'Ticket number or link', hint: 'Trov keeps the ticket. This only links to it.', when: (values) => values.source === 'trov' },
              { key: 'detail', label: 'Details', type: 'area' },
            ] satisfies FormField[])),
        { key: 'done', label: 'Already finished', type: 'check' },
      ]}
      onSave={(values, key) => send('POST', '/tasks', { ...values, ...on }, key).then(onDone)}
      onClose={onClose}
    />
  )
}

/** Ask another scout for something. A handoff or an exchange moves records once one person says yes. */
export function RequestForm({ to, record, type = 'general', onDone, onClose }: { to?: string; record?: RecordRef & { label: string }; type?: string; onDone?: () => void; onClose: () => void }) {
  const { me } = useMe()
  const mates = useMates().filter((mate) => mate.email !== me.email)
  const [recipient, setRecipient] = useState(to ?? '')
  const mine = useScouting<{ items: { kind: RecordRef['kind']; id: number; label: string }[] }>('/records').data?.items ?? []
  const theirs = useScouting<{ items: { kind: RecordRef['kind']; id: number; label: string }[] }>(recipient ? `/records?owner=${encodeURIComponent(recipient)}` : null).data?.items ?? []
  const choices = (items: typeof mine) => items.filter((item) => !(record && item.kind === record.kind && item.id === record.id)).map((item) => [`${item.kind}:${item.id}`, item.label] as const)
  const ref = (value: Values[string]) => {
    const [kind, id] = text(value).split(':')
    return id ? { kind, id: Number(id) } : null
  }
  const records = [['', 'None'], ...(record ? [[`${record.kind}:${record.id}`, record.label] as const] : []), ...choices(mine).map(([key, label]) => [key, `Yours: ${label}`] as const), ...choices(theirs).map(([key, label]) => [key, `Theirs: ${label}`] as const)] as const
  return (
    <Form
      title="Request help"
      submit="Send request"
      done="Request sent"
      initial={{ to: recipient, type, record: record ? `${record.kind}:${record.id}` : '', title: type === 'handoff' && record ? `Take on ${record.label}` : '' }}
      fields={[
        { key: 'to', label: 'To', render: (control, value, set) => <select {...control} className={ui.input} value={text(value)} onChange={(event) => { set(event.target.value); setRecipient(event.target.value) }}>{mateOptions(mates, 'Pick a scout').map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select> },
        { key: 'type', label: 'Type', options: REQUEST_TYPES.map((key) => [key, REQUEST_TYPE_LABELS[key]]) },
        { key: 'title', label: 'What do you need?' },
        { key: 'record', label: 'Related record', options: records, hint: 'They’ll see its name.' },
        { key: 'swap', label: 'In exchange for', options: [['', 'Pick one'], ...choices(theirs)], when: (values) => values.type === 'exchange' },
        { key: 'dueOn', label: 'By', type: 'date' },
        { key: 'context', label: 'Context', type: 'area' },
      ]}
      note="A handoff moves the record once they accept, or the Head of Scouting approves."
      onSave={(values, key) => send('POST', '/requests', { ...values, record: ref(values.record), swap: ref(values.swap) }, key).then(onDone)}
      onClose={onClose}
    />
  )
}

export function EngagementForm({ person, eventId, current, onDone, onClose }: { person?: { id: number; name: string }; eventId?: number; current?: { status: string; version: number }; onDone: () => void; onClose: () => void }) {
  const events = useScouting<{ items: { id: number; title: string; date: string }[] }>('/events').data?.items ?? []
  const people = useScouting<{ items: { id: number; name: string }[] }>(person ? null : '/people/mine').data?.items ?? []
  return (
    <Form
      title={person ? `Event activity: ${person.name}` : 'Record engagement'}
      submit="Save"
      done="Saved"
      initial={{ status: current?.status ?? 'invited', eventId: eventId ? String(eventId) : '' }}
      fields={[
        ...(person ? [] : [{ key: 'contactId', label: 'Person', options: [['', 'Pick someone'], ...people.map((item) => [String(item.id), item.name] as const)] as const }]),
        ...(eventId && current ? [] : [{ key: 'eventId', label: 'Event', options: [['', 'Pick an event'], ...events.map((event) => [String(event.id), `${event.title}, ${event.date}`] as const)] as const }]),
        { key: 'status', label: 'Status', options: ENGAGEMENT_STATUSES.map((status) => [status, ENGAGEMENT_LABELS[status]]) },
        { key: 'evidence', label: 'How do you know?', type: 'area', hint: 'Needed for attended: the check-in list, or who saw them. An RSVP isn’t attendance.' },
      ]}
      onSave={(values, key) => send('POST', '/engagement', { eventId: eventId ?? Number(values.eventId), contactId: person?.id ?? Number(values.contactId), status: values.status, evidence: values.evidence, ...(current && { version: current.version }) }, key).then(onDone)}
      onClose={onClose}
    />
  )
}

