import { Link } from 'react-router'
import type { HomeEvent } from '../../shared/home'
import ui from '../components/ui.module.css'
import { RSVP } from '../content/events'
import { NIGHT } from '../content/studentHome'
import { eventPath } from '../lib/paths'
import { siteName } from '../lib/siteName'
import { goingTo } from './data'
import styles from './student.module.css'

/**
 * Go to a night, as on the site's own events page: on Luma or wherever its sign-up is, or else on its
 * page here, where the RSVP is. `quiet` is a line of text, not a button.
 */
export function GoButton({ event, quiet }: { event: HomeEvent; quiet?: boolean }) {
  const look = quiet ? ui.textLink : ui.secondary
  if (goingTo(event)) return <p className={styles.yours}>{NIGHT.going}</p>
  if (event.registerUrl) {
    return (
      <a className={look} href={event.registerUrl} target="_blank" rel="noopener noreferrer">
        {RSVP.registerOn(siteName(event.registerUrl))} <span aria-hidden="true">↗</span>
        <span className={ui.srOnly}> for {event.title} (opens in a new tab)</span>
      </a>
    )
  }
  return (
    <Link className={look} to={eventPath(event)}>
      {NIGHT.rsvp}
      <span className={ui.srOnly}> for {event.title}</span>
    </Link>
  )
}
