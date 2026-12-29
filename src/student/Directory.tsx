import { useMemo, useState } from 'react'
import { Link, useLoaderData, useLocation, useNavigationType, useParams, useRouteError, useSearchParams } from 'react-router'
import { YEARS } from '../../shared/constants'
import type { HackathonHomeData, Person, Team } from '../../shared/home'
import { applyFilters, DOMAINS, filterToDrop, matchOf, NO_FILTERS, PACES, SORTS, sortPeople, sponsorOf, yearName, type FilterKey, type Filters, type Match, type Pace, type Sort } from '../../shared/match'
import { CloseIcon } from '../components/icons'
import { PageIntro } from '../components/PageIntro'
import { LoadError } from '../components/RouteStates'
import { SampleTag } from '../components/SampleTag'
import { Select } from '../components/Select'
import ui from '../components/ui.module.css'
import { MODE_LABEL } from '../content/hackathons'
import { DIRECTORY, FACTS, HACKATHON, HOME_PATH, PACE_COPY, PLANS, TEAM } from '../content/studentHome'
import { api, ApiError } from '../lib/api'
import { eventPath } from '../lib/paths'
import { dateParts, formatDay, formatRange } from '../lib/dates'
import { hackathonPath, useAct, useFreshOnReturn } from './data'
import { clearFilters, readFilters, readSort, writeFilters } from './filters'
import { FilterMenu, PILLS, Ticks, type FilterChoice } from './FilterMenu'
import { GoButton } from './GoButton'
import { Going } from './Going'
import { CheckIcon, SearchIcon, SparkIcon } from './icons'
import { MajorFilter } from './MajorFilter'
import { Badge, Choices, Confirm, Facts, PaceChoice, PaceMark, Problem, SpotsChoice, TeamMark, Tile } from './parts'
import { PersonDialog } from './PersonDialog'
import { WhoLines } from './ProfileSheet'
import { Shell } from './Shell'
import styles from './student.module.css'

type Act = ReturnType<typeof useAct>
type ListKey = Exclude<FilterKey, 'q'>
type Fitted = Person & { match: Match | null }

const plain = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

/** The night to plan it at and who's sponsoring. Linked from the top, since the people come first. */
function About({ data }: { data: HackathonHomeData }) {
  const { hackathon, prep } = data
  const day = prep && dateParts(prep.date)
  return (
    <div id="plan" className={styles.about}>
      <section>
        <h2 className={ui.name}>{FACTS.prep}</h2>
        {prep && day ? (
          <>
            <p>
              <Link className={ui.textLink} to={eventPath(prep)}>
                {day.weekdayLong}, {day.monthLong} {day.day}
              </Link>
              {prep.placeholder && <SampleTag />}
            </p>
            <p className={ui.small}>
              <Facts items={[prep.time, prep.place]} />
            </p>
            {prep.text && <p className={ui.small}>{prep.text}</p>}
            <GoButton event={prep} />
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

const PACE_CHOICES = PACES.map((value) => ({ value, label: <PaceChoice pace={value} /> }))

/**
 * The filters in a row over the people: whether there's a place for you, how they mean to spend the
 * weekend, what they know, then who they are. Experience is the pills it's picked from on a profile; the
 * rest are lists to tick.
 */
function FilterRow({ people, teamMax, filters, set }: { people: readonly Person[]; teamMax: number; filters: Filters; set: (change: Partial<Filters>) => void }) {
  const spots = Array.from({ length: teamMax - 1 }, (_, index) => index + 1)
  // Only the years someone here has: a choice that finds nobody isn't one.
  const years = YEARS.filter((year) => people.some((person) => person.year === year) || filters.year.includes(year))
  const majors = useMemo(() => people.map((person) => person.major), [people])
  const ticks = (key: ListKey, choices: FilterChoice[]) => (
    <FilterMenu label={DIRECTORY[key]} count={filters[key].length}>
      <Ticks choices={choices} picked={filters[key]} onPick={(picked) => set({ [key]: picked })} />
    </FilterMenu>
  )
  return (
    <div className={styles.filterRow} role="group" aria-label={DIRECTORY.filters}>
      {ticks('room', spots.map((count) => ({ value: String(count), label: <SpotsChoice count={count} /> })))}
      {ticks('pace', PACE_CHOICES)}
      <FilterMenu label={DIRECTORY.brings} count={filters.brings.length} width={PILLS}>
        <Choices name="brings" legend={DIRECTORY.brings} choices={plain(DOMAINS)} picked={filters.brings} onPick={(brings) => set({ brings })} />
      </FilterMenu>
      {ticks('year', years.map((value) => ({ value, label: yearName(value) })))}
      <MajorFilter majors={majors} picked={filters.major} onPick={(major) => set({ major })} />
    </div>
  )
}

const LISTS: ListKey[] = ['room', 'pace', 'brings', 'year', 'major']
const wordFor = (key: ListKey, value: string) => (key === 'pace' ? PACE_COPY[value as Pace].label : key === 'year' ? yearName(value) : value)

/** What's picked, each to take off by itself. The same words can be a major and experience, so each says which. */
function Picked({ filters, set, onClear }: { filters: Filters; set: (change: Partial<Filters>) => void; onClear: () => void }) {
  const picks = LISTS.flatMap((key) => filters[key].map((value) => ({ key, value, text: `${DIRECTORY.tag[key]}: ${wordFor(key, value)}` })))
  if (picks.length === 0) return null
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
      <Tile name={person.name} photo={person.photo} pace={person.pace}>
        <Badge person={person} />
      </Tile>
      <div className={styles.cardName}>
        <h2>
          <Link className={styles.rowLink} to={href} preventScrollReset>
            {person.name}
          </Link>
        </h2>
        <PaceMark pace={person.pace} />
      </div>
      <WhoLines year={person.year} major={person.major} />
      <p>
        <Facts items={person.brings} />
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

/** Every hackathon still to come, to look at another one's people. Yours have a tick. */
function Switcher({ data: { hackathon, hackathons } }: { data: HackathonHomeData }) {
  return (
    <nav className={styles.which} aria-label={DIRECTORY.switch}>
      {hackathons.map((one) => (
        <Link key={one.id} to={hackathonPath(one)} aria-current={one.id === hackathon.id ? 'page' : undefined}>
          {one.name}
          {one.going && (
            <>
              <CheckIcon />
              <span className={ui.srOnly}> ({DIRECTORY.goingTag})</span>
            </>
          )}
        </Link>
      ))}
    </nav>
  )
}

/** Which one this is, when and where, and whether you'll be there. */
function Here({ data, act }: { data: HackathonHomeData; act: Act }) {
  const { hackathon } = data
  const place = hackathon.mode === 'online' ? MODE_LABEL.online : hackathon.location
  return (
    <header className={styles.here}>
      <div>
        <h2>
          {hackathon.name}
          {hackathon.placeholder && <SampleTag />}
        </h2>
        <p className={ui.small}>
          <Facts items={[formatRange(hackathon.starts, hackathon.ends), place, hackathon.applyBy < hackathon.starts && `${FACTS.apply} ${formatDay(hackathon.applyBy)}`]} />
          {hackathon.href && (
            <a className={ui.textLink} href={hackathon.href} target="_blank" rel="noopener noreferrer">
              {HACKATHON.site} <span aria-hidden="true">↗</span>
              <span className={ui.srOnly}> (opens in a new tab)</span>
            </a>
          )}
        </p>
      </div>
      <Going data={data} act={act} />
    </header>
  )
}

/** /home/directory/:name: who's going to one hackathon, and who among them fits you. Without a name, your next one's. */
export function Directory() {
  const data = useLoaderData<HackathonHomeData>()
  // Another hackathon starts over: its own search, and nothing half changed.
  return <People key={data.hackathon.id} data={data} />
}

function People({ data }: { data: HackathonHomeData }) {
  const { me, hackathon, entry, team, people } = data
  const { view, change, who, openHref, close } = useView()
  const act = useAct()
  useFreshOnReturn()

  const filters = readFilters(view)
  const sort = readSort(view, entry !== null)
  const set = (some: Partial<Filters>) => change(writeFilters(view, some))

  const fitted = useMemo<Fitted[]>(
    () => people.map((person) => ({ ...person, match: entry && matchOf(me, person) })),
    [people, entry, me],
  )
  const shown = sortPeople(applyFilters(fitted, filters), sort)
  const drop = shown.length === 0 ? filterToDrop(people, filters) : null
  const open = fitted.find((person) => String(person.id) === who)

  const setSort = (value: Sort) => {
    const next = new URLSearchParams(view)
    next.set('sort', value)
    change(next)
  }
  return (
    <Shell me={me} title={DIRECTORY.title} lede={DIRECTORY.lede}>
      <Switcher data={data} />
      <Here data={data} act={act} />
      {!open && <Problem>{act.error}</Problem>}
      {me.stage === 'published' && !entry?.visible && (
        <p className={styles.note}>
          {entry ? DIRECTORY.hidden : DIRECTORY.notGoing}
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
            <FilterRow people={people} teamMax={hackathon.teamMax} filters={filters} set={set} />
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

      <About data={data} />

      {open && <PersonDialog key={open.id} person={open} match={open.match} data={data} act={act} onClose={close} />}
    </Shell>
  )
}

/** A hackathon that's over, unpublished or misspelt; anything else gets the site's own error. */
export function DirectoryError() {
  const error = useRouteError()
  const { slug } = useParams()
  if (!(error instanceof ApiError && error.status === 404)) return <LoadError />
  const { title, text, back } = HACKATHON.notFound
  return (
    <div className={ui.page}>
      <PageIntro intro={{ path: '~/proto/home', title, lede: slug ? text : PLANS.none }}>
        <Link className={ui.primary} to={HOME_PATH}>
          {back}
        </Link>
      </PageIntro>
    </div>
  )
}
