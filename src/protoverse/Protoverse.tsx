import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLoaderData, useSearchParams } from 'react-router'
import type { Verse } from '../../shared/protoverse'
import { CloseIcon } from '../components/icons'
import ui from '../components/ui.module.css'
import { BILLBOARD, FORUM, PROTOVERSE, PROTOVERSE_PATH, TOGETHER } from '../content/protoverse'
import { BRAND } from '../content/site'
import { HOME_PATH } from '../content/studentHome'
import { signInHref, useAct } from '../student/data'
import { Board } from './Board'
import { Billboard, NEWEST } from './Billboard'
import { type By, castOf, forYou, groupsBy, matches, newest, type Place, type RoomGroup, roomOf } from './cast'
import { VerseContext, type VerseApp } from './context'
import type { Doing } from './crowd'
import { Engine } from './engine'
import styles from './protoverse.module.css'
import { Boarding, Departures } from './Departures'
import { ProjectCard } from './ProjectCard'
import { Reactions } from './Reactions'
import { type Heard, Together } from './Together'
import { paramsFor, type View, viewFrom } from './view'
import { WorldBubble } from './WorldBubble'

const BYS = Object.keys(PROTOVERSE.groups) as By[]
/** How much of the page the board takes, so the world centres what's left. */
const BOARD = 440
/** How long what someone says stays over their head, in milliseconds, how long it can still be read back, and how many lines of it. */
const SPOKEN = 6000
const HEARD = 60_000
const LINES = 4

const Key = ({ children }: { children: ReactNode }) => <kbd>{children}</kbd>

/** /protoverse: everyone at Proto as a crowd of small people, standing with what they're building, and the forum that goes with it. */
export function Protoverse() {
  const verse = useLoaderData<Verse>()
  // The crowd keeps the people it began with, in their order; only what they've said and liked changes under it.
  const [order, setOrder] = useState(() => verse.people.map(({ id }) => id))
  const cast = useMemo(() => castOf(verse, order), [verse, order])
  const [params, setParams] = useSearchParams()
  const view = useMemo(() => viewFrom(params), [params])
  const asked = params.get('by')
  const by = BYS.find((way) => way === asked) ?? 'projects'
  const words = params.get('q')?.trim().slice(0, 40) ?? ''
  const { act, busy, error } = useAct()

  const frame = useRef<HTMLDivElement>(null)
  const engine = useRef<Engine | null>(null)
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const [groups, setGroups] = useState<RoomGroup[]>([])
  const [look, setLook] = useState(-1)
  /** The gathering under the pointer, or the one you're standing at. */
  const [pointed, setPointed] = useState(-1)
  const [chatter, setChatter] = useState<number[]>([])
  const [near, setNear] = useState<number[]>([])
  const [here, setHere] = useState<number[]>([])
  const [joined, setJoined] = useState(false)
  const [heard, setHeard] = useState<(Heard & { person: number; until: number })[]>([])
  const [spoken, setSpoken] = useState<ReadonlyMap<number, { id: number; text: string }>>(new Map())
  const [problem, setProblem] = useState<string | null>(null)
  const [together, setTogether] = useState<readonly number[]>([])
  const [zoom, setZoom] = useState({ step: 1, steps: 6 })
  // Someone who was in it has gone (they left, or the board took them down). Everything here counts people by their place in the crowd, so it's made again.
  const left = useMemo(() => {
    const now = new Set(verse.people.map(({ id }) => id))
    return order.some((id) => !now.has(id))
  }, [verse, order])
  if (left) {
    setOrder(verse.people.map(({ id }) => id))
    setLook(-1)
    setPointed(-1)
    for (const clear of [setChatter, setNear, setHere, setGroups, setHeard, setTogether]) clear([])
    setSpoken(new Map())
  }
  const found = useMemo(() => (words ? cast.people.filter((_, at) => at !== cast.mine && matches(cast, at, words)).length : 0), [words, cast])

  const go = useCallback((next: View) => setParams((params) => paramsFor(next, params)), [setParams])
  const href = useCallback((next: View) => `${PROTOVERSE_PATH}?${paramsFor(next, params)}`, [params])

  // Which place they're on, if any: the crowd sorts itself for it, and goes back when it's left.
  const place = useMemo((): Place | null => (view.on === 'place' ? { by: view.by, key: view.key } : words ? { by: 'search', key: words } : null), [view, words])
  const placed = place && `${place.by}:${place.key}`
  // A board opened from a place (a question, a person) leaves the crowd as it was.
  const [stood, setStood] = useState<string | null>(placed)
  if (placed !== stood && (placed || view.on === 'world' || view.on === 'forum')) setStood(placed)

  const regroup = useEffectEvent(() => {
    const world = engine.current!
    const cut = stood?.indexOf(':') ?? -1
    const at = stood ? ({ by: stood.slice(0, cut), key: stood.slice(cut + 1) } as Place) : null
    const rooms = at ? roomOf(cast, at, PROTOVERSE.rooms) : groupsBy(cast, by)
    // A project is itself wherever it stands; any other group only means something among the ones it's sorted with.
    const nameOf = (group: RoomGroup) => (group.role === 'project' ? `project|${group.key}` : `${stood ?? by}|${group.key}`)
    world.gather(rooms, nameOf, !at)
  })
  useEffect(() => {
    if (ready) regroup()
  }, [ready, stood, by])

  const chosen = useEffectEvent((at: number, spot: boolean) => {
    const group = groups[at]
    if (!group) return
    if (group.role === 'question') go({ on: 'post', id: group.about! })
    else if (group.role === 'team') go({ on: 'person', id: cast.people[group.people.find((person) => person !== cast.mine) ?? group.people[0]].id })
    else if (group.role === 'project') go({ on: 'project', key: group.key })
    else if (!stood && !spot) go({ on: 'place', by, key: group.key })
    else engine.current?.visit(at)
  })
  const open = (person: number) => go({ on: 'person', id: cast.people[person].id })
  const opened = useEffectEvent(open)
  const project = useEffectEvent((key: string) => go({ on: 'project', key }))

  /** The opening is only for the first time. */
  const begun = useRef(false)
  const start = useEffectEvent((canvas: HTMLCanvasElement) => {
    const deep = window.location.search.includes('at=') || window.location.search.includes('q=')
    const world = new Engine(frame.current!, canvas, cast, {
      onLook: setLook, onChatter: setChatter, onNear: setNear,
      onOpen: (person) => opened(person),
      onPatch: (group, spot) => chosen(group, spot),
      onPoint: setPointed,
      onProject: (key) => project(key),
      onZoom: (step, steps) => setZoom({ step, steps }),
      onPlan: (groups) => setGroups(groups as RoomGroup[]),
      onLost: () => {
        engine.current?.close()
        engine.current = null
        // Without its graphics a canvas is a white sheet over the page.
        canvas.remove()
        setReady(false)
        setJoined(false)
        setFailed(true)
      },
    })
    // Someone who followed a link to one thing goes straight to it.
    const go = () => {
      begun.current = true
      setReady(true)
    }
    if (deep || begun.current || cast.people.length < 90) queueMicrotask(go)
    else world.open('PROTO', go)
    return world
  })
  useEffect(() => {
    const canvas = document.createElement('canvas')
    canvas.className = styles.canvas
    canvas.setAttribute('aria-hidden', 'true')
    // Over what's on the billboard and under everything written over the world.
    frame.current!.firstElementChild!.after(canvas)
    try {
      engine.current = start(canvas)
    } catch (error) {
      console.error(error)
      queueMicrotask(() => setFailed(true))
    }
    if (import.meta.env.DEV) Object.assign(window, { protoverse: engine.current })
    return () => {
      engine.current?.close()
      engine.current = null
      canvas.remove()
      setReady(false)
    }
  }, [order])

  useEffect(() => engine.current?.update(cast), [cast])
  // What's open is what's looked at.
  const about = view.on === 'person' ? view.id : view.on === 'post' ? cast.posts.find(({ id }) => id === view.id)?.person : undefined
  const lookAt = useEffectEvent(() => {
    const world = engine.current!
    world.beside(view.on === 'world' ? 0 : BOARD)
    if (about !== undefined) world.hold(cast.at.get(about) ?? -1)
    else if (view.on === 'project') world.hold(cast.made.find(({ key }) => key === view.key)?.people[0] ?? -1)
    else world.hold(-1)
  })
  useEffect(() => {
    if (ready) lookAt()
  }, [ready, view, about])

  // The people who are here themselves, once the crowd has let go of its cards.
  const openIds = view.on === 'project' ? cast.made.find(({ key }) => key === view.key)?.ids : undefined
  const looks = useEffectEvent(() => setTogether(openIds ? (engine.current?.lookers(openIds) ?? []) : []))
  const said = useEffectEvent(({ id, person, text }: { id: number; person: number; text: string }) => {
    const now = Date.now()
    setProblem(null)
    setSpoken((all) => new Map(all).set(person, { id, text }))
    setHeard((all) => [...all.filter(({ until }) => until > now), { id, person, text, until: now + HEARD, mine: person === cast.mine, name: person === cast.mine ? TOGETHER.you : cast.people[person].name.split(' ')[0] }].slice(-LINES))
    setTimeout(() => setSpoken((all) => (all.get(person)?.id === id ? new Map([...all].filter(([one]) => one !== person)) : all)), SPOKEN)
    setTimeout(() => setHeard((all) => all.filter((line) => line.id !== id)), HEARD)
  })
  useEffect(() => {
    if (ready) engine.current?.join({ onHere: setHere, onSay: (line) => said(line), onLooks: () => looks(), onReady: setJoined, onUnsaid: (why) => setProblem(TOGETHER.unsaid[why]) })
  }, [ready])
  const opening = openIds?.join()
  useEffect(() => {
    engine.current?.lookTogether(opening ? opening.split(',').map(Number) : [])
    looks()
  }, [ready, opening])

  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const typed = String(new FormData(event.currentTarget).get('words')).trim()
    setParams((params) => {
      const next = paramsFor({ on: 'world' }, params)
      if (typed) next.set('q', typed)
      else next.delete('q')
      return next
    })
  }
  const choose = (way: By) =>
    setParams((params) => {
      const next = paramsFor({ on: 'world' }, params)
      next.delete('q')
      if (way === 'projects') next.delete('by')
      else next.set('by', way)
      return next
    })
  const app = useMemo((): VerseApp => ({ cast, me: verse.me, view, href, go, act, busy, error, together, alone: failed, world: () => engine.current }), [cast, verse.me, view, href, go, act, busy, error, together, failed])
  const waiting = forYou(cast).some(({ kind }) => kind === 'answers')
  const labelled = stood !== null || by !== 'projects'
  // Pointing at the people who make a project, or walking up to it, brings its card up.
  const card = !labelled && groups[pointed]?.role === 'project' ? cast.made.find(({ key }) => key === groups[pointed].key) : undefined
  const read = view.on === 'post' ? cast.posts.find(({ id }) => id === view.id) : undefined
  // Not a second card for the project somebody's pointing at, or somebody of.
  const shown = card ? cast.made.indexOf(card) : (cast.people[look]?.making[0] ?? -1)
  const bubbles = [...chatter.filter((at) => at !== look && !spoken.has(at) && !(shown >= 0 && cast.people[at].making[0] === shown)), ...(look >= 0 && look !== cast.mine && !spoken.has(look) ? [look] : [])]
  // Whoever is here has their name over them, unless a bubble says it already.
  const named = here.filter((at) => !spoken.has(at) && !bubbles.includes(at))

  return (
    <VerseContext value={app}>
      <main className={styles.page} data-hue="iris" data-board={view.on !== 'world' || undefined}>
        <title>{`${PROTOVERSE.title} · ${BRAND.fullName}`}</title>
        <meta name="description" content={PROTOVERSE.description} />
        <div ref={frame} className={styles.frame} role="group" aria-label={PROTOVERSE.world}>
          <Billboard cast={cast} hang={(element) => engine.current?.screen('billboard', element)}>
            {cast.departure && <Departures departure={cast.departure} hang={(element) => engine.current?.screen('departures', element)} />}
          </Billboard>
          {cast.departure && <Boarding departure={cast.departure} hang={(element) => engine.current?.screen('gate', element)} />}
          {groups.map(
            (group, at) =>
              group.label && (labelled || (at === pointed && !card)) && (
                <p key={`${stood ?? by}-${group.key}`} ref={(element) => engine.current?.label(at, element)} className={styles.label} data-role={group.role}>
                  {group.label}
                </p>
              ),
          )}
          {labelled &&
            groups.map(
              (group, at) =>
                group.label && (
                  <button key={`way-${stood ?? by}-${group.key}`} ref={(element) => engine.current?.signpost(at, element)} type="button" className={styles.signpost} onPointerDown={(event) => event.stopPropagation()} onPointerUp={(event) => event.stopPropagation()} onClick={() => engine.current?.visit(at)}>
                    <span>{group.label}</span>
                  </button>
                ),
            )}
          {card && <ProjectCard key={`at-${card.key}`} made={card} hang={(element) => engine.current?.label(pointed, element)} />}
          {bubbles.map((at) => {
            const made = at === look ? undefined : cast.made[cast.people[at].making[0]]
            if (made) return <ProjectCard key={at} made={made} hang={(element) => engine.current?.bubble(`${at}`, at, element)} />
            return <WorldBubble key={at === look ? `look-${at}` : at} cast={cast} person={at} full={at === look} post={read && cast.people[at].id === read.person ? read : undefined} hang={(element) => engine.current?.bubble(at === look ? `look-${at}` : `${at}`, at, element)} />
          })}
          {[...spoken].map(([at, { text }]) => (
            <WorldBubble key={`said-${at}`} cast={cast} person={at} full={false} spoken={text} hang={(element) => engine.current?.bubble(`said-${at}`, at, element)} />
          ))}
          {named.map((at) => (
            <p key={`here-${at}`} ref={(element) => engine.current?.bubble(`here-${at}`, at, element)} className={styles.here}>
              {cast.people[at].name.split(' ')[0]}
            </p>
          ))}
        </div>

        <header className={styles.top}>
          <div className={styles.name}>
            <Link to={HOME_PATH}>{PROTOVERSE.home}</Link>
            <h1>{PROTOVERSE.title}</h1>
          </div>
          <div className={styles.tools}>
            {!failed && (
              <>
                {stood ? (
                  <button type="button" className={ui.secondary} onClick={() => choose(by)}>
                    {PROTOVERSE.back}
                  </button>
                ) : (
                  <div className={styles.ways} role="group" aria-label={PROTOVERSE.group}>
                    {BYS.filter((way) => way !== 'hackathons' || cast.hackathons.length > 0).map((way) => (
                      <button key={way} type="button" aria-pressed={way === by} onClick={() => choose(way)}>
                        {PROTOVERSE.groups[way]}
                      </button>
                    ))}
                  </div>
                )}
                <form key={words} role="search" className={styles.search} onSubmit={search}>
                  <input name="words" type="search" defaultValue={words} maxLength={40} aria-label={PROTOVERSE.search} placeholder={PROTOVERSE.search} autoComplete="off" />
                  {words && (
                    <button type="button" aria-label={PROTOVERSE.clear} title={PROTOVERSE.clear} onClick={() => choose(by)}>
                      <CloseIcon />
                    </button>
                  )}
                </form>
              </>
            )}
            <button type="button" className={`${ui.secondary} ${styles.forum}`} aria-expanded={view.on === 'forum'} data-waiting={waiting || undefined} onClick={() => go({ on: view.on === 'forum' ? 'world' : 'forum' })}>
              {FORUM.open}
              {waiting && <span className={ui.srOnly}> {FORUM.waiting}</span>}
            </button>
            {verse.me?.can ? (
              <button type="button" className={ui.primary} onClick={() => go({ on: 'write' })}>
                {FORUM.post}
              </button>
            ) : verse.me?.stopped ? null : verse.me ? (
              <Link className={ui.primary} to={`${HOME_PATH}/profile`}>
                {FORUM.finish}
              </Link>
            ) : (
              <a className={ui.primary} href={signInHref(href(view))}>
                {FORUM.signIn}
              </a>
            )}
          </div>
        </header>
        <p className={styles.found} role="status">
          {words && PROTOVERSE.found(found, words)}
        </p>
        <Board />

        {!failed && (
          <footer className={styles.foot}>
            <p className={styles.keys}>
              {cast.mine >= 0 && (
                <>
                  <span>
                    <Key>W</Key>
                    <Key>A</Key>
                    <Key>S</Key>
                    <Key>D</Key>
                    {PROTOVERSE.keys}
                  </span>
                  <span>
                    <Key>{PROTOVERSE.space}</Key>
                    {PROTOVERSE.jump}
                  </span>
                </>
              )}
              <span>{PROTOVERSE.drag}</span>
            </p>
            {joined && cast.mine >= 0 && <Together heard={heard} problem={problem} onSay={(text) => engine.current?.say(text) ?? false} />}
            {cast.mine >= 0 && <Reactions onReact={(doing: Doing) => engine.current?.react(doing)} />}
            <div className={styles.zoom}>
              <button type="button" aria-label={PROTOVERSE.zoomOut} title={PROTOVERSE.zoomOut} disabled={zoom.step <= 1} onClick={() => engine.current?.zoomBy(-1)}>
                <svg viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M1 6h10" />
                </svg>
              </button>
              <button type="button" aria-label={PROTOVERSE.zoomIn} title={PROTOVERSE.zoomIn} disabled={zoom.step >= zoom.steps} onClick={() => engine.current?.zoomBy(1)}>
                <svg viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M1 6h10M6 1v10" />
                </svg>
              </button>
            </div>
          </footer>
        )}
        <ul className={ui.srOnly} aria-label={BILLBOARD.newest}>
          {newest(cast, NEWEST).map(({ key, title }) => (
            <li key={key}>
              <Link to={href({ on: 'project', key })}>{title}</Link>
            </li>
          ))}
        </ul>
        <ul className={ui.srOnly} aria-label={PROTOVERSE.people}>
          {near.map((at) => (
            <li key={at}>
              <button type="button" onFocus={() => engine.current?.hold(at)} onBlur={() => view.on === 'world' && engine.current?.hold(-1)} onClick={() => open(at)}>
                {`${cast.people[at].name}, ${cast.made[cast.people[at].making[0]]?.title ?? PROTOVERSE.noProject}. ${cast.people[at].said?.text ?? ''}`}
              </button>
            </li>
          ))}
        </ul>
      </main>
    </VerseContext>
  )
}

