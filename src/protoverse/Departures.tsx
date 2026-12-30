import { Link } from 'react-router'
import type { Verse } from '../../shared/protoverse'
import { DEPARTURES } from '../content/protoverse'
import { DASHBOARD } from '../content/studentHome'
import { timeLeft } from '../student/agenda'
import { useNow } from '../student/useNow'
import { useVerse } from './context'
import styles from './billboard.module.css'

type Departure = NonNullable<Verse['departure']>

/** What's on the board over the plane, behind the canvas as the billboard is: which hackathon is next, how long there is, and who's coming. */
export function Departures({ departure, hang }: { departure: Departure; hang: (element: HTMLElement | null) => void }) {
  const left = timeLeft(departure.starts, useNow())
  return (
    <div ref={hang} className={`${styles.board} ${styles.departures}`}>
      <p>{departure.name}</p>
      <p className={styles.left}>
        {typeof left === 'string'
          ? DASHBOARD[left]
          : (['days', 'hours', 'minutes', 'seconds'] as const).map((unit) => (
              <span key={unit}>
                {unit === 'days' ? left.days : String(left[unit]).padStart(2, '0')}
                <small>{DEPARTURES.units[unit]}</small>
              </span>
            ))}
      </p>
      {departure.going !== null && (
        <p className={styles.coming}>
          <span>{DEPARTURES.going(departure.going)}</span>
          <span>{DEPARTURES.applied(departure.applied ?? 0)}</span>
        </p>
      )}
    </div>
  )
}

/** The way in, over the plane and its board: who's going, or for a visitor the hackathons there are. */
export function Boarding({ departure, hang }: { departure: Departure; hang: (element: HTMLElement | null) => void }) {
  const { href, cast } = useVerse()
  const left = timeLeft(departure.starts, useNow())
  const inside = cast.hackathons.some(({ id }) => id === departure.id)
  return (
    <div ref={hang} className={styles.gate}>
      <Link
        to={inside ? href({ on: 'place', by: 'hackathons', key: String(departure.id) }) : '/compete/hackathons'}
        aria-label={[`${departure.name}, ${typeof left === 'string' ? DASHBOARD[left] : DASHBOARD.toGo(left.days, left.hours)}`, departure.going !== null && DEPARTURES.going(departure.going), departure.going !== null && DEPARTURES.applied(departure.applied ?? 0)].filter(Boolean).join(', ')}
        draggable={false}
        data-card
      />
    </div>
  )
}
