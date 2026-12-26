import { useEffect, useRef, useState } from 'react'
import { Link, useLoaderData } from 'react-router'
import type { HomeData, IncomingRequest } from '../../shared/home'
import { yearName } from '../../shared/match'
import ui from '../components/ui.module.css'
import { DASHBOARD, INBOX } from '../content/studentHome'
import { api } from '../lib/api'
import { hackathonPath, useAct, useFreshOnReturn } from './data'
import { Avatar, Facts, Pace, Problem } from './parts'
import { Shell } from './Shell'
import { placesHome } from './sidebar'
import styles from './student.module.css'

/** /home/inbox: the invites other people have sent you, to accept or pass on. */
export function Inbox() {
  const data = useLoaderData<HomeData>()
  const act = useAct()
  /** Answered here, so gone at once; the page catches up a moment later. */
  const [done, setDone] = useState<number[]>([])
  const requests = data.requests.filter((request) => !done.includes(request.id))
  /** What came of the last answer. */
  const [said, setSaid] = useState('')
  const note = useRef<HTMLParagraphElement>(null)
  useFreshOnReturn()

  // An answered invite takes the button that was pressed with it, so focus goes to what came of it.
  useEffect(() => {
    if (said) note.current?.focus()
  }, [said])

  const answer = async ({ id, from }: IncomingRequest, how: 'accept' | 'decline') => {
    setSaid('')
    if (!(await act.act(`${how}-${id}`, () => api(`/home/requests/${id}/${how}`, { method: 'POST' })))) return
    setDone((ids) => [...ids, id])
    setSaid(how === 'accept' ? INBOX.accepted(from.name) : INBOX.declined(from.name))
  }

  return (
    <Shell title={INBOX.title} lede={requests.length ? DASHBOARD.lede.requests(requests.length) : INBOX.none} places={placesHome(data)}>
      <Problem>{act.error}</Problem>
      {said && (
        <p ref={note} className={styles.note} tabIndex={-1}>
          {said}
        </p>
      )}
      {requests.length > 0 && (
        <ul className={ui.rows} role="list">
          {requests.map((request) => {
            const { from, hackathon } = request
            return (
              <li key={request.id} className={styles.invite}>
                <Avatar name={from.name} photo={from.photo} />
                <div className={styles.personText}>
                  <h2>{from.name}</h2>
                  <p className={ui.small}>
                    <Facts items={[INBOX.wants(hackathon.name), yearName(from.year), from.major]} />
                  </p>
                  {from.goal && <Pace goal={from.goal} label />}
                  {request.note && <p className={styles.said}>“{request.note}”</p>}
                </div>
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
              </li>
            )
          })}
        </ul>
      )}
    </Shell>
  )
}
