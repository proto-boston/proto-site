import type { CSSProperties } from 'react'
import type { ProtoEvent } from '../../shared/api'
import type { Hue } from '../content/types'
import { PROGRAMS } from '../content/about'
import { nightsOf } from '../lib/aboutNext'
import { daysUntil, formatDay } from '../lib/dates'
import ui from './ui.module.css'
import styles from './SemesterStrip.module.css'

/** At most this many weeks: about a semester. */
const MOST_WEEKS = 18
const DAY_MS = 86_400_000

const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })
const dayOf = (iso: string) => Date.parse(`${iso}T00:00:00Z`)
/** The Monday of an ISO date's week, as a time. */
const mondayOf = (iso: string) => {
  const time = dayOf(iso)
  return time - ((new Date(time).getUTCDay() + 6) % 7) * DAY_MS
}

/**
 * The weeks ahead, one row for each kind of night, a dot in its colour on each week that has one,
 * straight from the calendar: so how often each happens is seen, gaps (a break) included, not just
 * said. Nothing at all until the calendar has a night coming up; a kind with none yet says so.
 */
export function SemesterStrip({ nights, events }: { nights: readonly { name: string; hue?: Hue }[]; events: readonly ProtoEvent[] }) {
  const rows = nights.map((night) => ({
    ...night,
    dates: nightsOf(night.name, events)
      .filter((event) => daysUntil(event.date) >= 0 && !event.inviteOnly)
      .map((event) => event.date),
  }))
  const all = rows.flatMap((row) => row.dates).sort()
  if (all.length === 0) return null

  const start = mondayOf(all[0]!)
  const weekOf = (iso: string) => Math.floor((dayOf(iso) - start) / (7 * DAY_MS))
  const weeks = Math.min(MOST_WEEKS, weekOf(all.at(-1)!) + 1)
  const mondays = Array.from({ length: weeks }, (_, index) => new Date(start + index * 7 * DAY_MS))
  // A month's name over the first week that starts in it.
  const months = mondays.flatMap((monday, index) =>
    index === 0 || monday.getUTCMonth() !== mondays[index - 1]!.getUTCMonth() ? [{ index, label: month.format(monday) }] : [],
  )

  return (
    <figure className={styles.strip} style={{ '--weeks': weeks } as CSSProperties} data-reveal="rise">
      <figcaption className={`${ui.small} ${styles.caption}`}>{PROGRAMS.weeks.label}</figcaption>
      <div className={styles.grid}>
        <div className={styles.months} aria-hidden="true">
          {months.map((item) => (
            <span key={item.index} style={{ gridColumn: item.index + 1 }}>
              {item.label}
            </span>
          ))}
        </div>
        {rows.map((row) => {
          const shown = row.dates.filter((date) => weekOf(date) < weeks)
          const on = new Map(shown.map((date) => [weekOf(date), date]))
          return (
            <div key={row.name} className={styles.row} data-hue={row.hue}>
              <span className={styles.name}>{row.name}</span>
              {shown.length === 0 ? (
                <span className={styles.none}>{PROGRAMS.weeks.none}</span>
              ) : (
                <>
                  <span className={styles.weeks} aria-hidden="true">
                    {mondays.map((_, index) => {
                      const date = on.get(index)
                      return <span key={index} className={styles.week} data-on={date ? '' : undefined} title={date ? formatDay(date) : undefined} />
                    })}
                  </span>
                  <span className={ui.srOnly}>{shown.map(formatDay).join(', ')}</span>
                </>
              )}
            </div>
          )
        })}
      </div>
    </figure>
  )
}
