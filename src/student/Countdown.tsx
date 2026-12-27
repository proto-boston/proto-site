import { useEffect, useState } from 'react'
import { CARD } from '../content/hackathons'
import { DASHBOARD } from '../content/studentHome'
import { startsAt } from '../lib/dates'
import { timeLeft } from './agenda'
import look from './dashboard.module.css'

/** The time, again on every second of the clock. */
function useNow(): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setTimeout(() => setNow(Date.now()), 1000 - (now % 1000))
    return () => clearTimeout(timer)
  }, [now])
  return now
}

/** Days, hours, minutes and seconds until a day begins, or that it's today or already on. */
export function Countdown({ starts }: { starts: string }) {
  const now = useNow()
  const start = startsAt(starts, '')
  const left = timeLeft(start - now)
  if (!left) return <p className={look.today}>{new Date(now).toDateString() === new Date(start).toDateString() ? DASHBOARD.today : CARD.now}</p>
  // Read out it's the days and hours: the rest would have changed by the time it's said.
  return (
    <div className={look.count} role="timer" aria-label={DASHBOARD.toGo(left.days, left.hours)}>
      {(['days', 'hours', 'minutes', 'seconds'] as const).map((unit) => (
        <p key={unit} aria-hidden="true">
          <b>{unit === 'days' ? left.days : String(left[unit]).padStart(2, '0')}</b>
          {DASHBOARD.units[unit]}
        </p>
      ))}
    </div>
  )
}
