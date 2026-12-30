import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { CloseIcon } from '../components/icons'
import ui from '../components/ui.module.css'
import { BOARD, LIST, PLACE, WRITING } from '../content/protoverseBoard'
import styles from './board.module.css'
import { type BoardApp, BoardContext, type Intent } from './board/boardContext'
import { Forum } from './board/Forum'
import { Island } from './board/Island'
import { keepAsked, readAsked } from './board/kept'
import { follow, keyOf } from './board/logic'
import { Person } from './board/Person'
import { Post } from './board/Post'
import { Body, To } from './board/pieces'
import { Project } from './board/Project'
import { Write } from './board/Write'
import { OPEN } from './cast'
import { useVerse } from './context'
import type { View } from './view'

const You = lazy(async () => ({ default: (await import('./You')).You }))

/** Keys that scroll a panel or move through what's in it, and walk or jump out in the world. W A S D still walk. */
const OURS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '])

/** The keyboard, and what's read out, start from the name of what's open. */
function toTitle(panel: HTMLElement) {
  const title = panel.querySelector<HTMLElement>('h2')
  title?.setAttribute('tabindex', '-1')
  title?.focus({ preventScroll: true })
}

/** Whether the world can't be drawn, which the page finds out just after this first shows. */
function useAlone(): boolean {
  const { world, cast } = useVerse()
  const [alone, setAlone] = useState(false)
  useEffect(() => {
    const soon = requestAnimationFrame(() => setAlone(world() === null))
    return () => cancelAnimationFrame(soon)
  }, [world, cast])
  return alone
}

/** The time to the next ten seconds, so it holds still while a page is being put together and no post is ever from the future. */
const clock = () => Math.ceil(Date.now() / 10_000) * 10_000
function eachMinute(tell: () => void) {
  const timer = setInterval(tell, 60_000)
  return () => clearInterval(timer)
}

/** What's open beside the world. Without a world it's the whole page, and starts at the forum. */
export function Board() {
  const { view, go, cast, me } = useVerse()
  const alone = useAlone()
  const on: View = view.on === 'world' && alone ? { on: 'forum' } : view
  const viewKey = on.on === 'world' ? '' : keyOf(on)

  const [{ trail, returned }, setTrail] = useState<{ trail: readonly View[]; returned: boolean }>({ trail: [], returned: false })
  if ((trail.length ? keyOf(trail.at(-1)!) : '') !== viewKey) {
    const next = follow(trail, on)
    setTrail({ trail: next, returned: next.length <= trail.length && next.length > 0 })
  }
  const back = trail.at(-2)

  const now = useSyncExternalStore(eachMinute, clock, clock)

  const [intent, mean] = useState<Intent | null>(null)
  const [asked, setAsked] = useState(() => (me ? readAsked(me.id) : new Set<string>()))
  const markAsked = useCallback(
    (key: string) =>
      setAsked((was) => {
        const next = new Set(was).add(key)
        if (me) keepAsked(me.id, next)
        return next
      }),
    [me],
  )
  const [kept] = useState(() => new Map<string, unknown>())

  const panel = useRef<HTMLElement>(null)
  const opener = useRef<Element | null>(null)
  const was = useRef('')
  useEffect(() => {
    if (was.current === viewKey) return
    const from = was.current
    was.current = viewKey
    const nowhere = document.activeElement === document.body || document.activeElement === null
    if (!viewKey) {
      kept.clear()
      // Back to what opened it, unless they've already gone to something else.
      if (nowhere && opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus({ preventScroll: true })
      return
    }
    if (!from) opener.current = document.activeElement
    if (panel.current?.contains(document.activeElement)) return
    if (panel.current) toTitle(panel.current)
  }, [viewKey, kept])

  /** What last had the keyboard in here. */
  const held = useRef<Element | null>(null)
  // When what had the keyboard is taken away (a form that's done, a reply that's deleted), start again from the title.
  useEffect(() => {
    const frame = panel.current
    if (!viewKey || !frame) return
    const come = (event: FocusEvent) => (held.current = event.target as Element)
    const watch = new MutationObserver(() => {
      if (!held.current || held.current.isConnected || document.activeElement !== document.body) return
      held.current = null
      toTitle(frame)
    })
    frame.addEventListener('focusin', come)
    watch.observe(frame, { childList: true, subtree: true })
    return () => {
      frame.removeEventListener('focusin', come)
      watch.disconnect()
    }
  }, [viewKey])

  useEffect(() => {
    if (!viewKey || alone) return
    const press = (event: globalThis.KeyboardEvent) => event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]') && go({ on: 'world' })
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [viewKey, alone, go])

  const board = useMemo((): BoardApp => ({ now, intent, mean, asked, markAsked, back: back ?? { on: 'forum' }, kept, returned, viewKey }), [now, intent, asked, markAsked, back, kept, returned, viewKey])
  if (!viewKey) return null

  const nameOf = (one: View): string => {
    if (one.on === 'post') return BOARD.post[cast.posts.find(({ id }) => id === one.id)?.kind ?? 'talk']
    if (one.on === 'person') return one.id === me?.id ? BOARD.you : (cast.people[cast.at.get(one.id) ?? -1]?.name ?? BOARD.forum)
    if (one.on === 'project') return cast.made.find(({ key }) => key === one.key)?.title ?? BOARD.forum
    if (one.on === 'island') return one.key === OPEN ? PLACE.others[one.by] : one.by === 'hackathons' ? (cast.hackathons.find(({ id }) => String(id) === one.key)?.name ?? BOARD.forum) : one.key
    return one.on === 'write' ? WRITING.title : one.on === 'you' ? BOARD.you : LIST.title
  }
  const parent: View | null = back ?? (on.on === 'forum' ? null : { on: 'forum' })
  const keys = (event: KeyboardEvent) => OURS.has(event.key) && event.stopPropagation()
  return (
    <BoardContext value={board}>
      <aside ref={panel} className={styles.board} aria-label={BOARD.label} data-alone={alone || undefined} onKeyDown={keys}>
        {alone && <p className={styles.alone}>{BOARD.alone}</p>}
        {(parent || !alone) && (
          <div className={styles.bar} data-alone={parent ? undefined : true}>
            {parent && (
              <To className={styles.back} view={parent}>
                <svg viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M7.5 2 3.5 6l4 4" />
                </svg>
                <span>
                  <span className={ui.srOnly}>{BOARD.back} </span>
                  {nameOf(parent)}
                </span>
              </To>
            )}
            {!alone && (
              <button type="button" className={styles.close} aria-label={BOARD.close} title={BOARD.close} onClick={() => go({ on: 'world' })}>
                <CloseIcon />
              </button>
            )}
          </div>
        )}
        <Shown key={viewKey} view={on} />
      </aside>
    </BoardContext>
  )
}

function Shown({ view }: { view: View }) {
  if (view.on === 'forum') return <Forum />
  if (view.on === 'write') return <Write topic={view.topic} />
  if (view.on === 'post') return <Post id={view.id} />
  if (view.on === 'person') return <Person id={view.id} />
  if (view.on === 'project') return <Project id={view.key} />
  if (view.on === 'island') return view.by === 'projects' && view.key !== OPEN ? <Project id={view.key} /> : <Island by={view.by} id={view.key} />
  if (view.on === 'you') {
    return (
      <Suspense>
        <Body>
          <You />
        </Body>
      </Suspense>
    )
  }
  return null
}
