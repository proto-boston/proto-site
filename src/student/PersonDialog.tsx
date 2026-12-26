import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { HackathonHomeData, Person } from '../../shared/home'
import type { Match } from '../../shared/match'
import { inputClass } from '../components/formFields'
import { IconButton } from '../components/IconButton'
import { CloseIcon } from '../components/icons'
import ui from '../components/ui.module.css'
import { ASK, DIRECTORY, GOAL_COPY, PERSON } from '../content/studentHome'
import { api } from '../lib/api'
import { hackathonPath, listed, type useAct } from './data'
import { reasonsFor } from './fit'
import { Avatar, Facts, Problem } from './parts'
import styles from './student.module.css'

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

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
        {standing.note && <p>“{standing.note}”</p>}
        <div className={styles.buttons}>
          <button type="button" className={ui.primary} disabled={off} onClick={() => answer(standing.requestId, 'accept')}>
            {act.busy === 'accept' ? ASK.accepting : ASK.accept}
          </button>
          <button type="button" className={ui.secondary} disabled={off} onClick={() => answer(standing.requestId, 'decline')}>
            {ASK.decline}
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
      <label className={ui.small} htmlFor="ask-note">
        {PERSON.note}
      </label>
      <textarea id="ask-note" className={inputClass} rows={2} maxLength={240} value={note} placeholder={PERSON.notePlaceholder} aria-describedby="ask-hint" onChange={(event) => setNote(event.target.value)} />
      <p id="ask-hint" className={ui.small}>
        {PERSON.noteHint}
      </p>
      <button type="submit" className={ui.primary} disabled={off}>
        {act.busy === 'ask' ? PERSON.asking : PERSON.ask}
      </button>
    </form>
  )
}

/**
 * Someone's card over the directory, which stays as it was behind it. A modal <dialog>, so focus,
 * Escape and the inert page come from the browser.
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
      <div className={styles.sheet}>
        <header className={styles.dialogHead}>
          <Avatar name={person.name} photo={person.photo} large />
          <div>
            <h2 id="person-name" className={ui.sectionTitle}>
              {person.name}
            </h2>
            <p className={ui.small}>
              <Facts items={[person.year, person.major]} />
            </p>
          </div>
          <IconButton label={PERSON.close} onClick={() => ref.current?.close()}>
            <CloseIcon />
          </IconButton>
        </header>

        {person.bio && <p className={styles.bio}>{person.bio}</p>}

        {reasons.length > 0 && (
          <section>
            <h3 className={ui.small}>{PERSON.fit}</h3>
            <ul className={styles.reasons}>
              {reasons.map((reason) => (
                <li key={reason}>{reason}.</li>
              ))}
            </ul>
          </section>
        )}

        <dl className={styles.card}>
          <Fact label={PERSON.goal}>
            <span className={styles.goal} data-hue={GOAL_COPY[person.goal].hue}>
              {GOAL_COPY[person.goal].label}
            </span>
          </Fact>
          <Fact label={PERSON.wants}>{listed(person.topics)}</Fact>
          {person.building && <Fact label={PERSON.idea}>{person.building}</Fact>}
          <Fact label={PERSON.brings}>{listed(person.brings)}</Fact>
          <Fact label={PERSON.needs}>
            {PERSON.room(person.room, person.teamSize)}
            {person.room > 0 && person.needs.length > 0 && <span className={styles.needs}>{listed(person.needs)}</span>}
          </Fact>
          {(email || person.discord || person.linkedin || person.github) && (
            <Fact label={PERSON.contact}>
              <span className={styles.links}>
                {email && (
                  <a className={ui.textLink} href={`mailto:${email}`}>
                    {email}
                  </a>
                )}
                {person.discord && (
                  <span>
                    {PERSON.discord}: {person.discord}
                  </span>
                )}
                {person.linkedin && (
                  <a className={ui.textLink} href={person.linkedin} target="_blank" rel="noopener noreferrer">
                    LinkedIn <span aria-hidden="true">↗</span>
                    <span className={ui.srOnly}> (opens in a new tab)</span>
                  </a>
                )}
                {person.github && (
                  <a className={ui.textLink} href={person.github} target="_blank" rel="noopener noreferrer">
                    GitHub <span aria-hidden="true">↗</span>
                    <span className={ui.srOnly}> (opens in a new tab)</span>
                  </a>
                )}
              </span>
            </Fact>
          )}
        </dl>

        <div className={styles.actions}>
          <Problem>{act.error}</Problem>
          <Actions person={person} data={data} act={act} />
        </div>
      </div>
    </dialog>
  )
}
