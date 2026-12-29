import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { SampleTag } from '../components/SampleTag'
import ui from '../components/ui.module.css'
import { CALENDAR, DASHBOARD, EVENTS_PATH } from '../content/studentHome'
import { dateParts } from '../lib/dates'
import { LATER, type Thing } from './agenda'
import { Cover } from './Cover'
import look from './dashboard.module.css'
import styles from './student.module.css'
import { KINDS, ofKind, said, type Kind } from './things'

/** Its name, as the way to it. The whole thing it names takes the press. */
export const Name = ({ of: { name, to, sample } }: { of: ReturnType<typeof said> }) => (
  <h3>
    <Link className={look.whole} to={to}>
      {name}
    </Link>
    {sample && <SampleTag />}
  </h3>
)

/** The next three that aren't a weekly build night, whether or not you're going. */
export function MajorEvents({ things }: { things: readonly Thing[] }) {
  return (
    <section className={look.part} aria-labelledby="major">
      <header>
        <h2 id="major" className={ui.name}>
          {DASHBOARD.major}
        </h2>
        <Link className={ui.textLink} to={EVENTS_PATH}>
          {DASHBOARD.allEvents}
        </Link>
      </header>
      {things.length === 0 ? (
        <p>{DASHBOARD.noMajor}</p>
      ) : (
        <ol className={look.days} role="list">
          {things.map((thing) => {
            const it = said(thing)
            const { month, day } = dateParts(thing.date)
            return (
              <li key={it.key} data-hue={it.hue}>
                <Cover kind={it.kind} name={it.name} photo={it.photo} logo={it.logo} />
                <div className={look.told}>
                  <p className={look.date}>
                    {month}
                    <b>{day}</b>
                  </p>
                  <div>
                    <Name of={it} />
                    <p className={ui.small}>{[it.time, it.place].filter(Boolean).join(', ')}</p>
                    {it.mine && <p className={styles.yours}>{CALENDAR.going}</p>}
                  </div>
                </div>
                {it.text && <p className={look.text}>{it.text}</p>}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

/** All of it, only hackathons, or only Proto's own nights. */
export const KindTabs = ({ kind, onPick }: { kind: Kind; onPick: (kind: Kind) => void }) => (
  <div className={look.kinds} role="group" aria-label={CALENDAR.show}>
    {KINDS.map((one) => (
      <button key={one} type="button" aria-pressed={kind === one} onClick={() => onPick(one)}>
        {CALENDAR.kinds[one]}
      </button>
    ))}
  </div>
)

/** The five after those, by picture. The Events page has the rest. */
export function LaterEvents({ things }: { things: readonly Thing[] }): ReactNode {
  const [kind, setKind] = useState<Kind>('all')
  if (things.length === 0) return null
  const shown = ofKind(things, kind).slice(0, LATER)
  return (
    <section className={look.part} aria-labelledby="later">
      <header>
        <h2 id="later" className={ui.name}>
          {DASHBOARD.later}
        </h2>
        <KindTabs kind={kind} onPick={setKind} />
      </header>
      {shown.length === 0 ? (
        <p>{DASHBOARD.noLater}</p>
      ) : (
        <ul className={look.tiles} role="list">
          {shown.map((thing) => {
            const it = said(thing)
            return (
              <li key={it.key} data-hue={it.hue}>
                <Cover kind={it.kind} name={it.name} photo={it.photo} logo={it.logo} />
                <Name of={it} />
                <p className={ui.small}>{it.dates}</p>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
