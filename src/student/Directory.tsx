import { useMemo, useState } from 'react'
import { Link, useLoaderData, useLocation, useNavigationType, useRouteError, useSearchParams } from 'react-router'
import { YEARS } from '../../shared/constants'
import type { HackathonHomeData, Person, Team } from '../../shared/home'
import { applyFilters, filterToDrop, GOALS, isActive, matchOf, NO_FILTERS, PARTS, SORTS, sortPeople, sponsorOf, TOPICS, yearName, type FilterKey, type Filters, type Match, type Sort } from '../../shared/match'
import { PageIntro } from '../components/PageIntro'
import { LoadError } from '../components/RouteStates'
import { SampleTag } from '../components/SampleTag'
import { Select } from '../components/Select'
import ui from '../components/ui.module.css'
import { MODE_LABEL } from '../content/hackathons'
import { DIRECTORY, FACTS, GOAL_COPY, HACKATHON, HOME_PATH, TEAM } from '../content/studentHome'
import { api, ApiError } from '../lib/api'
import { dateParts, formatDay, formatRange } from '../lib/dates'
import { GoButton } from './Dashboard'
import { hackathonPath, useAct, useFreshOnReturn } from './data'
import { clearFilters, readFilters, readSort, writeFilters } from './filters'
import { reasonsFor } from './fit'
import { FilterIcon, SearchIcon, SparkIcon } from './icons'
import { Badge, Confirm, Facts, Pace, Problem, TeamMark, Tick, Tile } from './parts'
import { PersonDialog } from './PersonDialog'
import { WhoLines } from './ProfileSheet'
import { Shell } from './Shell'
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

/** Your team, once someone has said yes. Each name opens their profile, with how to reach them. */
function TeamStrip({ team, me, act, openHref }: { team: Team; me: number; act: Act; openHref: (id: number) => string }) {
  return (
    <section className={styles.team} aria-label={TEAM.title}>
      <TeamMark size={team.members.length} goal={team.sizeGoal} />
      <ul className={styles.tags}>
        {team.members.map((member) => (
          <li key={member.id}>
            {member.id === me ? (
              member.name
            ) : (
              <Link to={openHref(member.id)} preventScrollReset>
                {member.name}
              </Link>
            )}
          </li>
        ))}
      </ul>
      <Confirm
        label={TEAM.leave}
        text={team.members.length === 2 ? `${TEAM.leaveLast} ${TEAM.leaveText}` : TEAM.leaveText}
        yes={TEAM.leaveYes}
        no={TEAM.leaveNo}
        busy={act.busy !== null}
        onYes={() => act.act('leave', () => api(`/home/teams/${team.id}/leave`, { method: 'POST' }))}
      />
    </section>
  )
}

/** One group of filters, folded or open, with how many of it are on. */
function Group({ label, choices, picked, onPick, open }: { label: string; choices: readonly { value: string; label: string }[]; picked: string[]; onPick: (picked: string[]) => void; open?: boolean }) {
  // Open from the start if something's picked; after that only a press on its name opens or shuts it.
  const [shown, setShown] = useState(open || picked.length > 0)
  return (
    <details className={styles.group} open={shown} onToggle={(event) => setShown(event.currentTarget.open)}>
      <summary>
        {label}
        {picked.length > 0 && <span className={styles.yours}>{picked.length}</span>}
      </summary>
      {choices.map(({ value, label: name }) => (
        <Tick key={value} label={name} on={picked.includes(value)} onChange={(on) => onPick(on ? [...picked, value] : picked.filter((item) => item !== value))} />
      ))}
    </details>
  )
}

function FilterPanel({ people, filters, set }: { people: readonly Person[]; filters: Filters; set: (change: Partial<Filters>) => void }) {
  // Only the years and majors someone here has: a choice that finds nobody isn't one.
  const years = YEARS.filter((year) => people.some((person) => person.year === year) || filters.year.includes(year))
  const majors = [...new Set([...people.map((person) => person.major).filter(Boolean), ...filters.major])].toSorted((a, b) => a.localeCompare(b))
  return (
    <>
      <Group label={DIRECTORY.goal} open choices={GOALS.map((value) => ({ value, label: GOAL_COPY[value].label }))} picked={filters.goal} onPick={(goal) => set({ goal })} />
      <Group label={DIRECTORY.topic} open choices={plain(TOPICS)} picked={filters.topic} onPick={(topic) => set({ topic })} />
      <Group label={DIRECTORY.brings} choices={plain(PARTS)} picked={filters.brings} onPick={(brings) => set({ brings })} />
      <Group label={DIRECTORY.year} choices={years.map((value) => ({ value, label: yearName(value) }))} picked={filters.year} onPick={(year) => set({ year })} />
      <Group label={DIRECTORY.major} choices={plain(majors)} picked={filters.major} onPick={(major) => set({ major })} />
    </>
  )
}

/** One person in the grid: their picture with where they stand in its corner, then who they are. */
function PersonCard({ person, href, suggesting }: { person: Fitted; href: string; suggesting: boolean }) {
  // The flames say the goal already, so the line says something else if there is something else.
  const reasons = reasonsFor(person, person.match)
  const reason = reasons[person.match?.sameGoal && reasons.length > 1 ? 1 : 0]
  return (
    <li className={styles.personCard}>
      <Tile name={person.name} photo={person.photo} goal={person.goal}>
        <Badge person={person} />
      </Tile>
      <div className={styles.cardName}>
        <h2>
          <Link className={styles.rowLink} to={href} preventScrollReset>
            {person.name}
          </Link>
        </h2>
        <Pace goal={person.goal} />
      </div>
      <WhoLines year={person.year} major={person.major} />
      <p>
        <Facts items={person.topics} />
      </p>
      {suggesting && reason && person.standing.state === 'none' && <p className={styles.reason}>{reason}</p>}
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
  const { me, hackathon, entry, team, people } = data
  const { view, change, who, openHref, close } = useView()
  const [showFilters, setShowFilters] = useState(() => window.matchMedia('(min-width: 1100px)').matches)
  const act = useAct()
  useFreshOnReturn()

  const filters = readFilters(view)
  const sort = readSort(view, entry !== null)
  const set = (some: Partial<Filters>) => change(writeFilters(view, some))

  const fitted = useMemo<Fitted[]>(
    () => people.map((person) => ({ ...person, match: entry && matchOf({ ...entry, brings: me.brings }, person) })),
    [people, entry, me.brings],
  )
  const shown = sortPeople(applyFilters(fitted, filters), sort)
  const on = KEYS.filter((key) => key !== 'q' && isActive(filters, key)).length
  const drop = shown.length === 0 ? filterToDrop(people, filters) : null
  const open = fitted.find((person) => String(person.id) === who)

  const setSort = (value: Sort) => {
    const next = new URLSearchParams(view)
    next.set('sort', value)
    change(next)
  }
  const place = hackathon.mode === 'online' ? MODE_LABEL.online : hackathon.location
  const apply = hackathon.applyBy < hackathon.starts ? ` ${FACTS.apply} ${formatDay(hackathon.applyBy)}.` : ''

  return (
    <Shell
      title={hackathon.name}
      lede={`${formatRange(hackathon.starts, hackathon.ends)}, ${place}.${apply}`}
      hackathon={hackathon}
      actions={
        <>
          {!entry && (
            <Link className={ui.primary} to={hackathonPath(hackathon, '/card')}>
              {DIRECTORY.makeCard}
            </Link>
          )}
          {hackathon.href && (
            <a className={ui.textLink} href={hackathon.href} target="_blank" rel="noopener noreferrer">
              {HACKATHON.site} <span aria-hidden="true">↗</span>
              <span className={ui.srOnly}> (opens in a new tab)</span>
            </a>
          )}
        </>
      }
    >
      {!open && <Problem>{act.error}</Problem>}
      {(!entry || !entry.visible) && (
        <p className={styles.note}>
          {entry ? DIRECTORY.hidden : DIRECTORY.noCard}
        </p>
      )}
      {team && <TeamStrip team={team} me={me.id} act={act} openHref={openHref} />}

      {people.length === 0 ? (
        <p>{entry ? DIRECTORY.emptyMine : DIRECTORY.empty}</p>
      ) : (
        <section className={styles.directory} data-filters={showFilters || undefined} aria-label={DIRECTORY.label}>
          <div className={styles.tools}>
            <label className={styles.search}>
              <span className={ui.srOnly}>{DIRECTORY.search}</span>
              <SearchIcon />
              <input type="search" value={filters.q} placeholder={DIRECTORY.searchPlaceholder} onChange={(event) => set({ q: event.target.value })} />
            </label>
            <button type="button" className={styles.tool} aria-expanded={showFilters} aria-controls="filters" onClick={() => setShowFilters(!showFilters)}>
              {on ? DIRECTORY.filtersOn(on) : DIRECTORY.filters} <FilterIcon />
            </button>
            {entry && (
              <button type="button" className={styles.tool} data-suggest="" aria-pressed={sort === 'match'} title={DIRECTORY.suggestHint} onClick={() => setSort(sort === 'match' ? 'name' : 'match')}>
                <SparkIcon /> {DIRECTORY.suggest}
              </button>
            )}
          </div>

          <div className={styles.people}>
            <p className={ui.small} role="status">
              {DIRECTORY.count(shown.length, people.length)}
            </p>
            {shown.length > 0 ? (
              <ul className={styles.grid} role="list">
                {shown.map((person) => (
                  <PersonCard key={person.id} person={person} href={openHref(person.id)} suggesting={sort === 'match'} />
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

          <div id="filters" className={styles.filters} hidden={!showFilters}>
            <div className={styles.sort}>
              <span id="sort-label">{DIRECTORY.sort}</span>
              <Select
                name="sort"
                aria-labelledby="sort-label"
                className={styles.box}
                listClassName={styles.menu}
                options={SORTS.filter((item) => item !== 'match' || entry).map((value) => ({ value, label: DIRECTORY.sorts[value] }))}
                value={sort}
                onChange={setSort}
              />
            </div>
            <Tick label={DIRECTORY.room} on={filters.room} onChange={(room) => set({ room })} />
            <FilterPanel people={people} filters={filters} set={set} />
            <button type="button" className={ui.secondary} disabled={on === 0 && !filters.q} onClick={() => change(clearFilters(view))}>
              {DIRECTORY.clear}
            </button>
          </div>
        </section>
      )}

      <About data={data} act={act} />

      {open && <PersonDialog key={open.id} person={open} match={open.match} data={data} act={act} onClose={close} />}
    </Shell>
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
        <Link className={ui.primary} to={HOME_PATH}>
          {back}
        </Link>
      </PageIntro>
    </div>
  )
}
