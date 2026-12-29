import { useState } from 'react'
import type { HackathonHomeData, Person } from '../../shared/home'
import { LIMITS, type Match } from '../../shared/match'
import ui from '../components/ui.module.css'
import { INBOX, PERSON } from '../content/studentHome'
import { api } from '../lib/api'
import type { useAct } from './data'
import { reasonsFor } from './fit'
import { Sheet } from './Gallery'
import { Count, Problem } from './parts'
import { ProfileSheet } from './ProfileSheet'
import { Report } from './Report'
import styles from './student.module.css'

/** What you can do about this person: ask, answer them, or see why you can't. */
function Actions({ person, data, act }: { person: Person; data: HackathonHomeData; act: ReturnType<typeof useAct> }) {
  const { entry, team, hackathon } = data
  const { standing } = person
  const [note, setNote] = useState('')
  const [writing, setWriting] = useState(false)
  const answer = (id: number, how: string) => act.act(how, () => api(`/home/requests/${id}/${how}`, { method: 'POST' }))
  const off = act.busy !== null

  if (standing.state === 'teammate') return <p className={styles.yours}>{PERSON.teammate}</p>
  if (standing.state === 'sent') {
    return (
      <>
        <p className={styles.waiting}>{PERSON.sent}</p>
        <button type="button" className={ui.secondary} disabled={off} onClick={() => answer(standing.requestId, 'withdraw')}>
          {PERSON.withdraw}
        </button>
      </>
    )
  }
  if (standing.state === 'received') {
    return (
      <>
        <p className={styles.yours}>{PERSON.received(person.name)}</p>
        {standing.note && <p className={styles.said}>“{standing.note}”</p>}
        <div className={styles.buttons}>
          <button type="button" className={ui.primary} disabled={off} onClick={() => answer(standing.requestId, 'accept')}>
            {act.busy === 'accept' ? INBOX.accepting : INBOX.accept}
          </button>
          <button type="button" className={ui.secondary} disabled={off} onClick={() => answer(standing.requestId, 'decline')}>
            {INBOX.decline}
          </button>
        </div>
      </>
    )
  }
  if (data.me.stage !== 'published') return <p className={ui.small}>{PERSON.draft}</p>
  if (!entry) return <p className={ui.small}>{PERSON.notGoing}</p>
  const blocked =
    standing.state === 'declined'
      ? PERSON.declined
      : team && person.teamSize > 1
        ? PERSON.bothTeamed
        : team && team.members.length >= team.sizeGoal
          ? PERSON.yourFull
          : person.room === 0
            ? PERSON.full
            : null
  if (blocked) return <p className={ui.small}>{blocked}</p>
  if (!writing) {
    return (
      <button type="button" className={ui.primary} onClick={() => setWriting(true)}>
        {PERSON.invite}
      </button>
    )
  }
  return (
    <form
      className={styles.ask}
      onSubmit={(event) => {
        event.preventDefault()
        void act.act('ask', () => api(`/home/hackathons/${hackathon.id}/requests`, { body: { to: person.id, note } }))
      }}
    >
      <div className={styles.counted}>
        <label className={ui.small} htmlFor="ask-note">
          {PERSON.note}
        </label>
        <textarea id="ask-note" className={styles.box} rows={2} maxLength={LIMITS.note} aria-describedby="ask-count" autoFocus value={note} onChange={(event) => setNote(event.target.value)} />
        <Count id="ask-count" length={note.length} max={LIMITS.note} />
      </div>
      <div className={styles.buttons}>
        <button type="submit" className={ui.primary} disabled={off}>
          {act.busy === 'ask' ? PERSON.inviting : PERSON.invite}
        </button>
        <button type="button" className={styles.quiet} onClick={() => setWriting(false)}>
          {PERSON.cancel}
        </button>
      </div>
    </form>
  )
}

/**
 * Someone's profile over the directory, which stays as it was behind it: what they say, and what
 * you can do about it.
 */
export function PersonDialog({ person, match, data, act, onClose }: { person: Person; match: Match | null; data: HackathonHomeData; act: ReturnType<typeof useAct>; onClose: () => void }) {
  return (
    <Sheet labelledBy="person-name" onClose={onClose}>
      <ProfileSheet
        person={person}
        titleId="person-name"
        email={data.team?.members.find((member) => member.id === person.id)?.email}
        reasons={reasonsFor(person, match, data.me.pace)}
        actions={
          <>
            <Problem>{act.error}</Problem>
            <Actions person={person} data={data} act={act} />
          </>
        }
        foot={<Report id={person.id} name={person.name} />}
      />
    </Sheet>
  )
}
