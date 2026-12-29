import { useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { HomeData, HomeHackathon } from '../../shared/home'
import { teamSpots, type Application } from '../../shared/match'
import { slugOf } from '../../shared/slug'
import { CloseIcon } from '../components/icons'
import { SampleTag } from '../components/SampleTag'
import ui from '../components/ui.module.css'
import { CARD } from '../content/hackathons'
import { DASHBOARD, DIRECTORY_PATH, ROUTE, TEAM } from '../content/studentHome'
import { api } from '../lib/api'
import { dateParts, formatRange } from '../lib/dates'
import { standingOf } from '../lib/nextHackathons'
import { routeTo, timeLeft, type Stop } from './agenda'
import look from './dashboard.module.css'
import { deadlineOf, goingTo, hackathonPath, type useAct } from './data'
import { GoButton } from './GoButton'
import { CheckIcon, PersonIcon, TrolleyIcon } from './icons'
import { Avatar, Facts, TeamMark, Tick } from './parts'
import styles from './student.module.css'

type Act = ReturnType<typeof useAct>

/** A stop on the way: what it is, where it stands, and what to do about it if anything. */
function stopOf(stop: Stop, item: HomeHackathon, act: Act): { title: string; text: string; todo?: ReactNode } {
  const { hackathon, entry, team, prep } = item
  const application = entry?.application ?? ''
  const mark = (to: Application) => () => act.act(`application-${hackathon.id}`, () => api(`/home/hackathons/${hackathon.id}/application`, { method: 'PUT', body: { application: to } }))
  const out = (label: string) =>
    hackathon.href && (
      <a className={ui.textLink} href={hackathon.href} target="_blank" rel="noopener noreferrer">
        {label} <span aria-hidden="true">↗</span>
        <span className={ui.srOnly}> {CARD.newTab}</span>
      </a>
    )
  switch (stop) {
    case 'apply':
      return {
        title: ROUTE.apply,
        text: ['accepted', 'rejected'].includes(application) ? ROUTE.sent : application ? '' : deadlineOf(item),
        todo: (
          <>
            {!application && !['closed', 'now'].includes(standingOf(hackathon).to) && out(ROUTE.applyOn)}
            {/* Once they've heard back it was sent; take the answer off first to change that. */}
            {entry && (application === '' || application === 'sent') && (
              <Tick label={DASHBOARD.applied} on={application === 'sent'} disabled={act.busy !== null} onChange={(on) => void mark(on ? 'sent' : '')()} />
            )}
          </>
        ),
      }
    case 'decision':
      return {
        title: ROUTE.decision,
        text: application ? ROUTE.answer[application] : ROUTE.notYet,
        // Both until there's an answer, then the one it was, to take off again.
        todo:
          application &&
          (['accepted', 'rejected'] as const)
            .filter((one) => application === 'sent' || application === one)
            .map((one) => <Tick key={one} label={ROUTE.answers[one]} on={application === one} disabled={act.busy !== null} onChange={(on) => void mark(on ? one : 'sent')()} />),
      }
    case 'team':
      return { title: ROUTE.team, text: team ? TEAM.markText(team.members.length, team.sizeGoal) : DASHBOARD.noTeam }
    case 'prep': {
      const day = prep && dateParts(prep.date)
      return {
        title: ROUTE.prep,
        text: prep && day ? `${day.weekday}, ${day.month} ${day.day}` : ROUTE.noPrep,
        todo: prep && <GoButton event={prep} quiet />,
      }
    }
    case 'weekend':
      return { title: ROUTE.weekend, text: formatRange(hackathon.starts, hackathon.ends) }
  }
}

/** The steps to being ready for it. */
function Route({ item, act }: { item: HomeHackathon; act: Act }) {
  return (
    <ol className={look.route} role="list" aria-label={ROUTE.label(item.hackathon.name)}>
      {routeTo(item, item.prep !== null && goingTo(item.prep)).map(({ stop, state }) => {
        const { title, text, todo } = stopOf(stop, item, act)
        return (
          <li key={stop} data-state={state} aria-current={state === 'here' ? 'step' : undefined}>
            <span className={look.stop} aria-hidden="true">
              {state === 'done' ? <CheckIcon /> : state === 'here' ? <TrolleyIcon /> : state === 'no' ? <CloseIcon /> : null}
            </span>
            <div>
              <h3>
                {title}
                {state === 'done' && <span className={ui.srOnly}>, {ROUTE.done}</span>}
              </h3>
              {text && <p>{text}</p>}
              {(stop === 'apply' || stop === 'decision' || item.entry?.application !== 'rejected') && todo}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/** Who's going with you, and how many places are still open. */
function Roster({ item, me }: { item: HomeHackathon; me: HomeData['me'] }) {
  const { hackathon, entry, team, looking } = item
  const members = team?.members ?? [{ id: me.id, name: me.name, photo: me.photo, brings: me.brings }]
  const size = entry ? teamSpots(team && { members: members.length, goal: team.sizeGoal }, entry.looking).goal : hackathon.teamMax
  const places = Math.max(0, size - members.length)
  const directory = hackathonPath(hackathon)
  return (
    <section className={look.roster} aria-labelledby="roster">
      <header>
        <h2 id="roster" className={ui.name}>
          {DASHBOARD.roster}
        </h2>
        <TeamMark size={members.length} goal={size} />
      </header>
      <ul role="list">
        {members.map((member) => (
          <li key={member.id}>
            <Avatar name={member.name} photo={member.photo} />
            <div>
              {member.id === me.id ? (
                <p>
                  {member.name} <span className={ui.small}>{DASHBOARD.you}</span>
                </p>
              ) : (
                <Link className={look.whole} to={`${directory}?who=${member.id}`}>
                  {member.name}
                </Link>
              )}
              <p className={ui.small}>{member.brings.join(', ')}</p>
            </div>
          </li>
        ))}
        {places > 0 && (
          <li className={look.openPlace}>
            <span aria-hidden="true">
              <PersonIcon hollow />
            </span>
            <p>{DASHBOARD.openPlaces(places)}</p>
          </li>
        )}
      </ul>
      <footer>
        {entry?.application === 'rejected' ? (
          <>
            <p className={ui.small}>{DASHBOARD.cardDown}</p>
            <Link className={ui.secondary} to={DIRECTORY_PATH}>
              {DASHBOARD.openDirectory}
            </Link>
          </>
        ) : (
          <>
            <p className={ui.small}>{places > 0 ? DASHBOARD.looking(looking) : DASHBOARD.teamFull}</p>
            <Link className={ui.secondary} to={directory}>
              {places > 0 ? DASHBOARD.find : DASHBOARD.openDirectory}
            </Link>
          </>
        )}
      </footer>
    </section>
  )
}

/** The clock, again every minute: the figure is in days, then hours. */
function useNow(): number {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

/**
 * The top of the dashboard: how long until your next hackathon, your agenda for it, and your team
 * beside it. Going to more than one, you pick which, and the address says so (?for). Going to none,
 * it's the next one there is, with a way to say you'll be there.
 */
export function NextHackathon({ items, item, me, act }: { items: readonly HomeHackathon[]; item: HomeHackathon; me: HomeData['me']; act: Act }) {
  const [params, setParams] = useSearchParams()
  const pick = (name: string) => setParams({ for: slugOf(name) }, { replace: true, preventScrollReset: true })
  const { hackathon, entry } = item
  const left = timeLeft(hackathon.starts, useNow())
  // Being turned down moves it to the end of the list; the page stays on it until they look away.
  const stay: Act = {
    ...act,
    act: (name, change) => {
      if (slugOf(hackathon.name) !== params.get('for')) pick(hackathon.name)
      return act.act(name, change)
    },
  }
  return (
    <div className={look.top}>
      <section className={look.hero} aria-labelledby="next-hackathon">
        <header>
          <div>
            <h2 id="next-hackathon">
              <Link to={hackathonPath(hackathon)}>{hackathon.name}</Link>
              {hackathon.placeholder && <SampleTag />} {typeof left === 'string' ? DASHBOARD.isOn : DASHBOARD.isIn}
            </h2>
            <p className={look.figure}>{typeof left === 'string' ? DASHBOARD[left] : DASHBOARD[left.unit](left.count)}</p>
            <p className={ui.small}>
              <Facts items={[formatRange(hackathon.starts, hackathon.ends), hackathon.location]} />
            </p>
          </div>
          <div className={look.side}>
            {items.length > 1 && (
              <div className={look.which} role="group" aria-label={DASHBOARD.which}>
                {items.map(({ hackathon: { id, name } }) => (
                  <button key={id} type="button" aria-pressed={id === hackathon.id} onClick={() => pick(name)}>
                    {name}
                  </button>
                ))}
              </div>
            )}
            {hackathon.href && (
              <a className={ui.secondary} href={hackathon.href} target="_blank" rel="noopener noreferrer">
                {DASHBOARD.website} <span aria-hidden="true">↗</span>
                <span className={ui.srOnly}>
                  {' '}
                  of {hackathon.name} {CARD.newTab}
                </span>
              </a>
            )}
          </div>
        </header>
        {entry ? (
          <div className={look.plan}>
            <h3 className={ui.name}>{ROUTE.title}</h3>
            <Route item={item} act={stay} />
          </div>
        ) : (
          <div className={look.plan}>
            <p>{DASHBOARD.notGoing}</p>
            <div className={styles.buttons}>
              {me.stage === 'published' && (
                <button
                  type="button"
                  className={ui.primary}
                  disabled={act.busy !== null}
                  onClick={() => act.act('go', () => api(`/home/hackathons/${hackathon.id}/entry`, { method: 'PUT', body: { looking: null, visible: true } }))}
                >
                  {DASHBOARD.going}
                </button>
              )}
              <Link className={ui.secondary} to={DIRECTORY_PATH}>
                {DASHBOARD.others}
              </Link>
            </div>
          </div>
        )}
      </section>
      <Roster item={item} me={me} />
    </div>
  )
}
