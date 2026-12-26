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
import { Badge, Facts, Pace, Problem, Tile } from './parts'
import styles from './student.module.css'

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

const Tags = ({ items }: { items: readonly string[] }) => (
  <ul className={styles.tags}>
    {items.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </ul>
)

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
      <textarea id="ask-note" className={inputClass} rows={2} maxLength={240} value={note} placeholder={PERSON.notePlaceholder} onChange={(event) => setNote(event.target.value)} />
      <button type="submit" className={ui.primary} disabled={off}>
        {act.busy === 'ask' ? PERSON.asking : PERSON.ask}
      </button>
    </form>
  )
}

/**
 * Someone's profile over the directory, which stays as it was behind it: what they say on the left,
 * their picture and what you can do on the right. A modal <dialog>, so focus, Escape and the inert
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
      <div className={styles.sheet}>
        <header className={styles.dialogHead}>
          <h2 id="person-name" className={ui.sectionTitle}>
            {person.name}
          </h2>
          <Pace goal={person.goal} label />
        </header>

        <aside className={styles.dialogSide}>
          <Tile name={person.name} photo={person.photo} goal={person.goal} />
          <div className={styles.dialogWho}>
            <p className={ui.small}>
              <Facts items={[person.year, person.major]} />
            </p>
            <Badge person={person} long />
          </div>
          {(email || person.discord || person.linkedin || person.github) && (
            <div className={styles.links}>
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
            </div>
          )}
          <div className={styles.actions}>
            <Problem>{act.error}</Problem>
            <Actions person={person} data={data} act={act} />
          </div>
        </aside>

        <div className={styles.dialogMain}>
          {person.bio && (
            <div className={styles.quote}>
              <p className={ui.small}>{PERSON.about}</p>
              <p>“{person.bio}”</p>
            </div>
          )}
          <dl className={styles.card}>
            <Fact label={PERSON.brings}>
              <ol className={styles.skills}>
                {person.brings.map((part) => (
                  <li key={part}>{part}</li>
                ))}
              </ol>
            </Fact>
            <Fact label={PERSON.wants}>
              <Tags items={person.topics} />
            </Fact>
            <Fact label={PERSON.goal}>{GOAL_COPY[person.goal].text}</Fact>
            {person.building && <Fact label={PERSON.idea}>{person.building}</Fact>}
            {person.room > 0 && person.needs.length > 0 && <Fact label={PERSON.needs}>{listed(person.needs)}</Fact>}
            {person.teammates.length > 0 && (
              <Fact label={PERSON.others}>
                <Tags items={person.teammates} />
              </Fact>
            )}
            {reasons.length > 0 && (
              <Fact label={PERSON.fit}>
                {reasons.map((reason) => (
                  <p key={reason}>{reason}.</p>
                ))}
              </Fact>
            )}
          </dl>
        </div>
      </div>
    </dialog>
  )
}
