import { useMemo, useState } from 'react'
import { Link, useLoaderData, useLocation, useNavigationType, useRouteError, useSearchParams } from 'react-router'
import { YEARS } from '../../shared/constants'
import type { HackathonHomeData, Person, Team } from '../../shared/home'
import { applyFilters, filterToDrop, GOALS, matchOf, NO_FILTERS, PARTS, SORTS, sortPeople, sponsorOf, TOPICS, yearName, type FilterKey, type Filters, type Goal, type Match, type Sort } from '../../shared/match'
import { CloseIcon } from '../components/icons'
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
import { FilterMenu, Ticks, type FilterChoice } from './FilterMenu'
import { SearchIcon, SparkIcon } from './icons'
import { Badge, Choices, Confirm, Facts, Pace, PaceChoice, Problem, TeamMark, Tile } from './parts'
import { PersonDialog } from './PersonDialog'
import { WhoLines } from './ProfileSheet'
import { Shell } from './Shell'
import styles from './student.module.css'

type Act = ReturnType<typeof useAct>
type ListKey = Exclude<FilterKey, 'q' | 'room'>
type Fitted = Person & { match: Match | null }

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

const GOAL_CHOICES = GOALS.map((value) => ({ value, label: <PaceChoice goal={value} /> }))

/**
 * The filters in a row over the people. What someone wants to build and what they bring are one
 * menu, picked from the same pills they were answered with; the rest are lists to tick.
 */
function FilterRow({ people, filters, set }: { people: readonly Person[]; filters: Filters; set: (change: Partial<Filters>) => void }) {
  // Only the years and majors someone here has: a choice that finds nobody isn't one.
  const years = YEARS.filter((year) => people.some((person) => person.year === year) || filters.year.includes(year))
  const majors = [...new Set([...people.map((person) => person.major).filter(Boolean), ...filters.major])].toSorted((a, b) => a.localeCompare(b))
  const ticks = (key: ListKey, choices: FilterChoice[]) => (
    <FilterMenu label={DIRECTORY[key]} count={filters[key].length}>
      <Ticks choices={choices} picked={filters[key]} onPick={(picked) => set({ [key]: picked })} />
    </FilterMenu>
  )
  return (
    <div className={styles.filterRow} role="group" aria-label={DIRECTORY.filters}>
      <FilterMenu label={DIRECTORY.work} count={filters.topic.length + filters.brings.length} wide>
        <Choices name="topic" legend={DIRECTORY.topic} choices={plain(TOPICS)} picked={filters.topic} onPick={(topic) => set({ topic })} />
        <Choices name="brings" legend={DIRECTORY.brings} choices={plain(PARTS)} picked={filters.brings} onPick={(brings) => set({ brings })} />
      </FilterMenu>
      {ticks('needs', plain(PARTS))}
      {ticks('goal', GOAL_CHOICES)}
      {ticks('year', years.map((value) => ({ value, label: yearName(value) })))}
      {ticks('major', plain(majors))}
      <button type="button" className={styles.tool} aria-pressed={filters.room} onClick={() => set({ room: !filters.room })}>
        {DIRECTORY.room}
      </button>
    </div>
  )
}

const LISTS: ListKey[] = ['topic', 'brings', 'needs', 'goal', 'year', 'major']
const wordFor = (key: ListKey, value: string) => (key === 'goal' ? GOAL_COPY[value as Goal].label : key === 'year' ? yearName(value) : value)

/** What's picked, each to take off by itself. The same word can be an interest and a skill, so each says which. */
function Picked({ filters, set, onClear }: { filters: Filters; set: (change: Partial<Filters>) => void; onClear: () => void }) {
  const picks = LISTS.flatMap((key) => filters[key].map((value) => ({ key, value, text: `${DIRECTORY.tag[key]}: ${wordFor(key, value)}` })))
  if (picks.length === 0 && !filters.room) return null
  return (
    <ul className={styles.picks} aria-label={DIRECTORY.picked}>
      {picks.map(({ key, value, text }) => (
        <li key={text}>
          <button type="button" className={styles.pick} aria-label={DIRECTORY.takeOff(text)} onClick={() => set({ [key]: filters[key].filter((item) => item !== value) })}>
            {text}
            <CloseIcon />
          </button>
        </li>
      ))}
      <li>
        <button type="button" className={styles.quiet} onClick={onClear}>
          {DIRECTORY.clear}
        </button>
      </li>
    </ul>
  )
}

/** One person in the grid: their picture with where they stand in its corner, then who they are. */
function PersonCard({ person, href }: { person: Person; href: string }) {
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
        <section className={styles.directory} aria-label={DIRECTORY.label}>
          <div className={styles.tools}>
            <label className={styles.search}>
              <span className={ui.srOnly}>{DIRECTORY.search}</span>
              <SearchIcon />
              <input type="search" value={filters.q} placeholder={DIRECTORY.searchPlaceholder} onChange={(event) => set({ q: event.target.value })} />
            </label>
            {entry && (
              <button type="button" className={styles.tool} data-suggest="" aria-pressed={sort === 'match'} title={DIRECTORY.suggestHint} onClick={() => setSort(sort === 'match' ? 'name' : 'match')}>
                <SparkIcon /> {DIRECTORY.suggest}
              </button>
            )}
          </div>

          <div className={styles.bar}>
            <FilterRow people={people} filters={filters} set={set} />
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
          </div>

          <div className={styles.people}>
            <div className={styles.results}>
              <p className={ui.small} role="status">
                {DIRECTORY.count(shown.length, people.length)}
              </p>
              <Picked filters={filters} set={set} onClear={() => change(clearFilters(view))} />
            </div>
            {shown.length > 0 ? (
              <ul className={styles.grid} role="list">
                {shown.map((person) => (
                  <PersonCard key={person.id} person={person} href={openHref(person.id)} />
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
