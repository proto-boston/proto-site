import { Link, useLoaderData, useSearchParams } from 'react-router'
import type { HomeData, IncomingRequest } from '../../shared/home'
import ui from '../components/ui.module.css'
import { DASHBOARD, INBOX, INBOX_PATH, PROFILE_PATH } from '../content/studentHome'
import { dateParts, isoToday } from '../lib/dates'
import { agenda, countdownTo } from './agenda'
import { MoreToCome, NextUp } from './WhatsOn'
import look from './dashboard.module.css'
import { goingTo, useAct, useFreshOnReturn } from './data'
import { MailIcon } from './icons'
import { NextHackathon } from './NextHackathon'
import { Avatar, Problem } from './parts'
import { Shell } from './Shell'
import { placesHome } from './sidebar'
import styles from './student.module.css'

/** The way to the inbox. When someone's waiting it opens out to say who asked last. */
function Mail({ requests }: { requests: readonly IncomingRequest[] }) {
  const last = requests.at(-1)
  return (
    <Link className={`${styles.mail} ${last ? look.news : ''}`} to={INBOX_PATH} title={INBOX.title} aria-label={INBOX.open(requests.length, last?.from.name)}>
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
        {last && <span className={styles.dot} />}
      </span>
    </Link>
  )
}

/** /home: your next hackathon, or the one ?for names, and what's left to do for it, who's going with you, and what's on. */
export function Dashboard() {
  const data = useLoaderData<HomeData>()
  const { me, requests, hackathons, events } = data
  const act = useAct()
  const asked = useSearchParams()[0].get('for')
  useFreshOnReturn()

  const items = countdownTo(hackathons)
  const { next, rest } = agenda(hackathons, events, goingTo)
  const today = dateParts(isoToday())
  return (
    <Shell
      title={DASHBOARD.title(me.name.split(/\s+/)[0])}
      lede={me.ready ? `${today.weekdayLong}, ${today.monthLong} ${today.day}` : DASHBOARD.start}
      places={placesHome(data, asked)}
      actions={
        // Without a profile you have no card, so nobody can have asked.
        me.ready ? (
          <Mail requests={requests} />
        ) : (
          <Link className={ui.primary} to={PROFILE_PATH}>
            {DASHBOARD.fillProfile}
          </Link>
        )
      }
    >
      <Problem>{act.error}</Problem>
      {items.length > 0 ? <NextHackathon items={items} asked={asked} me={me} act={act} /> : <p className={styles.note}>{DASHBOARD.none}</p>}
      <NextUp things={next} />
      <MoreToCome things={rest} />
    </Shell>
  )
}
