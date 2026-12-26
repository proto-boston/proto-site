import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { HackathonHomeData, Person } from '../../shared/home'
import { LIMITS, type Match } from '../../shared/match'
import { IconButton } from '../components/IconButton'
import { CloseIcon } from '../components/icons'
import ui from '../components/ui.module.css'
import { DIRECTORY, INBOX, PERSON } from '../content/studentHome'
import { api } from '../lib/api'
import { hackathonPath, type useAct } from './data'
import { reasonsFor } from './fit'
import { Count, Problem } from './parts'
import { ProfileSheet } from './ProfileSheet'
import styles from './student.module.css'

/** What you can do about this person: ask, answer them, or see why you can't. */
function Actions({ person, data, act }: { person: Person; data: HackathonHomeData; act: ReturnType<typeof useAct> }) {
  const { entry, team, hackathon } = data
  const { standing } = person
  const [note, setNote] = useState('')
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
  if (!entry) {
    return (
      <>
        <p>{PERSON.needCard}</p>
        <Link className={ui.primary} to={hackathonPath(hackathon, '/card')}>
          {DIRECTORY.makeCard}
        </Link>
      </>
    )
  }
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
        <textarea id="ask-note" className={styles.box} rows={2} maxLength={LIMITS.note} aria-describedby="ask-count" value={note} onChange={(event) => setNote(event.target.value)} />
        <Count id="ask-count" length={note.length} max={LIMITS.note} />
      </div>
      <button type="submit" className={ui.primary} disabled={off}>
        {act.busy === 'ask' ? PERSON.asking : PERSON.ask}
      </button>
    </form>
  )
}

/**
 * Someone's profile over the directory, which stays as it was behind it: what they say, and what
 * you can do about it. A modal <dialog>, so focus, Escape and the inert
 * page come from the browser.
 */
export function PersonDialog({ person, match, data, act, onClose }: { person: Person; match: Match | null; data: HackathonHomeData; act: ReturnType<typeof useAct>; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])
  const reasons = reasonsFor(person, match)
  const email = data.team?.members.find((member) => member.id === person.id)?.email

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="person-name"
      data-lenis-prevent
      data-fog-ignore
      onClose={onClose}
      // A press on the backdrop lands on the dialog itself; anything inside it lands on the sheet.
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
    >
      <IconButton className={styles.close} label={PERSON.close} onClick={() => ref.current?.close()}>
        <CloseIcon />
      </IconButton>
      <ProfileSheet
        person={person}
        titleId="person-name"
        email={email}
        reasons={reasons}
        side={
          <div className={styles.actions}>
            <Problem>{act.error}</Problem>
            <Actions person={person} data={data} act={act} />
          </div>
        }
      />
    </dialog>
  )
}
