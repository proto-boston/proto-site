import { useState, type ReactNode } from 'react'
import { Link, useLoaderData, useSearchParams } from 'react-router'
import type { HomeData, HomeEvent, HomeHackathon, IncomingRequest } from '../../shared/home'
import { PageIntro } from '../components/PageIntro'
import { SampleTag } from '../components/SampleTag'
import ui from '../components/ui.module.css'
import { CARD } from '../content/hackathons'
import { RSVP } from '../content/events'
import { ASK, DASHBOARD, NIGHT, PROFILE_PATH, SIGNED_OUT } from '../content/studentHome'
import { api } from '../lib/api'
import { dateParts, daysUntil, formatDay, formatRange } from '../lib/dates'
import { standingOf } from '../lib/nextHackathons'
import { hackathonPath, listed, safeNext, signInHref, useAct, useFreshOnReturn } from './data'
import { Avatar, Facts, GoalMark, Problem, Tick } from './parts'
import { rememberSignedIn } from './signedIn'
import styles from './student.module.css'

/** How many of the hackathons ahead show before "Show all". */
const FEW = 6

function Section({ title, lede, children }: { title: string; lede?: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <div className={styles.margin}>
        <h2 className={ui.sectionTitle} data-fog-clear>{title}</h2>
        {lede && <p className={ui.small}>{lede}</p>}
      </div>
      <div>{children}</div>
    </section>
  )
}

function SignedOut() {
  const [params] = useSearchParams()
  const error = params.get('error')
  return (
    <div className={ui.page}>
      <PageIntro intro={{ path: '~/proto/home', title: SIGNED_OUT.title, lede: SIGNED_OUT.lede }} spread>
        {error && <Problem>{SIGNED_OUT.errors[error] ?? SIGNED_OUT.errors.google}</Problem>}
        <a className={ui.primary} href={signInHref(safeNext(params.get('next')))} data-fog-clear="box">
          {SIGNED_OUT.cta}
        </a>
        <p className={ui.small} data-fog-clear>
          {SIGNED_OUT.who} {SIGNED_OUT.privacy}{' '}
          <Link className={ui.textLink} to="/privacy">
            {SIGNED_OUT.privacyLink}
          </Link>
        </p>
      </PageIntro>
      <ul className={ui.rows} role="list">
        {SIGNED_OUT.points.map((point) => (
          <li key={point.title} className={styles.point}>
            <h2 className={ui.name}>{point.title}</h2>
            <p>{point.text}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

type Act = ReturnType<typeof useAct>

function Ask({ request, act }: { request: IncomingRequest; act: Act }) {
  const { from, hackathon } = request
  const answer = (how: 'accept' | 'decline') => act.act(`${how}-${request.id}`, () => api(`/home/requests/${request.id}/${how}`, { method: 'POST' }))
  return (
    <li className={styles.person}>
      <Avatar name={from.name} photo={from.photo} />
      <div className={styles.personText} data-fog-clear>
        <h3 className={ui.name}>{from.name}</h3>
        <p className={ui.small}>
          <Facts items={[ASK.wants(hackathon.name), from.year, from.major]} />
        </p>
        {from.goal && <GoalMark goal={from.goal} />}
        {request.note && <p>“{request.note}”</p>}
      </div>
      <div className={styles.buttons}>
        <button type="button" className={ui.secondary} disabled={act.busy !== null} onClick={() => answer('accept')}>
          {act.busy === `accept-${request.id}` ? ASK.accepting : ASK.accept}
        </button>
        <button type="button" className={styles.quiet} disabled={act.busy !== null} onClick={() => answer('decline')}>
          {ASK.decline}
        </button>
        <Link className={ui.textLink} to={hackathonPath(hackathon, `?who=${from.id}`)}>
          {ASK.see}
        </Link>
      </div>
    </li>
  )
}

/** When to have applied by, if that's known, or how soon it starts. */
function deadline(item: HomeHackathon['hackathon']): string {
  const standing = standingOf(item)
  if (standing.to === 'now') return CARD.now
  if (standing.to === 'closed') return CARD.closed
  return standing.to === 'deadline' ? `${CARD.applyBy} ${formatDay(item.applyBy)}` : `${CARD.starts} ${CARD.startsIn(standing.days)}`
}

function HackathonRow({ item, act }: { item: HomeHackathon; act: Act }) {
  const { hackathon, entry, team } = item
  // The names come in the order they joined; the reader knows who they are.
  return (
    <li className={styles.hackathon}>
      <p className={styles.when} data-fog-clear>{formatRange(hackathon.starts, hackathon.ends)}</p>
      <div className={styles.personText} data-fog-clear>
        <h3 className={ui.name}>
          <Link className={styles.rowLink} to={hackathonPath(hackathon)}>
            {hackathon.name}
          </Link>
          {hackathon.placeholder && <SampleTag />}
        </h3>
        <p className={ui.small}>
          <Facts items={[hackathon.location, deadline(hackathon), hackathon.travelCovered && CARD.travelCovered]} />
        </p>
        {entry && <GoalMark goal={entry.goal} />}
      </div>
      <div className={styles.side} data-fog-clear>
        {team ? (
          <>
            <p className={styles.yours}>{DASHBOARD.teamOf(team.members.length, team.sizeGoal)}</p>
            <p className={ui.small}>{listed(team.members)}</p>
          </>
        ) : (
          <>
            {entry && <p>{DASHBOARD.noTeam}</p>}
            <p className={ui.small}>{DASHBOARD.looking(item.looking)}</p>
          </>
        )}
        {entry && (
          <Tick
            label={DASHBOARD.applied}
            on={entry.applied}
            disabled={act.busy !== null}
            onChange={(applied) => act.act(`applied-${hackathon.id}`, () => api(`/home/hackathons/${hackathon.id}/applied`, { method: 'PUT', body: { applied } }))}
          />
        )}
      </div>
    </li>
  )
}

const siteOf = (href: string) => {
  try {
    const host = new URL(href).hostname.replace(/^www\./, '')
    return host === 'lu.ma' || host === 'luma.com' ? 'Luma' : null
  } catch {
    return null
  }
}

/** Go to a night: on Luma if that's where its sign-up is, or right here, since we know who you are. */
export function GoButton({ event, act }: { event: HomeEvent; act: Act }) {
  if (event.registerUrl) {
    return (
      <a className={ui.secondary} href={event.registerUrl} target="_blank" rel="noopener noreferrer">
        {RSVP.registerOn(siteOf(event.registerUrl))} <span aria-hidden="true">↗</span>
        <span className={ui.srOnly}> (opens in a new tab)</span>
      </a>
    )
  }
  if (event.going) return <p className={styles.yours}>{NIGHT.going}</p>
  return (
    <button
      type="button"
      className={ui.secondary}
      disabled={act.busy !== null}
      onClick={() => act.act(`rsvp-${event.id}`, () => api(`/home/events/${event.id}/rsvp`, { method: 'POST' }))}
    >
      {act.busy === `rsvp-${event.id}` ? NIGHT.saving : NIGHT.rsvp}
      <span className={ui.srOnly}> for {event.title}</span>
    </button>
  )
}

function Night({ event, plans, act }: { event: HomeEvent; plans: string[]; act: Act }) {
  const { month, day, weekdayLong } = dateParts(event.date)
  return (
    <li className={styles.hackathon}>
      <p className={styles.when} data-fog-clear>
        {weekdayLong}
        <br />
        {month} {day}
      </p>
      <div className={styles.personText} data-fog-clear>
        <h3 className={ui.name}>
          {event.title}
          {event.placeholder && <SampleTag />}
        </h3>
        <p className={ui.small}>
          <Facts items={[event.time, event.place]} />
        </p>
        {plans.length > 0 && <p className={styles.goal}>{DASHBOARD.prepFor(plans)}</p>}
      </div>
      <div className={styles.side} data-fog-clear>
        <GoButton event={event} act={act} />
      </div>
    </li>
  )
}

function ledeFor({ me, requests, hackathons }: HomeData): string {
  if (!me.ready) return DASHBOARD.lede.profile
  if (requests.length) return DASHBOARD.lede.requests(requests.length)
  const next = hackathons.find((item) => item.entry)
  if (next) return DASHBOARD.lede.next(next.hackathon.name, CARD.startsIn(Math.max(0, daysUntil(next.hackathon.starts))))
  return hackathons.length ? DASHBOARD.lede.pick : DASHBOARD.lede.none
}

function SignedIn({ data }: { data: HomeData }) {
  const { me, requests, hackathons, events } = data
  const act = useAct()
  const [all, setAll] = useState(false)
  useFreshOnReturn()

  const mine = hackathons.filter((item) => item.entry)
  const others = hackathons.filter((item) => !item.entry)
  const plansAt = (event: HomeEvent) => hackathons.filter((item) => item.prep?.id === event.id).map((item) => item.hackathon.name)
  const signOut = () =>
    act.act('sign-out', async () => {
      await api('/auth/student-logout', { method: 'POST' })
      rememberSignedIn(false)
    })

  return (
    <div className={ui.page} data-hue="iris">
      <PageIntro intro={{ path: '~/proto/home', title: DASHBOARD.title(me.name.split(/\s+/)[0]), lede: ledeFor(data) }} spread>
        <div className={styles.buttons}>
          {me.ready ? (
            <Link className={ui.textLink} to={PROFILE_PATH} data-fog-clear>
              {DASHBOARD.profile}
            </Link>
          ) : (
            <Link className={ui.primary} to={PROFILE_PATH} data-fog-clear="box">
              {DASHBOARD.fillProfile}
            </Link>
          )}
          <button type="button" className={styles.quiet} onClick={signOut} data-fog-clear>
            {DASHBOARD.signOut}
          </button>
        </div>
      </PageIntro>

      <Problem>{act.error}</Problem>

      {requests.length > 0 && (
        <Section title={DASHBOARD.asks}>
          <ul className={ui.rows} role="list">
            {requests.map((request) => (
              <Ask key={request.id} request={request} act={act} />
            ))}
          </ul>
        </Section>
      )}

      {mine.length > 0 && (
        <Section title={DASHBOARD.yours}>
          <ul className={ui.rows} role="list">
            {mine.map((item) => (
              <HackathonRow key={item.hackathon.id} item={item} act={act} />
            ))}
          </ul>
        </Section>
      )}

      {others.length > 0 && (
        <Section title={DASHBOARD.ahead}>
          <ul className={ui.rows} role="list">
            {(all ? others : others.slice(0, FEW)).map((item) => (
              <HackathonRow key={item.hackathon.id} item={item} act={act} />
            ))}
          </ul>
          {!all && others.length > FEW && (
            <button type="button" className={`${ui.secondary} ${styles.more}`} onClick={() => setAll(true)}>
              {DASHBOARD.showAll(others.length)}
            </button>
          )}
        </Section>
      )}

      <Section title={DASHBOARD.nights} lede={DASHBOARD.nightsLede}>
        {events.length === 0 ? (
          <p>{DASHBOARD.noNights}</p>
        ) : (
          <ul className={ui.rows} role="list">
            {events.slice(0, FEW).map((event) => (
              <Night key={event.id} event={event} plans={plansAt(event)} act={act} />
            ))}
          </ul>
        )}
        <Link className={`${ui.textLink} ${styles.more}`} to="/events">
          {DASHBOARD.allNights}
        </Link>
      </Section>
    </div>
  )
}

/** /home: what's on for you, or the way in when you're signed out. */
export function Dashboard() {
  const data = useLoaderData<HomeData | null>()
  return data ? <SignedIn data={data} /> : <SignedOut />
}
