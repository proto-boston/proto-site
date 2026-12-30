import { useEffect, useRef, useState } from 'react'
import { Link, useLoaderData } from 'react-router'
import type { IncomingRequest } from '../../shared/home'
import { yearName } from '../../shared/match'
import ui from '../components/ui.module.css'
import { INBOX, NEWS } from '../content/studentHome'
import { api } from '../lib/api'
import { formatDay, formatRange } from '../lib/dates'
import { hackathonPath, type MailData, useAct, useFreshOnReturn } from './data'
import { NewsList } from './News'
import look from './inbox.module.css'
import { Facts, PaceMark, Problem, Tile } from './parts'
import { Shell } from './Shell'
import styles from './student.module.css'
import { VerseList } from './VerseList'

/** /home/inbox: the invites other people have sent you, to accept or pass on, then what Proto has announced. */
export function Inbox() {
  const data = useLoaderData<MailData>()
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
    <Shell me={data.me} title={INBOX.title} lede={INBOX.lede}>
      <Problem>{act.error}</Problem>
      {said && (
        <p ref={note} className={styles.note} tabIndex={-1}>
          {said}
        </p>
      )}
      <section className={look.part} aria-labelledby="invites">
        <h2 id="invites">{INBOX.invites}</h2>
        {!requests.length && <p className={styles.note}>{INBOX.none}</p>}
        <ul className={look.panels} role="list" hidden={!requests.length}>
          {requests.map((request) => {
            const { from, hackathon } = request
            return (
              <li key={request.id} className={look.panel}>
                <div className={look.from}>
                  <Tile name={from.name} photo={from.photo} pace={from.pace} />
                  <div>
                    <h3>{from.name}</h3>
                    {from.year && <p>{yearName(from.year)}</p>}
                    {from.major && <p>{from.major}</p>}
                    <PaceMark pace={from.pace} label />
                  </div>
                </div>
                <div className={look.says}>
                  <header>
                    <p>{INBOX.wants}</p>
                    <p>{formatDay(request.day)}</p>
                  </header>
                  <h4>{hackathon.name}</h4>
                  <p className={ui.small}>
                    <Facts items={[formatRange(hackathon.starts, hackathon.ends), !request.going && INBOX.joins]} />
                  </p>
                  <p className={look.message} data-none={!request.note || undefined}>
                    {request.note || INBOX.noNote}
                  </p>
                </div>
                <div className={look.act}>
                  <button type="button" className={ui.primary} disabled={act.busy !== null} onClick={() => void answer(request, 'accept')}>
                    {act.busy === `accept-${request.id}` ? INBOX.accepting : INBOX.accept}
                    <span className={ui.srOnly}>, {from.name}</span>
                  </button>
                  <button type="button" className={ui.secondary} disabled={act.busy !== null} onClick={() => void answer(request, 'decline')}>
                    {INBOX.decline}
                    <span className={ui.srOnly}>, {from.name}</span>
                  </button>
                  <Link className={ui.secondary} to={hackathonPath(hackathon, `?who=${from.id}`)}>
                    {INBOX.see}
                    <span className={ui.srOnly}>, {from.name}</span>
                  </Link>
                </div>
              </li>
            )
          })}
        </ul>
      </section>
      {data.news.length > 0 && <VerseList items={data.news} />}
      <section className={look.part} aria-labelledby="news">
        <h2 id="news">{NEWS.title}</h2>
        {data.announcements.length ? <NewsList items={data.announcements} /> : <p className={styles.note}>{NEWS.none}</p>}
      </section>
    </Shell>
  )
}
