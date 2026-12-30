import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { STAGE_LABELS, STAGES, type CampusRow, type FitProfile, type PersonRow } from '../../../shared/scouting'
import ui from '../admin.module.css'
import { SearchIcon } from '../components/icons'
import { useDebounced } from '../pages/people/useApi'
import { CampusDrawer } from './CampusDrawer'
import { EngagementList } from './Engagement'
import { dayText, todayIn, useMe, useParams, useScouting } from './lib'
import { OpportunityList } from './Opportunities'
import { Avatar, FitMeter, Pick, Problem, Quiet, State, Tabs } from './parts'
import { PersonDrawer } from './PersonDrawer'
import { ScoutingPage } from './ScoutingPage'
import styles from './scouting.module.css'
import { stageTone } from './tones'

const LISTS = ['builders', 'prospects', 'campus', 'engagement', 'opportunities'] as const
type List = (typeof LISTS)[number]

export function Component() {
  return (
    <ScoutingPage needs={(me) => ['scout', 'head', 'admin'].includes(me.role ?? '') || me.checkin || me.approves.length > 0}>
      <Body />
    </ScoutingPage>
  )
}

function Body() {
  const { me } = useMe()
  const { get, set } = useParams()
  const scout = ['scout', 'head', 'admin'].includes(me.role ?? '')
  // Someone from Community, or who only reviews opportunities, lands on the one part that's theirs.
  const fallback: List = scout ? 'builders' : me.checkin ? 'engagement' : 'opportunities'
  const wanted = get('list') as List
  const list: List = LISTS.includes(wanted) && (scout || wanted === 'engagement' || wanted === 'opportunities') ? wanted : fallback
  // Whoever leads looks after everyone, so they start there. A scout starts with their own.
  const team = (get('scope') || (me.can.see_all ? 'team' : 'mine')) === 'team'
  const activity = list === 'engagement' || list === 'opportunities'
  // Filters belong to one list, so switching starts fresh.
  const go = (next: string) => set({ list: next, q: null, stage: null, source: null, evidence: null, identity: null, sort: null, profile: null, more: null, kind: null, page: null, event: null, status: null, archived: null })
  const person = Number(get('person'))
  const campus = Number(get('campus'))
  return (
    <>
      {scout && (
        <div className={styles.top}>
          <Tabs label="Directory" value={activity ? 'activity' : list} onChange={(next) => go(next === 'activity' ? 'engagement' : next)} options={[['builders', 'Builders'], ['prospects', 'Prospects'], ['campus', 'Campus & collaborations'], ['activity', 'Engagement & opportunities']]} />
          <Tabs label="Whose" value={team ? 'team' : 'mine'} onChange={(next) => set({ scope: next, page: null })} options={[['mine', 'Mine'], ['team', 'Everyone’s']]} />
        </div>
      )}
      {scout && activity && <Tabs label="Activity" value={list as 'engagement' | 'opportunities'} onChange={go} options={[['engagement', 'Attendance & engagement'], ['opportunities', 'Opportunities']]} />}
      {list === 'engagement' ? <EngagementList team={team} scout={scout} /> : list === 'opportunities' ? <OpportunityList team={team || !scout} /> : <Records key={list} list={list} team={team} />}
      {person > 0 && scout && <PersonDrawer key={person} id={person} track={list === 'prospects' ? 'prospect' : 'builder'} onClose={() => set({ person: null })} />}
      {campus > 0 && scout && <CampusDrawer key={campus} id={campus} onClose={() => set({ campus: null })} />}
    </>
  )
}

const TITLES = { builders: 'Builder outreach', prospects: 'Prospect development', campus: 'Campus relationships' }

function Records({ list, team }: { list: 'builders' | 'prospects' | 'campus'; team: boolean }) {
  const { get, set } = useParams()
  const campus = list === 'campus'
  const kind = list === 'builders' ? 'builder' : 'prospect'
  const [typed, setTyped] = useState(get('q'))
  const q = useDebounced(typed.trim())
  const more = get('more') === '1'
  const profiles = (useScouting<{ items: FitProfile[] }>(campus ? null : '/fit/profiles').data?.items ?? []).filter((profile) => profile.trackKind === 'any' || profile.trackKind === kind)
  const profile = get('profile') || (kind === 'builder' ? 'build_night' : 'founder')
  const query = new URLSearchParams({ scope: team ? 'team' : 'mine', q, ...(campus ? {} : { kind, profile }) })
  for (const name of ['stage', 'source', 'sort', 'page', 'archived', ...(campus ? [] : ['evidence', 'identity'])]) if (get(name)) query.set(name, get(name))
  if (campus && get('kind')) query.set('kind', get('kind'))
  const { data, error, loading } = useScouting<{ items: (PersonRow | CampusRow)[]; total: number; sources: string[]; nextPage: number | null }>(`/${campus ? 'campus' : 'people'}?${query}`)
  const filter = (name: string) => (value: string) => set({ [name]: value, page: null }, true)
  const filtered = ['stage', 'source', 'evidence', 'identity', 'archived', 'kind'].some((name) => get(name)) || q !== ''
  const archiveOnly = get('archived') === '1' && q === '' && !['stage', 'source', 'evidence', 'identity', 'kind'].some((name) => get(name))
  const reset = () => { setTyped(''); set({ q: null, stage: null, source: null, evidence: null, identity: null, sort: null, archived: null, kind: null, page: null }) }
  const page = Number(get('page')) || 0

  return (
    <section aria-label={TITLES[list]}>
      <div className={styles.head}><h2>{TITLES[list]}</h2><span className={ui.dim}>{data ? `${data.total} ${data.total === 1 ? 'record' : 'records'}` : ''}</span></div>
      <div className={styles.filters}>
        <label className={ui.search}><span className={ui.srOnly}>Search</span><SearchIcon /><input type="search" className={ui.input} value={typed} onChange={(event) => { setTyped(event.target.value); if (page) set({ page: null }, true) }} placeholder="Search names, projects" autoComplete="off" /></label>
        <Pick label="Stage" value={get('stage')} onChange={filter('stage')} options={[['', 'All stages'], ...STAGES[campus ? 'campus' : kind].map((stage) => [stage, STAGE_LABELS[stage]] as const), ...(get('archived') ? [['closed', 'Closed'] as const] : [])]} />
        {campus ? <Pick label="Type" value={get('kind')} onChange={filter('kind')} options={[['', 'All types'], ['organization', 'Organizations'], ['collaboration', 'Collaborations']]} /> : <Pick label="Fit profile" value={profile} onChange={filter('profile')} options={profiles.map((entry) => [entry.key, entry.official ? entry.name : `${entry.name} (yours)`])} />}
        <Pick label="Archive" value={get('archived')} onChange={(value) => set({ archived: value, stage: null, page: null }, true)} options={[['', 'Active'], ['1', 'Archive']]} />
        <button type="button" className={ui.button} aria-expanded={more} onClick={() => set({ more: more ? null : '1' }, true)}>{more ? 'Hide filters' : 'More filters'}</button>
      </div>
      {more && (
        <div className={styles.filters} style={{ marginTop: 8 }}>
          <Pick label="Sort" value={get('sort') || 'name'} onChange={filter('sort')} options={[['name', 'By name'], ['owner', 'By scout'], ['due', 'By due date'], ...(campus ? [] : [['fit', 'By fit'] as const])]} />
          <Pick label="Source" value={get('source')} onChange={filter('source')} options={[['', 'All sources'], ...(data?.sources ?? []).map((source) => [source, source] as const)]} />
          {!campus && <Pick label="Evidence" value={get('evidence')} onChange={filter('evidence')} options={[['', 'All evidence'], ['scored', 'Scored'], ['unassessed', 'Not scored']]} />}
          {!campus && <Pick label="Identity" value={get('identity')} onChange={filter('identity')} options={[['', 'All identities'], ['missing_contact', 'Missing contact info'], ['no_member', 'No linked member'], ['member', 'Linked member']]} />}
          <button type="button" className={ui.ghost} onClick={reset}>Reset filters</button>
        </div>
      )}
      <Problem>{error?.message}</Problem>
      <div className={ui.panelFlush} style={{ marginTop: 12 }} aria-busy={loading || undefined}>
        {data?.items.length === 0 ? (
          <div className={ui.empty}><h2>{archiveOnly ? 'Nothing in the archive' : filtered ? 'No matching records' : team ? 'Nothing here yet' : 'Nothing of yours yet'}</h2>{archiveOnly ? <p>A record goes here when it’s closed or archived.</p> : filtered ? <button type="button" className={`${ui.button} ${styles.centered}`} onClick={reset}>Reset filters</button> : <p>{team ? 'Use Add record to start.' : 'Use Add record, or claim someone from Everyone’s.'}</p>}</div>
        ) : (
          <table className={`${ui.table} ${styles.tight} ${styles.cards}`}>
            <thead><tr>{(campus ? ['Organization or collaboration', 'Stage', 'Linked', 'Next step', 'Scout'] : ['Name', 'Stage', 'Fit', kind === 'builder' ? 'Attended' : 'Opportunities', 'Next step', 'Scout']).map((title) => <th key={title} scope="col">{title}</th>)}</tr></thead>
            <tbody>{data?.items.map((row) => ('personId' in row ? <Person key={row.trackId} row={row} /> : <Campus key={row.id} row={row} />))}</tbody>
          </table>
        )}
      </div>
      {(page > 0 || data?.nextPage) && <div className={styles.actions} style={{ marginTop: 12 }}><button type="button" className={ui.button} disabled={page === 0} onClick={() => set({ page: page - 1 || null })}>Previous</button><button type="button" className={ui.button} disabled={!data?.nextPage} onClick={() => set({ page: page + 1 })}>Next</button></div>}
      <Quiet after>{get('archived') ? 'Closed and archived records, kept as they were. Reopen one to bring it back. ' : ''}{campus ? 'Organizations come from Orgs. Connecting with one here isn’t a formal partnership.' : 'Someone can be both a builder and a prospect. Each track has its own stage, scout and fit.'}</Quiet>
    </section>
  )
}

/** The address that opens a record over the list, keeping the filters. */
function useOpen() {
  const { search } = useLocation()
  return (changes: Record<string, string>) => {
    const next = new URLSearchParams(search)
    for (const [name, value] of Object.entries(changes)) next.set(name, value)
    return `?${next}`
  }
}
const stageOf = (row: { stage: string; state: string }) => (row.state === 'closed' ? 'Closed' : `${STAGE_LABELS[row.stage]}${row.state === 'paused' ? ', paused' : ''}`)
const Locked = () => <span className={ui.dim}>Private</span>
/** One line, cut short. The whole of it is on the record, and in the tooltip. */
const Line = ({ children, soft }: { children: string; soft?: boolean }) => <span className={`${styles.line} ${soft ? styles.sub : ''}`} title={children}>{children}</span>
const Next = ({ next }: { next: { title: string; dueOn: string | null } | null }) => (next ? <><Line>{next.title}</Line>{next.dueOn && <span className={next.dueOn < todayIn() ? `${styles.sub} ${styles.late}` : styles.sub}>{dayText(next.dueOn)}</span>}</> : <span className={ui.dim}>Not set</span>)

function Person({ row }: { row: PersonRow }) {
  const open = useOpen()
  const id = String(row.personId)
  return (
    <tr>
      <td><span className={styles.who}><Avatar name={row.name} /><span><Link className={ui.rowTitle} to={open({ person: id })}>{row.name}</Link><Line soft>{row.headline}</Line></span></span></td>
      <td data-label="Stage"><State tone={stageTone(row)}>{stageOf(row)}</State>{(row.other || row.restricted) && <span className={styles.sub}>{[row.other && `Also a ${row.other.kind}`, row.restricted && 'Restricted'].filter(Boolean).join(' · ')}</span>}</td>
      <td data-label="Fit">{row.details ? <FitMeter small meter={row.details.fit} /> : <Locked />}</td>
      <td data-label={row.kind === 'builder' ? 'Attended' : 'Opportunities'}>
        {row.kind === 'builder' ? row.attended ? <span className={styles.came}>{row.attended} {row.attended === 1 ? 'event' : 'events'}</span> : <span className={ui.dim}>None</span> : !row.details ? <Locked /> : row.details.openOpportunities + row.details.connected === 0 ? <span className={ui.dim}>None</span> : <>{row.details.openOpportunities} open{row.details.connected > 0 && <span className={`${styles.sub} ${styles.came}`}>{row.details.connected} connected</span>}</>}
      </td>
      <td data-label="Next step">{row.details ? <Next next={row.details.next} /> : <Locked />}</td>
      <td data-label="Scout"><span className={styles.once}>{row.owner?.name ?? 'Unassigned'}</span></td>
    </tr>
  )
}
function Campus({ row }: { row: CampusRow }) {
  const open = useOpen()
  return (
    <tr>
      <td><Link className={ui.rowTitle} to={open({ campus: String(row.id) })}>{row.title}</Link><Line soft>{`${row.kind === 'organization' ? 'Organization' : 'Collaboration'}${row.project && ` · ${row.project}`}`}</Line></td>
      <td data-label="Stage"><State tone={stageTone(row)}>{stageOf(row)}</State></td>
      <td data-label="Linked">{row.people} {row.people === 1 ? 'person' : 'people'}{row.kind === 'collaboration' && <span className={styles.sub}>{row.orgs} {row.orgs === 1 ? 'organization' : 'organizations'}</span>}</td>
      <td data-label="Next step">{row.canEdit ? <Next next={row.next} /> : <Locked />}</td>
      <td data-label="Scout"><span className={styles.once}>{row.owner?.name ?? 'Unassigned'}</span></td>
    </tr>
  )
}
