import { Link, useLoaderData, useSearchParams } from 'react-router'
import type { HomeData } from '../../shared/home'
import ui from '../components/ui.module.css'
import { CALENDAR, DASHBOARD } from '../content/studentHome'
import { dateParts, isoToday } from '../lib/dates'
import { calendar, type Thing } from './agenda'
import { Cover } from './Cover'
import look from './dashboard.module.css'
import { deadlineOf, hackathonPath, useFreshOnReturn } from './data'
import { GoButton } from './GoButton'
import { Facts } from './parts'
import { Shell } from './Shell'
import styles from './student.module.css'
import { ofKind, said, type Kind } from './things'
import { KindTabs, Name } from './WhatsOn'

/** Everything in one month, under its name; the year goes with it once it isn't this one's. */
function byMonth(things: readonly Thing[]) {
  const months = new Map<string, Thing[]>()
  for (const thing of things) {
    const year = thing.date.slice(0, 4)
    const name = `${dateParts(thing.date).monthLong}${isoToday().startsWith(year) ? '' : ` ${year}`}`
    months.set(name, [...(months.get(name) ?? []), thing])
  }
  return [...months]
}

/** One of them in the list: when, what it looks like, what it is, and how to go. */
function Row({ thing }: { thing: Thing }) {
  const it = said(thing)
  const { weekday, day } = dateParts(thing.date)
  return (
    <li data-hue={it.hue}>
      <p className={look.date}>
        {weekday}
        <b>{day}</b>
      </p>
      <Cover kind={it.kind} name={it.name} photo={it.photo} logo={it.logo} />
      <div>
        <Name of={it} />
        <p className={ui.small}>
          <span className={look.kind}>{it.kind}</span> <Facts items={[thing.kind === 'hackathon' ? it.dates : it.time, it.place]} />
        </p>
        {it.text && <p className={look.text}>{it.text}</p>}
      </div>
      <div className={look.go}>
        {thing.kind === 'night' ? (
          <GoButton event={thing.event} />
        ) : (
          <>
            {it.mine && <p className={styles.yours}>{CALENDAR.going}</p>}
            <Link className={ui.secondary} to={hackathonPath(thing.item.hackathon)}>
              {CALENDAR.who}
              <span className={ui.srOnly}> to {it.name}</span>
            </Link>
            <p className={ui.small}>{deadlineOf(thing.item)}</p>
          </>
        )}
      </div>
    </li>
  )
}

/** /home/events: the whole calendar, month by month. ?show narrows it to hackathons or to our own nights. */
export function Events() {
  const { me, hackathons, events } = useLoaderData<HomeData>()
  const [params, setParams] = useSearchParams()
  useFreshOnReturn()
  const asked = params.get('show')
  const kind: Kind = asked === 'hackathon' || asked === 'night' ? asked : 'all'
  const shown = ofKind(calendar(hackathons, events), kind)
  return (
    <Shell me={me} title={CALENDAR.title} lede={CALENDAR.lede}>
      <KindTabs kind={kind} onPick={(one) => setParams(one === 'all' ? {} : { show: one }, { replace: true, preventScrollReset: true })} />
      {shown.length === 0 && <p>{kind === 'all' ? CALENDAR.none : DASHBOARD.noLater}</p>}
      {byMonth(shown).map(([month, things]) => (
        <section key={month} className={look.month} aria-label={month}>
          <h2 className={ui.name}>{month}</h2>
          <ul role="list">
            {things.map((thing) => (
              <Row key={said(thing).key} thing={thing} />
            ))}
          </ul>
        </section>
      ))}
    </Shell>
  )
}
