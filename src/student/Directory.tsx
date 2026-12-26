import { useMemo, useState } from 'react'
import { Link, useLoaderData, useLocation, useNavigationType, useRouteError, useSearchParams } from 'react-router'
import { YEARS } from '../../shared/constants'
import type { HackathonHomeData, Person, Team } from '../../shared/home'
import { applyFilters, filterToDrop, GOALS, isActive, matchOf, NO_FILTERS, PARTS, SORTS, sortPeople, sponsorOf, TOPICS, type FilterKey, type Filters, type Match } from '../../shared/match'
import { inputClass } from '../components/formFields'
import { PageIntro } from '../components/PageIntro'
import { LoadError } from '../components/RouteStates'
import { SampleTag } from '../components/SampleTag'
import { Select } from '../components/Select'
import ui from '../components/ui.module.css'
import { MODE_LABEL } from '../content/hackathons'
import { DIRECTORY, FACTS, GOAL_COPY, HACKATHON, HOME_PATH, PERSON, TEAM } from '../content/studentHome'
import { api, ApiError } from '../lib/api'
import { dateParts, formatDay, formatRange } from '../lib/dates'
import { GoButton } from './Dashboard'
import { hackathonPath, listed, useAct, useFreshOnReturn } from './data'
import { clearFilters, readFilters, readSort, writeFilters } from './filters'
import { reasonsFor, roomLine } from './fit'
import { Avatar, Choices, Confirm, Facts, GoalMark, Problem, Tick } from './parts'
import { PersonDialog } from './PersonDialog'
import styles from './student.module.css'

type Act = ReturnType<typeof useAct>
type Fitted = Person & { match: Match | null }

const KEYS = Object.keys(NO_FILTERS) as FilterKey[]
const plain = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

/** The night to plan it at and who's sponsoring. Linked from the top, since the people come first. */
function About({ data, act }: { data: HackathonHomeData; act: Act }) {
  const { hackathon, prep } = data
  const day = prep && dateParts(prep.date)
  return (
    <div id="plan" className={styles.about}>
      <section>
        <h2 className={ui.name}>{FACTS.prep}</h2>
        {prep && day ? (
          <>
            <p>
              {day.weekdayLong}, {day.monthLong} {day.day}
              {prep.placeholder && <SampleTag />}
            </p>
            <p className={ui.small}>
              <Facts items={[prep.time, prep.place]} />
            </p>
            {prep.text && <p className={ui.small}>{prep.text}</p>}
            <GoButton event={prep} act={act} />
          </>
        ) : (
          <p className={ui.small}>{FACTS.noPrep}</p>
        )}
      </section>
      <section>
        <h2 className={ui.name}>{FACTS.sponsors}</h2>
        {hackathon.sponsors.length === 0 ? (
          <p className={ui.small}>{FACTS.noSponsors}</p>
        ) : (
          <ul className={styles.sponsors}>
            {hackathon.sponsors.map(sponsorOf).map(({ name, offer }) => (
              <li key={`${name}${offer}`}>
                {name}
                {offer && <span className={ui.small}>{offer}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

/** Your team, once someone has said yes: who's on it and how to reach them. */
function TeamStrip({ team, me, act }: { team: Team; me: number; act: Act }) {
  return (
    <section className={styles.section}>
      <div className={styles.margin}>
        <h2 className={ui.sectionTitle}>{TEAM.title}</h2>
        <p className={ui.small}>{TEAM.room(team.sizeGoal - team.members.length)}</p>
      </div>
      <div>
        <ul className={ui.rows} role="list">
          {team.members.map((member) => (
            <li key={member.id} className={styles.person}>
              <Avatar name={member.name} photo={member.photo} />
              <div className={styles.personText} data-fog-clear>
                <h3 className={ui.name}>{member.name}</h3>
                <p className={ui.small}>{listed(member.brings)}</p>
              </div>
              {member.id !== me && (
                <p className={styles.links}>
                  <a className={ui.textLink} href={`mailto:${member.email}`}>
                    {member.email}
                  </a>
                  {member.discord && <span className={ui.small}>{PERSON.discord}: {member.discord}</span>}
                </p>
              )}
            </li>
          ))}
        </ul>
        <div className={styles.more}>
          <Confirm
            label={TEAM.leave}
            text={team.members.length === 2 ? `${TEAM.leaveLast} ${TEAM.leaveText}` : TEAM.leaveText}
            yes={TEAM.leaveYes}
            no={TEAM.leaveNo}
            busy={act.busy !== null}
            onYes={() => act.act('leave', () => api(`/home/teams/${team.id}/leave`, { method: 'POST' }))}
          />
        </div>
      </div>
    </section>
  )
}

function FilterPanel({ people, filters, set }: { people: readonly Person[]; filters: Filters; set: (change: Partial<Filters>) => void }) {
  // Only the years and majors someone here has: a choice that finds nobody isn't one.
  const years = YEARS.filter((year) => people.some((person) => person.year === year) || filters.year.includes(year))
  const majors = [...new Set([...people.map((person) => person.major).filter(Boolean), ...filters.major])].toSorted((a, b) => a.localeCompare(b))
  return (
    <>
      <Choices name="goal" legend={DIRECTORY.goal} choices={GOALS.map((value) => ({ value, label: GOAL_COPY[value].label }))} picked={filters.goal} onPick={(goal) => set({ goal })} />
      <Choices name="topic" legend={DIRECTORY.topic} choices={plain(TOPICS)} picked={filters.topic} onPick={(topic) => set({ topic })} />
      <Choices name="brings" legend={DIRECTORY.brings} choices={plain(PARTS)} picked={filters.brings} onPick={(brings) => set({ brings })} />
      <Choices name="year" legend={DIRECTORY.year} choices={plain(years)} picked={filters.year} onPick={(year) => set({ year })} />
      <Choices name="major" legend={DIRECTORY.major} choices={plain(majors)} picked={filters.major} onPick={(major) => set({ major })} />
    </>
  )
}

function PersonRow({ person, href }: { person: Fitted; href: string }) {
  // The goal is on the row already, so the line says something else if there is something else.
  const reasons = reasonsFor(person, person.match)
  const reason = reasons[person.match?.sameGoal && reasons.length > 1 ? 1 : 0]
  const { state } = person.standing
  return (
    <li className={`${styles.person} ${styles.pressable}`}>
      <Avatar name={person.name} photo={person.photo} />
      <div className={styles.personText} data-fog-clear>
        <h3 className={ui.name}>
          <Link className={styles.rowLink} to={href} preventScrollReset>
            {person.name}
          </Link>
        </h3>
        <p className={ui.small}>
          <Facts items={[person.year, person.major]} />
        </p>
        <p>{person.building || person.bio}</p>
        <p className={ui.small}>
          <Facts items={person.topics} />
        </p>
      </div>
      <div className={styles.side} data-fog-clear>
        <GoalMark goal={person.goal} />
        <p className={ui.small}>{roomLine(person)}</p>
        {state === 'sent' && <p className={styles.waiting}>{DIRECTORY.states.sent}</p>}
        {state === 'received' && <p className={styles.yours}>{DIRECTORY.states.received}</p>}
        {(state === 'none' || state === 'declined') && reason && <p className={ui.small}>{reason}</p>}
      </div>
    </li>
  )
}

const withoutWho = (params: URLSearchParams) => {
  const next = new URLSearchParams(params)
  next.delete('who')
  return next
}

/**
 * The search, filters and order, and whose card is open. The address keeps them all, but it catches
 * up a moment after each change, so the page holds its own copy: otherwise a box you tick would
 * flick back first and quick typing would lose letters. Back and forward put the copy right.
 */
function useView() {
  const [params, setParams] = useSearchParams()
  const { key } = useLocation()
  const moved = useNavigationType() === 'POP'
  const [view, setView] = useState(() => withoutWho(params))
  const [at, setAt] = useState(key)
  if (key !== at) {
    setAt(key)
    if (moved) setView(withoutWho(params))
  }
  const change = (next: URLSearchParams) => {
    setView(next)
    setParams(next, { replace: true, preventScrollReset: true })
  }
  return {
    view,
    change,
    who: params.get('who'),
    openHref: (id: number) => {
      const next = new URLSearchParams(view)
      next.set('who', String(id))
      return `?${next}`
    },
    close: () => change(view),
  }
}

/** /home/hackathons/:name: who's going to one hackathon, and who among them fits you. */
export function Directory() {
  const data = useLoaderData<HackathonHomeData>()
  const { me, hackathon, entry, team, people, prep } = data
  const { view, change, who, openHref, close } = useView()
  const [showFilters, setShowFilters] = useState(false)
  const act = useAct()
  useFreshOnReturn()

  const filters = readFilters(view)
  const sort = readSort(view, entry !== null)
  const set = (some: Partial<Filters>) => change(writeFilters(view, some))

  const fitted = useMemo<Fitted[]>(
    () => people.map((person) => ({ ...person, match: entry && matchOf({ ...entry, brings: me.brings }, person) })),
    [people, entry, me.brings],
  )
  // Your team has its own place above, so the list is the people you could still ask.
  const others = fitted.filter((person) => person.standing.state !== 'teammate')
  const shown = sortPeople(applyFilters(others, filters), sort)
  const on = KEYS.filter((key) => key !== 'q' && key !== 'room' && isActive(filters, key)).length
  const drop = shown.length === 0 ? filterToDrop(others, filters) : null
  const open = fitted.find((person) => String(person.id) === who)

  const cardPath = hackathonPath(hackathon, '/card')
  const place = hackathon.mode === 'online' ? MODE_LABEL.online : hackathon.location
  const apply = hackathon.applyBy < hackathon.starts ? ` ${FACTS.apply} ${formatDay(hackathon.applyBy)}.` : ''

  return (
    <div className={ui.page} data-hue="iris">
      <PageIntro
        intro={{ path: '~/proto/home/hackathons', title: hackathon.name, lede: `${formatRange(hackathon.starts, hackathon.ends)}, ${place}.${apply}` }}
        crumb={{ label: HACKATHON.crumb, href: HOME_PATH }}
        spread
      >
        <div className={styles.buttons}>
          <Link className={entry ? ui.secondary : ui.primary} to={cardPath} data-fog-clear="box">
            {entry ? DIRECTORY.yourCard : DIRECTORY.makeCard}
          </Link>
          <Link className={ui.textLink} to="#plan" data-fog-clear>
            {prep ? FACTS.prepOn(formatDay(prep.date)) : FACTS.sponsors}
          </Link>
          {hackathon.href && (
            <a className={ui.textLink} href={hackathon.href} target="_blank" rel="noopener noreferrer" data-fog-clear>
              {HACKATHON.site} <span aria-hidden="true">↗</span>
              <span className={ui.srOnly}> (opens in a new tab)</span>
            </a>
          )}
        </div>
        {(!entry || !entry.visible) && (
          <p className={ui.small} data-fog-clear>
            {entry ? DIRECTORY.hidden : DIRECTORY.noCard}
          </p>
        )}
      </PageIntro>

      {!open && <Problem>{act.error}</Problem>}
      {team && <TeamStrip team={team} me={me.id} act={act} />}

      {others.length === 0 ? (
        <p>{entry ? DIRECTORY.emptyMine : DIRECTORY.empty}</p>
      ) : (
        <section className={styles.directory} aria-label={DIRECTORY.label}>
          <div className={styles.filters}>
            <label className={styles.search}>
              <span className={ui.small}>{DIRECTORY.search}</span>
              <input className={inputClass} type="search" value={filters.q} placeholder={DIRECTORY.searchPlaceholder} onChange={(event) => set({ q: event.target.value })} />
            </label>
            <button type="button" className={`${ui.secondary} ${styles.filterToggle}`} aria-expanded={showFilters} aria-controls="filters" onClick={() => setShowFilters(!showFilters)}>
              {showFilters ? DIRECTORY.hide : on ? DIRECTORY.filtersOn(on) : DIRECTORY.filters}
            </button>
            <div id="filters" className={styles.filterList} data-open={showFilters || undefined}>
              <FilterPanel people={others} filters={filters} set={set} />
            </div>
          </div>

          <div>
            <div className={styles.listHead}>
              <p role="status">{DIRECTORY.count(shown.length, others.length)}</p>
              <Tick label={DIRECTORY.room} on={filters.room} onChange={(room) => set({ room })} />
              {KEYS.some((key) => isActive(filters, key)) && (
                <button type="button" className={styles.quiet} onClick={() => change(clearFilters(view))}>
                  {DIRECTORY.clear}
                </button>
              )}
              <div className={styles.sort}>
                <span id="sort-label" className={ui.small}>
                  {DIRECTORY.sort}
                </span>
                <Select
                  name="sort"
                  aria-labelledby="sort-label"
                  className={styles.sortSelect}
                  options={SORTS.filter((item) => item !== 'match' || entry).map((value) => ({ value, label: DIRECTORY.sorts[value] }))}
                  value={sort}
                  onChange={(value) => {
                    const next = new URLSearchParams(view)
                    next.set('sort', value)
                    change(next)
                  }}
                />
              </div>
            </div>

            {shown.length > 0 ? (
              <ul className={ui.rows} role="list">
                {shown.map((person) => (
                  <PersonRow key={person.id} person={person} href={openHref(person.id)} />
                ))}
              </ul>
            ) : (
              <div className={styles.nobody}>
                <p className={ui.name}>{DIRECTORY.noneTitle}</p>
                {drop && (
                  <>
                    <p>{DIRECTORY.dropLine(DIRECTORY.drop[drop.key], drop.count)}</p>
                    <button type="button" className={ui.secondary} onClick={() => set({ [drop.key]: NO_FILTERS[drop.key] })}>
                      {DIRECTORY.dropAction}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      <About data={data} act={act} />

      {open && <PersonDialog key={open.id} person={open} match={open.match} data={data} act={act} onClose={close} />}
    </div>
  )
}

/** A hackathon that's over, unpublished or misspelt; anything else gets the site's own error. */
export function DirectoryError() {
  const error = useRouteError()
  if (!(error instanceof ApiError && error.status === 404)) return <LoadError />
  const { title, text, back } = HACKATHON.notFound
  return (
    <div className={ui.page}>
      <PageIntro intro={{ path: '~/proto/home', title, lede: text }}>
        <Link className={ui.primary} to={HOME_PATH} data-fog-clear="box">
          {back}
        </Link>
      </PageIntro>
    </div>
  )
}
