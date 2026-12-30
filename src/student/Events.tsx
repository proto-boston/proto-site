import { useState } from 'react'
import { Link, useLoaderData, useSearchParams } from 'react-router'
import type { EntryInput, HomeData, HomeHackathon } from '../../shared/home'
import { Select } from '../components/Select'
import ui from '../components/ui.module.css'
import { CALENDAR, DASHBOARD, ROUTE } from '../content/studentHome'
import { api } from '../lib/api'
import { dateParts, isoToday } from '../lib/dates'
import { calendar, type Thing } from './agenda'
import { Cover } from './Cover'
import look from './dashboard.module.css'
import { deadlineOf, hackathonPath, useAct, useFreshOnReturn } from './data'
import { GoButton } from './GoButton'
import { Facts, Problem, Tick } from './parts'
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

/** Selecting a hackathon, which puts your card in its directory; then whether you've applied, and taking it back. */
function Pick({ item: { hackathon, entry, team } }: { item: HomeHackathon }) {
  const { act, busy, error } = useAct()
  const path = `/home/hackathons/${hackathon.id}`
  const its = <span className={ui.srOnly}>, {hackathon.name}</span>
  if (!entry) {
    return (
      <>
        <button
          type="button"
          className={ui.primary}
          disabled={busy !== null}
          onClick={() => void act('go', () => api(`${path}/entry`, { method: 'PUT', body: { looking: null, visible: true } satisfies EntryInput }))}
        >
          {busy ? CALENDAR.selecting : CALENDAR.select}
          {its}
        </button>
        <Problem>{error}</Problem>
      </>
    )
  }
  const { application } = entry
  return (
    <>
      <p className={styles.yours}>
        {CALENDAR.selected}
        {its}
      </p>
      {application === 'accepted' || application === 'rejected' ? (
        <p className={ui.small}>{ROUTE.answer[application]}</p>
      ) : (
        <Tick
          label={
            <>
              {DASHBOARD.applied}
              <span className={ui.srOnly}> to {hackathon.name}</span>
            </>
          }
          on={application === 'sent'}
          disabled={busy !== null}
          onChange={(on) => void act('applied', () => api(`${path}/application`, { method: 'PUT', body: { application: on ? 'sent' : '' } }))}
        />
      )}
      {team ? (
        <p className={ui.small}>{CALENDAR.onTeam}</p>
      ) : (
        <button type="button" className={styles.quiet} disabled={busy !== null} onClick={() => void act('remove', () => api(`${path}/entry`, { method: 'DELETE' }))}>
          {CALENDAR.remove}
          {its}
        </button>
      )}
      <Problem>{error}</Problem>
    </>
  )
}

/** One of them in the list: when, what it looks like, what it is, and how to go. */
function Row({ thing, picks }: { thing: Thing; picks: boolean }) {
  const it = said(thing)
  const { weekday, day } = dateParts(thing.date)
  return (
    <li data-hue={it.hue}>
      <p className={look.date}>
        {weekday}
        <b>{day}</b>
      </p>
      <Cover kind={it.kind} of={it.of} photo={it.photo} logo={it.logo} />
      <div>
        <Name of={it} />
        <p className={ui.small}>
          <span className={look.kind}>{it.kind}</span> <Facts items={[thing.kind === 'hackathon' ? it.dates : it.time, it.place]} />
        </p>
        {it.text && <p className={look.text}>{it.text}</p>}
        {thing.kind === 'hackathon' && (
          <p className={look.also}>
            <Link className={ui.textLink} to={hackathonPath(thing.item.hackathon)}>
              {CALENDAR.who}
              <span className={ui.srOnly}> to {it.name}</span>
            </Link>
            <span className={ui.small}>{deadlineOf(thing.item)}</span>
          </p>
        )}
      </div>
      <div className={look.go}>
        {thing.kind === 'night' ? (
          <GoButton event={thing.event} />
        ) : (
          <>
            {picks && <Pick item={thing.item} />}
          </>
        )}
      </div>
    </li>
  )
}

/** /home/events: the whole calendar, month by month, and where you select your hackathons. ?show narrows it to those or to our own nights. */
export function Events() {
  const { me, hackathons, events } = useLoaderData<HomeData>()
  const [params, setParams] = useSearchParams()
  useFreshOnReturn()
  const asked = params.get('show')
  const kind: Kind = asked === 'hackathon' || asked === 'night' ? asked : 'all'
  const shown = ofKind(calendar(hackathons, events), kind)
  const months = byMonth(shown)
  const [wanted, setMonth] = useState('all')
  // One that has nothing of this kind in it isn't in the menu.
  const month = months.some(([name]) => name === wanted) ? wanted : 'all'
  return (
    <Shell me={me} title={CALENDAR.title} lede={CALENDAR.lede}>
      <div className={look.pickers}>
        <KindTabs kind={kind} onPick={(one) => setParams(one === 'all' ? {} : { show: one }, { replace: true, preventScrollReset: true })} />
        {months.length > 1 && (
          <div>
            <Select
              name="month"
              aria-label={CALENDAR.month}
              className={styles.box}
              listClassName={styles.menu}
              options={[{ value: 'all', label: CALENDAR.everyMonth }, ...months.map(([name]) => ({ value: name, label: name }))]}
              value={month}
              onChange={setMonth}
            />
          </div>
        )}
      </div>
      {shown.length === 0 && <p>{kind === 'all' ? CALENDAR.none : DASHBOARD.noLater}</p>}
      {(month === 'all' ? months : months.filter(([name]) => name === month)).map(([name, things]) => (
        <section key={name} className={look.month} aria-label={name}>
          <h2 className={ui.name}>{name}</h2>
          <ul role="list">
            {things.map((thing) => (
              <Row key={said(thing).key} thing={thing} picks={me.stage === 'published'} />
            ))}
          </ul>
        </section>
      ))}
    </Shell>
  )
}
