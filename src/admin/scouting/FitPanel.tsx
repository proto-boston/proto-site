import { useState } from 'react'
import { FIT_CHOICES, type FitProfile, type FitSummary, type Meter, type PersonRecord, type TrackDetail } from '../../../shared/scouting'
import ui from '../admin.module.css'
import { FormDialog } from '../components/FormDialog'
import { useToast } from '../lib/toast'
import { dayText, send, todayIn, useMe, useParams, useSave, useScouting } from './lib'
import { Act, FitMeter, Panel, Pick, Quiet } from './parts'
import styles from './scouting.module.css'

// The Fit Meter on a person's record, reviewing the evidence behind it, and a profile's weights.

export function FitPanel({ person, track, reload }: { person: PersonRecord; track: TrackDetail; reload: () => void }) {
  const { me } = useMe()
  const { get } = useParams()
  const { data, reload: reloadProfiles } = useScouting<{ items: FitProfile[] }>('/fit/profiles')
  const usable = data?.items.filter((profile) => profile.trackKind === 'any' || profile.trackKind === track.kind) ?? []
  const [picked, setPicked] = useState(get('profile'))
  const [dialog, setDialog] = useState<'evidence' | 'weights' | 'new' | null>(null)
  const profile = usable.find((entry) => entry.key === picked) ?? usable[0]
  if (!profile) return null
  const summary = track.private!.fit.find((entry) => entry.profileKey === profile.key)
  const small = `${ui.button} ${ui.small}`
  return (
    <Panel title="Fit Meter" actions={<Pick label="Fit profile" value={profile.key} onChange={setPicked} options={usable.map((entry) => [entry.key, entry.official ? entry.name : `${entry.name} (yours)`])} />}>
      <FitMeter wide meter={summary?.meter ?? null} missing={summary?.missing} stale={summary?.staleEvidence} />
      <Quiet>Unknown isn’t a low rating. This helps decide where to look next; it never decides anything about a person.</Quiet>
      <div className={styles.actions}>
        <button type="button" className={small} onClick={() => setDialog('evidence')}>{summary?.meter.olderWeights ? 'Review with today’s weights' : 'Review evidence'}</button>
        {(profile.mine || me.can.manage_fit) && <button type="button" className={small} onClick={() => setDialog('weights')}>Adjust weights</button>}
        <button type="button" className={small} onClick={() => setDialog('new')}>New profile of my own</button>
        {profile.mine && <Act done="Put away" work={(key) => send('DELETE', `/fit/profiles/${profile.key}`, undefined, key).then(reloadProfiles)}>Put away</Act>}
      </div>
      {summary && summary.earlier.length > 0 && <details><summary>Earlier reviews</summary><ul className={styles.rows}>{summary.earlier.map((entry) => <li key={entry.id}><span className={styles.grow}>{entry.score === null ? 'Not enough evidence' : `${entry.score}/100`}<span className={styles.sub}>{entry.coverage}% evidence, {entry.by.name}, {dayText(entry.at)}</span></span></li>)}</ul></details>}
      {dialog === 'evidence' && <Evidence person={person} track={track} profile={profile} last={summary} onDone={reload} onClose={() => setDialog(null)} />}
      {(dialog === 'weights' || dialog === 'new') && <Weights base={profile} own={dialog === 'new'} onDone={(key) => { reloadProfiles(); reload(); setPicked(key) }} onClose={() => setDialog(null)} />}
    </Panel>
  )
}

interface Draft { rating: string; evidence: string; url: string; note: string; observedOn: string }

function Evidence({ person, track, profile, last, onDone, onClose }: { person: PersonRecord; track: TrackDetail; profile: FitProfile; last?: FitSummary; onDone: () => void; onClose: () => void }) {
  const save = useSave()
  const toast = useToast()
  const detail = track.private!
  // Evidence that has since gone (attendance past its year, a link taken off) has to be picked again.
  const still = new Set([...detail.artifacts.map((item) => `artifact:${item.id}`), ...detail.conversations.map((item) => `conversation:${item.id}`), ...person.engagement.filter((item) => item.status === 'attended').map((item) => `participation:${item.id}`)])
  const kept = (reference: string) => (still.has(reference) ? reference : '')
  // Start from the last review where the criteria are the same ones. New weights make new criteria, matched by order.
  const [draft, setDraft] = useState<Record<number, Draft>>(() =>
    Object.fromEntries(profile.criteria.map((criterion, index) => {
      const before = last && (last.answers.find((answer) => answer.criterionId === criterion.id) ?? (last.versionId !== profile.versionId ? last.answers[index] : undefined))
      return [criterion.id, { rating: before?.rating === null || before?.rating === undefined ? '' : String(before.rating), evidence: before?.evidenceKind === 'link' ? 'link' : before?.evidenceKind ? kept(`${before.evidenceKind}:${before.evidenceRef}`) : '', url: before?.evidenceUrl ?? '', note: before?.note ?? '', observedOn: before?.observedOn ?? todayIn() }]
    })),
  )
  const [tried, setTried] = useState<Meter | null>(null)
  const choices = [
    ['', 'Pick the evidence'],
    ...detail.artifacts.map((item) => [`artifact:${item.id}`, `Artifact: ${item.label}`] as const),
    ...detail.conversations.map((item) => [`conversation:${item.id}`, `Conversation, ${dayText(item.happenedOn)}`] as const),
    ...person.engagement.filter((item) => item.status === 'attended').map((item) => [`participation:${item.id}`, `Came to ${item.event.title}`] as const),
    ['link', 'A link'],
  ] as const
  const body = (preview: boolean) => ({
    versionId: profile.versionId,
    preview,
    answers: profile.criteria.map((criterion) => {
      const entry = draft[criterion.id]
      const [kind, ref] = entry.evidence.split(':')
      const known = entry.rating !== ''
      return { criterionId: criterion.id, rating: known ? Number(entry.rating) : null, evidenceKind: known && kind ? kind : null, evidenceRef: known && ref ? Number(ref) : null, evidenceUrl: known && kind === 'link' && entry.url ? entry.url : null, note: entry.note, observedOn: known ? entry.observedOn : '' }
    }),
  })
  const set = (id: number, change: Partial<Draft>) => { setTried(null); setDraft((prev) => ({ ...prev, [id]: { ...prev[id], ...change } })) }
  return (
    <FormDialog open title={`Evidence: ${profile.name}`} submitLabel="Save review" busy={save.busy} error={save.error && [save.error, ...Object.values(save.issues)].join(' ')} onClose={onClose} note={`The score shows once ${profile.minCoverage}% of the weight has evidence.`} onSubmit={() => void save.run((key) => send('POST', `/tracks/${track.id}/fit`, body(false), key)).then((ok) => { if (ok) { toast('Saved'); onDone(); onClose() } })}>
      {profile.criteria.map((criterion) => {
        const entry = draft[criterion.id]
        return (
          <fieldset key={criterion.id} className={styles.answer} style={{ border: 0, margin: 0, paddingInline: 0 }}>
            <legend>{criterion.label}, weight {criterion.weight}</legend>
            <Quiet>{criterion.guidance}</Quiet>
            <Pick label={`Rating for ${criterion.label}`} value={entry.rating} onChange={(rating) => set(criterion.id, { rating })} options={[['', 'Unknown'], ...FIT_CHOICES.map((choice) => [String(choice.value), `${choice.label}: ${choice.hint.toLowerCase()}`] as const)]} />
            {entry.rating !== '' && (
              <>
                <Pick label={`Evidence for ${criterion.label}`} value={entry.evidence} onChange={(evidence) => set(criterion.id, { evidence })} options={choices} />
                {entry.evidence === 'link' && <input className={ui.input} type="url" aria-label={`Link for ${criterion.label}`} placeholder="https://" value={entry.url} onChange={(event) => set(criterion.id, { url: event.target.value })} />}
                <input className={ui.input} type="date" aria-label={`Day seen, for ${criterion.label}`} value={entry.observedOn} max={todayIn()} onChange={(event) => set(criterion.id, { observedOn: event.target.value })} />
              </>
            )}
          </fieldset>
        )
      })}
      <div><button type="button" className={ui.button} onClick={() => void save.run(async (key) => setTried((await send<{ meter: Meter }>('POST', `/tracks/${track.id}/fit`, body(true), key)).meter))}>Try it</button>{tried && <FitMeter wide meter={tried} />}</div>
    </FormDialog>
  )
}

function Weights({ base, own, onDone, onClose }: { base: FitProfile; own: boolean; onDone: (key: string) => void; onClose: () => void }) {
  const save = useSave()
  const toast = useToast()
  const [name, setName] = useState(own ? `${base.name}, my version` : base.name)
  const [coverage, setCoverage] = useState(base.minCoverage)
  const [criteria, setCriteria] = useState(base.criteria.map(({ key, label, guidance, weight }) => ({ key, label, guidance, weight })))
  const change = (index: number, value: Partial<(typeof criteria)[number]>) => setCriteria(criteria.map((entry, at) => (at === index ? { ...entry, ...value } : entry)))
  return (
    <FormDialog
      open
      title={own ? 'New profile of your own' : `Adjust ${base.name}`}
      submitLabel={own ? 'Create' : 'Save as a new version'}
      busy={save.busy}
      error={save.error && [save.error, ...Object.values(save.issues)].join(' ')}
      note={own ? 'Only you see it and its scores.' : 'Scores already saved stay as they are, marked “older weights”.'}
      onClose={onClose}
      onSubmit={() => void save.run(async (key) => { const reply = await send<{ key: string }>('POST', '/fit/profiles', { ...(!own && { key: base.key, baseVersion: base.version }), name, description: base.description, trackKind: base.trackKind, minCoverage: coverage, criteria }, key); toast('Saved'); onDone(reply.key); onClose() })}
    >
      <label className={styles.field}>Name<input className={ui.input} value={name} onChange={(event) => setName(event.target.value)} /></label>
      {criteria.map((entry, index) => (
        <div key={entry.key} className={styles.weight}>
          <input className={ui.input} aria-label={`Criterion ${index + 1}`} value={entry.label} onChange={(event) => change(index, { label: event.target.value })} />
          <b>{entry.weight}</b>
          <input type="range" min={0} max={100} step={5} aria-label={`${entry.label} weight`} value={entry.weight} onChange={(event) => change(index, { weight: Number(event.target.value) })} />
          <button type="button" className={`${ui.ghost} ${ui.small}`} onClick={() => setCriteria(criteria.filter((_, at) => at !== index))}>Remove<span className={ui.srOnly}> {entry.label}</span></button>
        </div>
      ))}
      <button type="button" className={ui.button} disabled={criteria.length >= 12} onClick={() => setCriteria([...criteria, { key: `c_${crypto.randomUUID().slice(0, 8).replaceAll('-', '')}`, label: 'New criterion', guidance: '', weight: 10 }])}>Add criterion</button>
      <label className={styles.field}>Evidence needed before a score shows (%)<input className={ui.input} type="number" min={1} max={100} value={coverage} onChange={(event) => setCoverage(Number(event.target.value))} /></label>
      <Quiet>Never score age, gender, race, nationality, disability, grades, school prestige or follower counts.</Quiet>
    </FormDialog>
  )
}
