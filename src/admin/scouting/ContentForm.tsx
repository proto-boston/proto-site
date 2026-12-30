import { CHANNEL_LABELS, CHANNELS, CONTENT_KIND_LABELS, CONTENT_KINDS, CONTENT_PURPOSE_LABELS, CONTENT_PURPOSES, type ContentRecord } from '../../../shared/scouting'
import { send, useMe, useScouting } from './lib'
import { Form, type Values } from './parts'

/** Submit something for review: a post, a spotlight, or a nomination for the Wins Wall. */
export function NewContent({ about, nomination, trov, onDone, onClose }: { about?: { id: number; name: string }; nomination?: boolean; trov?: boolean; onDone: (item: ContentRecord) => void; onClose: () => void }) {
  const { me } = useMe()
  const scout = ['scout', 'head', 'admin'].includes(me.role ?? '')
  const people = useScouting<{ items: { id: number; name: string }[] }>(scout && !about ? '/people/mine' : null).data?.items ?? []
  const events = useScouting<{ items: { id: number; title: string; date: string }[] }>(scout ? '/events' : null).data?.items ?? []
  const social = (values: Values) => values.kind !== 'win_nomination'
  return (
    <Form
      title={nomination ? `Nominate ${about?.name ?? 'a builder'}` : trov ? 'Link Trov artifact' : 'Submit content'}
      submit="Submit for review"
      done="Submitted for review"
      initial={{ kind: nomination ? 'win_nomination' : 'photo', channel: 'instagram', contactId: about ? String(about.id) : '', source: trov ? 'trov' : 'none' }}
      fields={[
        { key: 'title', label: nomination ? 'What did they do?' : 'Title' },
        ...(nomination ? [] : [{ key: 'kind', label: 'Type', options: CONTENT_KINDS.map((kind) => [kind, CONTENT_KIND_LABELS[kind]] as const) }]),
        { key: 'purpose', label: 'For', options: CONTENT_PURPOSES.filter((purpose) => purpose !== 'win').map((purpose) => [purpose, CONTENT_PURPOSE_LABELS[purpose]] as const), when: (values: Values) => !nomination && social(values) },
        { key: 'channel', label: 'Channel', options: CHANNELS.map((channel) => [channel, CHANNEL_LABELS[channel]] as const), when: (values: Values) => !nomination && social(values) },
        { key: 'body', label: nomination ? 'What happened, and how do we know?' : 'Caption or details', type: 'area' as const },
        { key: 'source', label: 'The asset', options: [['none', me.uploads ? 'None yet, I’ll add it after' : 'None yet'], ['trov', 'A Trov ticket or artifact'], ['link', 'A link']] as const },
        { key: 'reference', label: 'Trov ticket or artifact', hint: 'A ticket number like 58, or a trov.dev link. The file stays in Trov.', when: (values: Values) => values.source === 'trov' },
        { key: 'url', label: 'Link', type: 'url' as const, when: (values: Values) => values.source === 'link' },
        ...(about || !scout ? [] : [{ key: 'contactId', label: 'About', options: [['', 'Nobody in particular'], ...people.map((person) => [String(person.id), person.name] as const)] as const, hint: 'They’ll need to agree before it goes out.' }]),
        ...(scout ? [{ key: 'eventId', label: 'Event', options: [['', 'None'], ...events.map((event) => [String(event.id), `${event.title}, ${event.date}`] as const)] as const }] : []),
      ]}
      note="Someone else reviews it. Nothing is posted from here."
      onSave={(values, key) =>
        send<{ item: ContentRecord }>('POST', '/content', {
          title: values.title,
          body: values.body,
          kind: nomination ? 'win_nomination' : values.kind,
          purpose: values.purpose ?? 'win',
          channel: values.channel ?? 'wins_wall',
          contactId: about?.id ?? (Number(values.contactId) || null),
          eventId: Number(values.eventId) || null,
          assets: values.source === 'trov' ? [{ kind: 'trov', reference: values.reference }] : values.source === 'link' ? [{ kind: 'link', url: values.url }] : [],
        }, key).then((reply) => onDone(reply.item))
      }
      onClose={onClose}
    />
  )
}
