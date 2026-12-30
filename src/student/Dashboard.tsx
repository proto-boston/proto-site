import { Link, useLoaderData, useSearchParams } from 'react-router'
import type { IncomingRequest } from '../../shared/home'
import { slugOf } from '../../shared/slug'
import ui from '../components/ui.module.css'
import { PROTOVERSE_PATH } from '../content/protoverse'
import { DASHBOARD, INBOX, INBOX_PATH } from '../content/studentHome'
import { dateParts, isoToday } from '../lib/dates'
import { agenda, appliedTo, bannerOf, calendar, countdownTo, opensOn } from './agenda'
import look from './dashboard.module.css'
import { type MailData, useAct, useFreshOnReturn } from './data'
import { MailIcon } from './icons'
import { Banner } from './News'
import { NextHackathon } from './NextHackathon'
import { Avatar, Problem } from './parts'
import { ResultBanner } from './Result'
import { Shell } from './Shell'
import styles from './student.module.css'
import { LaterEvents, MajorEvents } from './WhatsOn'

/** The way to the inbox, with a dot while anything in it is new. When someone's waiting it opens out to say who asked last. */
function Mail({ requests, unread, replies }: { requests: readonly IncomingRequest[]; unread: number; replies: number }) {
  const last = requests.at(-1)
  return (
    <Link className={`${styles.mail} ${last ? look.news : ''}`} to={INBOX_PATH} title={INBOX.title} aria-label={INBOX.open(requests.length, unread, last?.from.name, replies)}>
      {last && (
        <span className={look.newsText}>
          <Avatar name={last.from.name} photo={last.from.photo} />
          <span>
            {INBOX.asks(last.from.name.split(/\s+/)[0])}
            <span className={ui.small}>{INBOX.about(last.hackathon.name, requests.length - 1)}</span>
          </span>
        </span>
      )}
      <span className={look.icon}>
        <MailIcon />
        {(last || unread > 0 || replies > 0) && <span className={styles.dot} />}
      </span>
    </Link>
  )
}

/** /home: the next hackathon you've applied to, or the one ?for names, with your agenda and your team; then the next three major events, and what's after. */
export function Dashboard() {
  const { me, result, announcements, requests, hackathons, events, news: verse } = useLoaderData<MailData>()
  const act = useAct()
  const asked = useSearchParams()[0].get('for')
  useFreshOnReturn()

  const items = countdownTo(hackathons)
  const top = items.find(({ hackathon }) => slugOf(hackathon.name) === asked) ?? opensOn(items)
  const { major, later } = agenda(calendar(hackathons, events), top)
  const today = dateParts(isoToday())
  // One at a time: how a hackathon went is quick to answer, and the announcement waits in the inbox.
  const news = bannerOf(announcements, isoToday())
  return (
    <Shell me={me} title={DASHBOARD.title(me.name.split(/\s+/)[0])} lede={
      <span className={look.lede}>
        {`${today.weekdayLong}, ${today.monthLong} ${today.day}`}
        <Link className={ui.textLink} to={PROTOVERSE_PATH}>
          {DASHBOARD.verse}
        </Link>
      </span>
    } actions={<Mail requests={requests} unread={announcements.filter((item) => !item.read).length} replies={verse.filter((item) => !item.read).length} />} banner={result ? <ResultBanner key={result.id} result={result} /> : news && <Banner key={news.id} news={news} />}>
      <Problem>{act.error}</Problem>
      {top ? <NextHackathon applied={appliedTo(items)} item={top} me={me} act={act} /> : <p className={styles.note}>{DASHBOARD.none}</p>}
      <MajorEvents things={major} />
      <LaterEvents things={later} />
    </Shell>
  )
}
