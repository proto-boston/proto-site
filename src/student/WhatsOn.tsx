import { useState } from 'react'
import { Link } from 'react-router'
import { Picture } from '../components/Picture'
import { SampleTag } from '../components/SampleTag'
import ui from '../components/ui.module.css'
import { EVENT_LINE, KIND_HUE } from '../content/events'
import { DASHBOARD } from '../content/studentHome'
import { dateParts, daysUntil, formatDay, formatRange } from '../lib/dates'
import { eventPath } from '../lib/paths'
import type { Thing } from './agenda'
import look from './dashboard.module.css'
import { deadlineOf, hackathonPath, profilePath } from './data'
import { GoButton } from './GoButton'
import { Pace, TeamMark } from './parts'

/** What a thing on the calendar says of itself, whichever kind it is. A hackathon is one of the big ones (DESIGN.md). */
const said = (thing: Thing) =>
  thing.kind === 'night'
    ? { key: `night-${thing.event.id}`, name: thing.event.title, sample: thing.event.placeholder, to: eventPath(thing.event), photo: thing.event.photo, kind: thing.event.kind, hue: KIND_HUE[thing.event.kind] }
    : { key: `hackathon-${thing.item.hackathon.id}`, name: thing.item.hackathon.name, sample: thing.item.hackathon.placeholder, to: hackathonPath(thing.item.hackathon), photo: thing.item.hackathon.photo, kind: DASHBOARD.hackathon, hue: 'rose' as const }

/** Where you stand with it, or how to go. */
function Yours({ thing }: { thing: Thing }) {
  if (thing.kind === 'night') return <GoButton event={thing.event} />
  const { entry, team, hackathon } = thing.item
  if (!entry) {
    return (
      <Link className={ui.secondary} to={profilePath(hackathon, 'edit')}>
        {DASHBOARD.makeCard}
        <span className={ui.srOnly}> for {hackathon.name}</span>
      </Link>
    )
  }
  return team ? <TeamMark size={team.members.length} goal={team.sizeGoal} /> : <Pace goal={entry.goal} label />
}

/** The next three things on, each a page of a calendar. */
export function NextUp({ things }: { things: readonly Thing[] }) {
  return (
    <section className={look.part} aria-labelledby="next-up">
      <header>
        <h2 id="next-up" className={ui.name}>
          {DASHBOARD.nextUp}
        </h2>
        <Link className={ui.textLink} to="/events">
          {DASHBOARD.allNights}
        </Link>
      </header>
      {things.length === 0 ? (
        <p>{DASHBOARD.noNights}</p>
      ) : (
        <ol className={look.days} role="list">
          {things.map((thing) => {
            const { key, name, sample, to, kind, hue } = said(thing)
            const { month, day, weekdayLong } = dateParts(thing.date)
            return (
              <li key={key} data-hue={hue}>
                <p className={look.date}>
                  <b>{day}</b>
                  <span>
                    {month}
                    <br />
                    {weekdayLong}
                  </span>
                  <span className={look.soon}>{EVENT_LINE.when(daysUntil(thing.date))}</span>
                </p>
                <div>
                  <h3>
                    <Link className={look.whole} to={to}>
                      {name}
                    </Link>
                    {sample && <SampleTag />}
                  </h3>
                  <p className={ui.small}>{thing.kind === 'night' ? thing.event.time : `${kind}, ${formatRange(thing.item.hackathon.starts, thing.item.hackathon.ends)}`}</p>
                  <p className={ui.small}>{thing.kind === 'night' ? thing.event.place : thing.item.hackathon.location}</p>
                </div>
                <Yours thing={thing} />
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

const KINDS = ['all', 'hackathon', 'night'] as const
/** How many show before "Show all": two rows on a wide screen. */
const FEW = 8

/** Everything else coming up, by its picture. */
export function MoreToCome({ things }: { things: readonly Thing[] }) {
  const [kind, setKind] = useState<(typeof KINDS)[number]>('all')
  const [all, setAll] = useState(false)
  if (things.length === 0) return null
  const both = KINDS.slice(1).every((one) => things.some((thing) => thing.kind === one))
  const shown = things.filter((thing) => !both || kind === 'all' || thing.kind === kind)
  return (
    <section className={look.part} aria-labelledby="more-to-come">
      <header>
        <h2 id="more-to-come" className={ui.name}>
          {DASHBOARD.more}
        </h2>
        {both && (
          <div className={look.kinds} role="group" aria-label={DASHBOARD.show}>
            {KINDS.map((one) => (
              <button key={one} type="button" aria-pressed={kind === one} onClick={() => setKind(one)}>
                {DASHBOARD.kinds[one]}
              </button>
            ))}
          </div>
        )}
      </header>
      <ul className={look.tiles} role="list">
        {(all ? shown : shown.slice(0, FEW)).map((thing) => {
          const { key, name, sample, to, photo, kind: what, hue } = said(thing)
          return (
            <li key={key} data-hue={hue}>
              <Picture src={photo} alt="" name={name} shape={1.9} rounded className={look.picture} />
              <p className={look.what}>
                <span>{what}</span>
                {thing.kind === 'night' ? formatDay(thing.date) : formatRange(thing.item.hackathon.starts, thing.item.hackathon.ends)}
              </p>
              <h3>
                <Link className={look.whole} to={to}>
                  {name}
                </Link>
                {sample && <SampleTag />}
              </h3>
              <p className={ui.small}>{thing.kind === 'night' ? thing.event.place : thing.item.hackathon.location}</p>
              <p className={ui.small}>{thing.kind === 'night' ? thing.event.time : thing.item.looking > 0 ? DASHBOARD.looking(thing.item.looking) : deadlineOf(thing.item)}</p>
            </li>
          )
        })}
      </ul>
      {!all && shown.length > FEW && (
        <button type="button" className={ui.secondary} onClick={() => setAll(true)}>
          {DASHBOARD.showAll(shown.length)}
        </button>
      )}
    </section>
  )
}
