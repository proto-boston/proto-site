import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import type { HomeData, HomeHackathon } from '../../shared/home'
import { teamSpots, type Application } from '../../shared/match'
import { slugOf } from '../../shared/slug'
import { CloseIcon } from '../components/icons'
import { SampleTag } from '../components/SampleTag'
import ui from '../components/ui.module.css'
import { CARD } from '../content/hackathons'
import { DASHBOARD, ROUTE, TEAM, YOUR_TEAM } from '../content/studentHome'
import { api } from '../lib/api'
import { dateParts, formatRange } from '../lib/dates'
import { standingOf } from '../lib/nextHackathons'
import { routeTo, type Stop } from './agenda'
import { Countdown } from './Countdown'
import look from './dashboard.module.css'
import { deadlineOf, goingTo, hackathonPath, profilePath, type useAct } from './data'
import { GoButton } from './GoButton'
import { CheckIcon, PersonIcon, TrolleyIcon } from './icons'
import { Avatar, Facts, Pace, TeamMark, Tick } from './parts'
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
    case 'card':
      return {
        title: ROUTE.card,
        text: entry ? (entry.visible && application !== 'rejected' ? ROUTE.cardUp : ROUTE.cardHidden) : ROUTE.cardNone,
        todo: !entry && (
          <Link className={ui.textLink} to={profilePath(hackathon, 'edit')}>
            {DASHBOARD.makeCard}
          </Link>
        ),
      }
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
      return { title: ROUTE.weekend, text: formatRange(hackathon.starts, hackathon.ends), todo: out(ROUTE.site) }
  }
}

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
  const members = team?.members ?? [{ id: me.id, name: me.name, photo: me.showPhoto ? me.avatarUrl : null, brings: me.brings }]
  const size = entry ? teamSpots(team && { members: members.length, goal: team.sizeGoal }, entry.looking).goal : hackathon.teamMax
  const places = Math.max(0, size - members.length)
  const directory = hackathonPath(hackathon)
  const ref = useRef<HTMLElement>(null)
  const { hash, key } = useLocation()
  // Your Team in the sidebar comes here, and it lights up, since it may have been in view all along.
  useEffect(() => {
    if (hash === `#${YOUR_TEAM}`) ref.current?.focus({ preventScroll: true })
  }, [hash, key])
  return (
    <section ref={ref} id={YOUR_TEAM} tabIndex={-1} className={look.roster} aria-labelledby="roster">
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
            <a className={ui.secondary} href="#more-to-come">
              {DASHBOARD.others}
            </a>
          </>
        ) : (
          <>
            <p className={ui.small}>{places > 0 ? (entry && looking === 0 ? DASHBOARD.nobodyYet : DASHBOARD.looking(looking)) : DASHBOARD.teamFull}</p>
            <Link className={ui.secondary} to={directory}>
              {places > 0 ? DASHBOARD.find : DASHBOARD.openDirectory}
            </Link>
          </>
        )}
      </footer>
    </section>
  )
}

/**
 * The top of the dashboard: the time to your next hackathon, the way there as stops on a line, and
 * your team beside it. Going to more than one, you pick which, and the address says so (?for).
 */
export function NextHackathon({ items, asked, me, act }: { items: readonly HomeHackathon[]; asked: string | null; me: HomeData['me']; act: Act }) {
  const setParams = useSearchParams()[1]
  const item = items.find(({ hackathon }) => slugOf(hackathon.name) === asked) ?? items[0]
  const pick = (name: string) => setParams({ for: slugOf(name) }, { replace: true, preventScrollReset: true })
  const { hackathon, entry } = item
  // Being turned down moves it to the end of the list; the page stays on it until they look away.
  const stay: Act = {
    ...act,
    act: (name, change) => {
      if (slugOf(hackathon.name) !== asked) pick(hackathon.name)
      return act.act(name, change)
    },
  }
  return (
    <div className={look.top}>
      {items.length > 1 && (
        <div className={`${styles.which} ${look.which}`} role="group" aria-label={DASHBOARD.which}>
          {items.map(({ hackathon: { id, name } }) => (
            <button key={id} type="button" aria-pressed={id === hackathon.id} onClick={() => pick(name)}>
              {name}
            </button>
          ))}
        </div>
      )}
      <section className={look.hero} aria-labelledby="next-hackathon">
        <header>
          <Countdown starts={hackathon.starts} />
          <div>
            <h2 id="next-hackathon">
              <Link to={hackathonPath(hackathon)}>{hackathon.name}</Link>
              {hackathon.placeholder && <SampleTag />}
            </h2>
            <p className={ui.small}>
              <Facts items={[formatRange(hackathon.starts, hackathon.ends), hackathon.location, hackathon.travelCovered && CARD.travelCovered]} />
            </p>
            {entry ? <Pace goal={entry.goal} label /> : <p className={ui.small}>{DASHBOARD.notYours}</p>}
          </div>
        </header>
        <Route item={item} act={stay} />
      </section>
      <Roster item={item} me={me} />
    </div>
  )
}
