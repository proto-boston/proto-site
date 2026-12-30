import { DASHBOARD } from '../content/studentHome'
import type { timeLeft } from './agenda'
import look from './dashboard.module.css'

/** Days, hours, minutes and seconds, each in a place of its own, or that it's today or already on. */
export function Countdown({ left }: { left: ReturnType<typeof timeLeft> }) {
  if (typeof left === 'string') return <p className={look.figure}>{DASHBOARD[left]}</p>
  // Read out it's the days and hours: the rest would have changed by the time it's said.
  return (
    <div className={look.count} role="timer" aria-label={DASHBOARD.toGo(left.days, left.hours)}>
      {(['days', 'hours', 'minutes', 'seconds'] as const).map((unit) => (
        <p key={unit} aria-hidden="true">
          <b className={look.figure}>{unit === 'days' ? left.days : String(left[unit]).padStart(2, '0')}</b>
          {DASHBOARD.units[unit]}
        </p>
      ))}
    </div>
  )
}
