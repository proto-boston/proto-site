import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLoaderData, useSearchParams } from 'react-router'
import type { Verse } from '../../shared/protoverse'
import { CloseIcon } from '../components/icons'
import ui from '../components/ui.module.css'
import { FORUM, ISLAND, PROTOVERSE, PROTOVERSE_PATH, WRITE } from '../content/protoverse'
import { BRAND } from '../content/site'
import { HOME_PATH } from '../content/studentHome'
import { signInHref, useAct } from '../student/data'
import { Board } from './Board'
import { type By, castOf, forYou, groupsBy, matches, OPEN, type Place, type RoomGroup, roomOf } from './cast'
import { VerseContext, type VerseApp } from './context'
import type { Doing } from './crowd'
import { Engine } from './engine'
import styles from './protoverse.module.css'
import { Reactions } from './Reactions'
import { paramsFor, type View, viewFrom } from './view'
import { WorldBubble } from './WorldBubble'

const BYS = Object.keys(PROTOVERSE.groups) as By[]
/** How much of the page the board takes, so the world centres what's left. */
const BOARD = 440

const Key = ({ children }: { children: ReactNode }) => <kbd>{children}</kbd>

/** /protoverse: everyone at Proto as a crowd of small people, standing with what they're building, and the forum that goes with it. */
export function Protoverse() {
  const verse = useLoaderData<Verse>()
  // The crowd keeps the people it began with, in their order; only what they've said and liked changes under it.
  const [order] = useState(() => verse.people.map(({ id }) => id))
  const cast = useMemo(() => castOf(verse, order), [verse, order])
  const [params, setParams] = useSearchParams()
  const view = useMemo(() => viewFrom(params), [params])
  const asked = params.get('by')
  const by = BYS.find((way) => way === asked) ?? 'projects'
  const words = params.get('q')?.trim().slice(0, 40) ?? ''
  const { act, busy, error } = useAct()

  const frame = useRef<HTMLDivElement>(null)
  const engine = useRef<Engine | null>(null)
  const now = useRef(cast)
  now.current = cast
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const [groups, setGroups] = useState<RoomGroup[]>([])
  const [look, setLook] = useState(-1)
  const [chatter, setChatter] = useState<number[]>([])
  const [near, setNear] = useState<number[]>([])
  const [zoom, setZoom] = useState({ step: 1, steps: 6 })
  const found = useMemo(() => (words ? cast.people.filter((_, at) => at !== cast.mine && matches(cast, at, words)).length : 0), [words, cast])

  const go = useCallback((next: View) => setParams((params) => paramsFor(next, params)), [setParams])
  const href = useCallback((next: View) => `${PROTOVERSE_PATH}?${paramsFor(next, params)}`, [params])

  // Which island they're on, if any: the crowd sorts itself for it, and goes back when it's left.
  const place = useMemo((): Place | null => (view.on === 'island' ? { by: view.by, key: view.key } : words ? { by: 'search', key: words } : null), [view, words])
  const placed = place && `${place.by}:${place.key}`
  // A board opened from an island (a question, a person) leaves the crowd as it was.
  const [stood, setStood] = useState<string | null>(placed)
  if (placed !== stood && (placed || view.on === 'world' || view.on === 'forum')) setStood(placed)

  useEffect(() => {
    if (!ready) return
    const cast = now.current
    const world = engine.current!
    const cut = stood?.indexOf(':') ?? -1
    const at = stood ? ({ by: stood.slice(0, cut), key: stood.slice(cut + 1) } as Place) : null
    const rooms = at ? roomOf(cast, at, PROTOVERSE.rooms) : groupsBy(cast, by, PROTOVERSE.others[by])
    const tileOf = (group: { key: string }) => (at || by === 'projects' ? cast.made.findIndex(({ key }) => key === group.key) : by === 'interests' ? world.interestTile(group.key) : -1)
    const plan = world.gather(rooms, tileOf, !at && by === 'projects')
    setGroups(plan.groups)
  }, [ready, stood, by])

  const chosen = useRef<(group: number, spot: boolean) => void>(() => {})
  chosen.current = (at, spot) => {
    const group = groups[at]
    if (!group) return
    if (group.role === 'question') go({ on: 'post', id: group.about! })
    else if (group.role === 'team') go({ on: 'person', id: cast.people[group.people[0]].id })
    else if (group.role === 'project') go({ on: 'project', key: group.key })
    else if (!stood && !spot) go({ on: 'island', by, key: group.key })
    else engine.current?.visit(at)
  }
  const open = useRef<(person: number) => void>(() => {})
  open.current = (person) => go({ on: 'person', id: cast.people[person].id })

  useEffect(() => {
    const canvas = document.createElement('canvas')
    canvas.className = styles.canvas
    canvas.setAttribute('aria-hidden', 'true')
    frame.current!.prepend(canvas)
    const deep = window.location.search.includes('at=') || window.location.search.includes('q=')
    try {
      const world = new Engine(frame.current!, canvas, now.current, {
        onLook: setLook, onChatter: setChatter, onNear: setNear,
        onOpen: (person) => open.current(person),
        onIsland: (group, spot) => chosen.current(group, spot),
        onZoom: (step, steps) => setZoom({ step, steps }),
      })
      engine.current = world
      // Someone who followed a link to one thing goes straight to it.
      if (deep || now.current.people.length < 90) setReady(true)
      else world.open('PROTO', () => setReady(true))
    } catch (error) {
      console.error(error)
      setFailed(true)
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
  useEffect(() => {
    if (!ready) return
    engine.current?.beside(view.on === 'world' ? 0 : BOARD)
    if (about !== undefined) engine.current?.hold(now.current.at.get(about) ?? -1)
    else if (view.on === 'project') engine.current?.hold(now.current.made.find(({ key }) => key === view.key)?.people[0] ?? -1)
    else engine.current?.hold(-1)
  }, [ready, view, about])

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
  const app = useMemo((): VerseApp => ({ cast, me: verse.me, view, href, go, act, busy, error, world: () => engine.current }), [cast, verse.me, view, href, go, act, busy, error])
  const waiting = forYou(cast).some(({ kind }) => kind === 'answers')
  const labelled = stood !== null || by !== 'projects'
  const bubbles = [...chatter.filter((at) => at !== look), ...(look >= 0 && look !== cast.mine ? [look] : [])]

  return (
    <VerseContext value={app}>
      <main className={styles.page} data-hue="iris" data-board={view.on !== 'world' || undefined}>
        <title>{`${PROTOVERSE.title} · ${BRAND.fullName}`}</title>
        <meta name="description" content={PROTOVERSE.description} />
        <div ref={frame} className={styles.frame} role="group" aria-label={PROTOVERSE.world}>
          {groups.map(
            (group, at) =>
              group.label && (labelled || group.key === OPEN) && (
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
          {bubbles.map((at) => (
            <WorldBubble key={at === look ? `look-${at}` : at} cast={cast} person={at} full={at === look} hang={(element) => engine.current?.bubble(at === look ? `look-${at}` : `${at}`, at, element)} />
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
                    {BYS.map((way) => (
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
                {WRITE.open}
              </button>
            ) : verse.me ? (
              <Link className={ui.primary} to={`${HOME_PATH}/profile`}>
                {ISLAND.finish}
              </Link>
            ) : (
              <a className={ui.primary} href={signInHref(href(view))}>
                {ISLAND.signIn}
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
        {failed && view.on === 'world' && <p className={styles.sorry}>{PROTOVERSE.failed}</p>}
        <ul className={ui.srOnly} aria-label={PROTOVERSE.people}>
          {near.map((at) => (
            <li key={at}>
              <button type="button" onFocus={() => engine.current?.hold(at)} onBlur={() => view.on === 'world' && engine.current?.hold(-1)} onClick={() => open.current(at)}>
                {`${cast.people[at].name}, ${cast.made[cast.people[at].making[0]]?.title ?? PROTOVERSE.noProject}. ${cast.people[at].said?.text ?? ''}`}
              </button>
            </li>
          ))}
        </ul>
      </main>
    </VerseContext>
  )
}

