import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { IncomingRequest } from '../../shared/home'
import { yearName } from '../../shared/match'
import ui from '../components/ui.module.css'
import { INBOX } from '../content/studentHome'
import { api } from '../lib/api'
import { hackathonPath, useAct } from './data'
import { MailIcon } from './icons'
import { Avatar, Facts, Pace, Problem } from './parts'
import styles from './student.module.css'
import { usePlace } from './usePlace'

/**
 * The invites other people have sent you, behind a mail icon on the dashboard. A red dot says some are
 * waiting, and stays until they're answered. A native popover, so a press elsewhere or Escape closes it.
 */
export function Inbox({ requests: sent }: { requests: readonly IncomingRequest[] }) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const act = useAct()
  /** Answered here, so gone at once; the page catches up a moment later. */
  const [done, setDone] = useState<number[]>([])
  const requests = sent.filter((request) => !done.includes(request.id))
  /** What came of the last answer, said where the invite was. */
  const [said, setSaid] = useState('')
  const place = usePlace(button, panel, { width: 440, least: 240, most: 600, end: true })

  // An answered invite takes the button that was pressed with it, so focus goes to the top of the list.
  useEffect(() => {
    if (said) title.current?.focus()
  }, [said])

  const answer = async ({ id, from }: IncomingRequest, how: 'accept' | 'decline') => {
    setSaid('')
    if (!(await act.act(`${how}-${id}`, () => api(`/home/requests/${id}/${how}`, { method: 'POST' })))) return
    setDone((ids) => [...ids, id])
    setSaid(how === 'accept' ? INBOX.accepted(from.name) : INBOX.declined(from.name))
  }

  return (
    <div className={styles.inbox}>
      <button ref={button} type="button" className={styles.mail} popoverTarget={id} aria-label={INBOX.open(requests.length)} title={INBOX.title}>
        <MailIcon />
        {requests.length > 0 && <span className={styles.dot} aria-hidden="true" />}
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="dialog"
        aria-labelledby={`${id}-title`}
        className={`${styles.filterMenu} ${styles.invites}`}
        onBeforeToggle={(event) => (event.newState === 'open' ? place() : setSaid(''))}
      >
        <h2 ref={title} id={`${id}-title`} className={ui.name} tabIndex={-1}>
          {INBOX.title}
        </h2>
        <p className={styles.invitesSaid} role="status">
          {said}
        </p>
        <Problem>{act.error}</Problem>
        {requests.length === 0 ? (
          !said && <p className={styles.invitesNone}>{INBOX.none}</p>
        ) : (
          <ul role="list">
            {requests.map((request) => {
              const { from, hackathon, note } = request
              return (
                <li key={request.id} className={styles.invite}>
                  <Avatar name={from.name} photo={from.photo} />
                  <div className={styles.personText}>
                    <h3>{from.name}</h3>
                    <p className={ui.small}>{INBOX.wants(hackathon.name)}</p>
                    <p className={ui.small}>
                      <Facts items={[yearName(from.year), from.major]} />
                    </p>
                    {from.goal && <Pace goal={from.goal} label />}
                    {note && <p className={styles.said}>“{note}”</p>}
                    <div className={styles.buttons}>
                      <button type="button" className={ui.secondary} disabled={act.busy !== null} onClick={() => void answer(request, 'accept')}>
                        {act.busy === `accept-${request.id}` ? INBOX.accepting : INBOX.accept}
                        <span className={ui.srOnly}> with {from.name}</span>
                      </button>
                      <button type="button" className={styles.quiet} disabled={act.busy !== null} onClick={() => void answer(request, 'decline')}>
                        {INBOX.decline}
                        <span className={ui.srOnly}>, {from.name}</span>
                      </button>
                      <Link className={ui.textLink} to={hackathonPath(hackathon, `?who=${from.id}`)}>
                        {INBOX.see}
                      </Link>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
