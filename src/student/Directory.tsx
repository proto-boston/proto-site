import { useMemo, useState, type ReactNode } from 'react'
import { Link, useLoaderData, useLocation, useNavigate, useNavigationType, useParams, useRouteError, useSearchParams } from 'react-router'
import { YEARS } from '../../shared/constants'
import type { EntryInput, HackathonHomeData, PastTeammate, Person, Team } from '../../shared/home'
import { applyFilters, DOMAINS, filterToDrop, matchOf, NO_FILTERS, PACES, SORTS, sortPeople, yearName, type FilterKey, type Filters, type Match, type Pace, type Sort } from '../../shared/match'
import { CloseIcon } from '../components/icons'
import { PageIntro } from '../components/PageIntro'
import { LoadError } from '../components/RouteStates'
import { Select } from '../components/Select'
import ui from '../components/ui.module.css'
import { MODE_LABEL } from '../content/hackathons'
import { BEFORE, DASHBOARD, DIRECTORY, FACTS, HACKATHON, HOME_PATH, PACE_COPY, TEAM } from '../content/studentHome'
import { api, ApiError } from '../lib/api'
import { formatDay, formatRange } from '../lib/dates'
import { Again, OldTeam } from './Before'
import { hackathonPath, useAct, useFreshOnReturn } from './data'
import { clearFilters, readFilters, readSort, writeFilters } from './filters'
import { FilterMenu, PILLS, Ticks, type FilterChoice } from './FilterMenu'
import { SearchIcon, SparkIcon, TeamIcon } from './icons'
import { MajorFilter } from './MajorFilter'
import { Badge, Choices, Confirm, Facts, PaceChoice, PaceMark, Problem, SpotsChoice, TeamMark, Tile } from './parts'
import { PersonDialog } from './PersonDialog'
import { WhoLines } from './ProfileSheet'
import { Shell } from './Shell'
import styles from './student.module.css'

type Act = ReturnType<typeof useAct>
type ListKey = Exclude<FilterKey, 'q'>

const plain = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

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

/** Best fit is Auto-Suggest's, so it isn't one to pick here. */
const ORDERS = SORTS.filter((sort) => sort !== 'match')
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
function PersonCard({ person, href, badge = true, foot }: { person: Person; href: string; badge?: boolean; foot?: ReactNode }) {
  return (
    <li className={styles.personCard}>
      <Tile name={person.name} photo={person.photo} pace={person.pace}>
        {badge && <Badge person={person} />}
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
      {foot}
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

/** The other hackathons still to come, to look at another one's people. It says what it does; the heading says which this is. */
function Switcher({ data: { hackathon, hackathons } }: { data: HackathonHomeData }) {
  const navigate = useNavigate()
  const others = hackathons.filter(({ id }) => id !== hackathon.id)
  if (others.length === 0) return null
  return (
    <div className={styles.which}>
      <Select
        name="which"
        aria-label={DIRECTORY.switch}
        placeholder={DIRECTORY.switch}
        className={styles.box}
        listClassName={styles.menu}
        options={others.map(({ id, name }) => ({ value: String(id), label: name }))}
        value=""
        onChange={(id) => {
          const one = others.find((item) => String(item.id) === id)
          if (one) void navigate(hackathonPath(one))
        }}
      />
    </div>
  )
}

/** Which one this is, when and where, and until you're going, the way to say so. */
function Here({ data: { me, hackathon, entry } }: { data: HackathonHomeData }) {
  const act = useAct()
  const place = hackathon.mode === 'online' ? MODE_LABEL.online : hackathon.location
  return (
    <div>
      <h2>
        {hackathon.name}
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
      {!entry && (
        <button
          type="button"
          className={ui.primary}
          disabled={act.busy !== null || me.stage !== 'published'}
          onClick={() => void act.act('go', () => api(`/home/hackathons/${hackathon.id}/entry`, { method: 'PUT', body: { looking: null, visible: true } satisfies EntryInput }))}
        >
          {act.busy === 'go' ? DIRECTORY.goingSaving : DIRECTORY.going}
        </button>
      )}
      <Problem>{act.error}</Problem>
    </div>
  )
}

/** /home/directory/:name: who's going to one hackathon, and who among them fits you. Without a name, your next one's. */
export function Directory() {
  const data = useLoaderData<HackathonHomeData>()
  // Another hackathon starts over: its own search, and nothing half changed. The dropdown stays, and keeps the focus.
  return (
    <Shell me={data.me} title={DIRECTORY.title} lede={DIRECTORY.lede}>
      <header className={styles.here}>
        <Here key={data.hackathon.id} data={data} />
        <Switcher data={data} />
      </header>
      <People key={data.hackathon.id} data={data} />
    </Shell>
  )
}

function People({ data }: { data: HackathonHomeData }) {
  const { me, hackathon, entry, team, people, before } = data
  const { view, change, who, openHref, close } = useView()
  const act = useAct()
  useFreshOnReturn()

  const filters = readFilters(view)
  const sort = readSort(view, entry !== null)
  const set = (some: Partial<Filters>) => change(writeFilters(view, some))

  /** Only people you've been on a team with, whether or not they're going to this one. */
  const past = view.has('past')
  const mates = useMemo(() => before.flatMap((old) => old.people), [before])
  const pool: readonly Person[] = past ? mates : people
  const fit = <T extends Person>(person: T): T & { match: Match | null } => ({ ...person, match: entry && matchOf(me, person) })
  const shown = sortPeople(applyFilters(pool.map(fit), filters), sort)
  const drop = shown.length === 0 ? filterToDrop(pool, filters) : null
  const opened = [...people, ...mates].find((person) => String(person.id) === who)
  const open = opened && fit(opened)

  // Auto-Suggest does the choosing, so the filters are away while it's on, and opening them turns it off.
  const suggesting = sort === 'match'
  const [wanted, setWanted] = useState(() => LISTS.some((key) => filters[key].length > 0))
  const filtering = wanted && !suggesting

  const setSort = (value: Sort) => {
    const next = new URLSearchParams(view)
    next.set('sort', value)
    change(next)
  }
  const setPast = (on: boolean) => {
    const next = new URLSearchParams(view)
    if (on) next.set('past', '1')
    else next.delete('past')
    change(next)
  }
  return (
    <>
      {!open && <Problem>{act.error}</Problem>}
      {me.stage === 'published' && !entry && (
        <p className={styles.note}>
          {DIRECTORY.notGoing}
        </p>
      )}
      {team && <TeamStrip team={team} me={me.id} act={act} openHref={openHref} />}

      {people.length === 0 && mates.length === 0 ? (
        <p>{entry ? DIRECTORY.emptyMine : DIRECTORY.empty}</p>
      ) : (
        <section className={styles.directory} aria-label={DIRECTORY.label}>
          <div className={styles.tools}>
            <label className={styles.search}>
              <span className={ui.srOnly}>{DIRECTORY.search}</span>
              <SearchIcon />
              <input type="search" value={filters.q} placeholder={DIRECTORY.searchPlaceholder} onChange={(event) => set({ q: event.target.value })} />
            </label>
            {mates.length > 0 && (
              <button type="button" className={styles.tool} aria-pressed={past} onClick={() => setPast(!past)}>
                <TeamIcon /> {BEFORE.filter}
              </button>
            )}
            {entry && (
              <button type="button" className={styles.tool} data-suggest="" aria-pressed={suggesting} title={DIRECTORY.suggestHint} onClick={() => setSort(suggesting ? 'name' : 'match')}>
                <SparkIcon /> {DIRECTORY.suggest}
              </button>
            )}
            <button
              type="button"
              className={styles.tool}
              aria-expanded={filtering}
              aria-controls="filters"
              onClick={() => {
                setWanted(!filtering)
                if (suggesting) setSort('name')
              }}
            >
              {filtering ? DIRECTORY.hideFilters : DIRECTORY.showFilters}
            </button>
          </div>

          <div id="filters" className={styles.bar} hidden={!filtering}>
            <FilterRow people={pool} teamMax={hackathon.teamMax} filters={filters} set={set} />
            <div className={styles.sort}>
              <span id="sort-label">{DIRECTORY.sort}</span>
              <Select
                name="sort"
                aria-labelledby="sort-label"
                className={styles.box}
                listClassName={styles.menu}
                options={ORDERS.map((value) => ({ value, label: DIRECTORY.sorts[value] }))}
                value={suggesting ? 'name' : sort}
                onChange={setSort}
              />
            </div>
          </div>

          <div className={styles.people}>
            <div className={styles.results}>
              <p className={ui.small} role="status">
                {DIRECTORY.count(shown.length, pool.length)}
              </p>
              <Picked filters={filters} set={set} onClear={() => change(clearFilters(view))} />
            </div>
            {pool.length === 0 ? (
              <p>{entry ? DIRECTORY.emptyMine : DIRECTORY.empty}</p>
            ) : shown.length > 0 && past ? (
              before.map((old) => {
                const theirs = shown.filter((person) => old.people.some(({ id }) => id === person.id)) as (PastTeammate & { match: Match | null })[]
                return (
                  theirs.length > 0 && (
                    <OldTeam key={old.hackathon.id} team={old} data={data} act={act}>
                      <ul className={styles.grid} role="list">
                        {theirs.map((person) => (
                          <PersonCard key={person.id} person={person} href={openHref(person.id)} badge={person.going} foot={<Again person={person} data={data} act={act} />} />
                        ))}
                      </ul>
                    </OldTeam>
                  )
                )
              })
            ) : shown.length > 0 ? (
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

      {open && <PersonDialog key={open.id} person={open} match={open.match} data={data} act={act} onClose={close} />}
    </>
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
      <PageIntro intro={{ path: '~/proto/home', title, lede: slug ? text : DASHBOARD.none }}>
        <Link className={ui.primary} to={HOME_PATH}>
          {back}
        </Link>
      </PageIntro>
    </div>
  )
}
