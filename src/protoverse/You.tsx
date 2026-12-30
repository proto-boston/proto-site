// The character editor, beside the world. Your own person in the crowd is the preview, and changes
// as you pick; a second small world in the panel holds them close and turns them round, and is
// where the little pictures of each hairstyle and outfit are taken. Nothing is kept until Save.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Link } from 'react-router'
import type { Look } from '../../shared/protoverse'
import ui from '../components/ui.module.css'
import { HOME_PATH } from '../content/studentHome'
import { COLOR_NAMES, HAIR_NAMES, HATS, OUTFIT_NAMES, VISITORS, YOU } from '../content/protoverseYou'
import { api } from '../lib/api'
import { reducedMotion } from '../lib/useInView'
import { ShowSwitch } from '../student/ShowSwitch'
import { signInHref } from '../student/data'
import type { Cast, Member } from './cast'
import { useVerse } from './context'
import { Engine } from './engine'
import { type Clip, CLIPS, FACES, HAIRS, LOOKS, OUTFITS } from './figure'
import { dress, LISTS, lookFrom, PARTS } from './looks'
import world from './protoverse.module.css'
import { placeAt } from './space'
import styles from './you.module.css'

type Part = keyof Look
type Tab = keyof typeof YOU.tabs

/** The colours of the parts that are only a colour, the first of each pair. */
const COLORS = {
  skin: LOOKS.skin.map(([base]) => base),
  locks: LOOKS.hair.map(([base]) => base),
  top: LOOKS.tops.map(([base]) => base),
  trim: LOOKS.trims,
  legs: LOOKS.legs.map(([base]) => base),
  shoes: LOOKS.shoes,
}

const same = (a: Look, b: Look) => PARTS.every((part) => a[part] % LISTS[part].length === b[part] % LISTS[part].length)

const surprise = () => Object.fromEntries(PARTS.map((part) => [part, Math.floor(Math.random() * LISTS[part].length)])) as Look

/** A still picture of each choice, in the world's own squares: how much of them it takes in, and how far over their feet it starts. */
const CROPS = { hair: { w: 26, h: 26, top: 44 }, outfit: { w: 32, h: 28, top: 26 } } as const

const quiet = { onLook() {}, onChatter() {}, onOpen() {}, onPatch() {}, onNear() {}, onZoom() {} }
/** How far the little world is zoomed, in the page's own pixels a square. */
const CLOSE = 4
const ROUND = 3.4
const TURN = 0.55

interface Close {
  engine: Engine
  canvas: HTMLCanvasElement
  look: Look
  heading: number
  /** A movement to play once, and when it began. */
  clip: { name: Clip; at: number } | null
}

/** Holding and letting go aims the camera at them without the ring round them that holding draws. */
const centre = (engine: Engine) => {
  engine.hold(0)
  engine.hold(-1)
}

/** The ground under them: a small round to stand on, or for a picture a floor to the edges, so dark hair shows against it. */
const floor = (engine: Engine, radius: number) => {
  const spot = placeAt(0, 16)
  engine.ground.floor = null
  engine.ground.raise([{ x: spot.x, z: spot.z, radius, height: 8, ink: 1 }], -50)
}

/** One person on a small round of ground, turning slowly. Drag them, or use the arrow keys, to turn them yourself. */
function useClose(person: Member, look: Look) {
  const frame = useRef<HTMLDivElement>(null)
  const close = useRef<Close | null>(null)
  const [ready, setReady] = useState(false)
  const held = useRef<number | null>(null)
  const first = useRef({ id: person.id, look })

  useEffect(() => {
    const element = frame.current!
    const canvas = document.createElement('canvas')
    canvas.className = world.canvas
    canvas.setAttribute('aria-hidden', 'true')
    element.append(canvas)
    const { id, look } = first.current
    const cast: Cast = {
      people: [{ id, name: '', look, interests: [], going: [], skills: [], said: null, asking: null, making: [] }],
      made: [], posts: [], hackathons: [], departure: null, teams: [], at: new Map(), mine: -1,
    }
    let engine: Engine
    try {
      engine = new Engine(element, canvas, cast, quiet)
    } catch (error) {
      console.error(error)
      canvas.remove()
      return
    }
    const still = reducedMotion()
    const spot = placeAt(0, 16)
    engine.staged = [{ clip: 'idle', heading: 0, frame: 0 }]
    engine.gather([{ key: 'you', label: '', people: [0], loose: true }])
    engine.crowd.still = true
    engine.crowd.place([spot.x], [spot.z])
    floor(engine, ROUND)
    engine.world.reach = 40
    const zoom = Math.min(6, Math.max(1, Math.round(CLOSE * window.devicePixelRatio)))
    const it: Close = { engine, canvas, look, heading: 0.45, clip: null }
    close.current = it
    let last = 0
    const request = { id: 0 }
    const turn = (now: number) => {
      request.id = requestAnimationFrame(turn)
      const since = last ? Math.min(0.1, (now - last) / 1000) : 0
      last = now
      // Slowly past their face, quicker round the back.
      if (!still && held.current === null) it.heading += since * TURN * (0.6 + (1 - Math.cos(it.heading)))
      const clip = it.clip && !still ? it.clip : null
      const into = clip ? ((now - clip.at) / 1000) * CLIPS[clip.name].fps : 0
      if (clip && into >= CLIPS[clip.name].frames * (CLIPS[clip.name].loop ? 2 : 1)) it.clip = null
      const name = it.clip && !still ? it.clip.name : 'idle'
      engine.staged = [{ clip: name, heading: it.heading, face: name === 'idle' ? 'happy' : undefined, frame: still ? 0 : name === 'idle' ? (now / 1000) * CLIPS.idle.fps : into }]
      centre(engine)
      if (engine.world.scale !== zoom) engine.zoomBy(zoom - engine.world.scale)
    }
    engine.zoomBy(zoom - engine.world.scale)
    centre(engine)
    request.id = requestAnimationFrame(turn)
    // It takes a few frames for the ground to be up and their feet on it.
    const settled = setTimeout(() => setReady(true), 250)
    return () => {
      clearTimeout(settled)
      cancelAnimationFrame(request.id)
      engine.close()
      canvas.remove()
      close.current = null
      setReady(false)
    }
  }, [])

  useEffect(() => {
    const it = close.current
    if (!it) return
    it.look = look
    const { kit, looks } = dress([{ id: person.id, look }])
    it.engine.world.dress(kit, looks)
  }, [look, person.id])

  const play = useCallback((name: Clip) => {
    const it = close.current
    if (!it) return
    it.clip = { name, at: performance.now() }
    // Round to face us for it.
    it.heading = 0.2
  }, [])

  const drag = {
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      if (event.button) return
      event.currentTarget.setPointerCapture(event.pointerId)
      held.current = event.clientX
    },
    onPointerMove: (event: PointerEvent) => {
      if (held.current === null || !close.current) return
      close.current.heading += (event.clientX - held.current) * 0.025
      held.current = event.clientX
    },
    onPointerUp: () => (held.current = null),
    onPointerCancel: () => (held.current = null),
    onKeyDown: (event: KeyboardEvent) => {
      const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
      if (!by || !close.current) return
      // The arrows walk your person when the world has them, so these stop here.
      event.preventDefault()
      event.stopPropagation()
      close.current.heading += (by * Math.PI) / 8
    },
  }

  return { frame, close, ready, play, drag }
}

/** Takes a picture of them in each of these, one after another, then puts them back as they were. */
function portraits({ engine, canvas, look }: Close, id: number, looks: readonly Look[], { w, h, top }: { w: number; h: number; top: number }, into: readonly (HTMLCanvasElement | null)[]): void {
  const { world } = engine
  const { people } = world
  const before = people.slice()
  const marked = world.marked
  // Standing still and facing us.
  people.set([CLIPS.idle.start, CLIPS.idle.start, 0, 0.3, 2 * FACES.indexOf('happy')], 3)
  world.marked = [-1, -1]
  floor(engine, 30)
  const wear = (one: Look) => {
    const { kit, looks } = dress([{ id, look: one }])
    world.dress(kit, looks)
  }
  for (const [at, one] of looks.entries()) {
    const context = into[at]?.getContext('2d')
    if (!context) continue
    wear(one)
    world.draw(engine.crowd.time)
    const feet = world.shown(people[0], people[1], people[2])
    context.clearRect(0, 0, w, h)
    context.drawImage(canvas, Math.round(canvas.width / 2 + feet.x / world.unit - w / 2), Math.round(canvas.height / 2 + feet.y / world.unit - top), w, h, 0, 0, w, h)
  }
  people.set(before)
  world.marked = marked
  wear(look)
  floor(engine, ROUND)
  world.draw(engine.crowd.time)
}

/** Every style or outfit, each on you, to pick by looking. */
function Pictures({ part, names, look, person, close, ready, onPick }: { part: 'hair' | 'outfit'; names: readonly string[]; look: Look; person: Member; close: { current: Close | null }; ready: boolean; onPick: (value: number) => void }) {
  const canvases = useRef<(HTMLCanvasElement | null)[]>([])
  const count = part === 'hair' ? HAIRS.length : OUTFITS.length
  // Only what the pictures show of the rest of you: picking one of these leaves them as they are.
  const rest = JSON.stringify({ ...look, [part]: 0 })
  useEffect(() => {
    if (!ready || !close.current) return
    const base = JSON.parse(rest) as Look
    portraits(close.current, person.id, Array.from({ length: count }, (_, value) => ({ ...base, [part]: value })), CROPS[part], canvases.current)
  }, [ready, rest, part, count, person.id, close])
  return (
    <fieldset className={styles.group}>
      <legend className={ui.srOnly}>{YOU[part]}</legend>
      <div className={styles.pictures} data-part={part}>
        {Array.from({ length: count }, (_, value) => (
          <label key={value} title={names[value]}>
            <input type="radio" name={part} checked={look[part] % count === value} onChange={() => onPick(value)} aria-label={names[value]} />
            <canvas ref={(element) => void (canvases.current[value] = element)} width={CROPS[part].w} height={CROPS[part].h} aria-hidden="true" />
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** A row of colours. A colour that's in the list twice is offered once. */
function Swatches({ part, title, look, onPick }: { part: keyof typeof COLORS; title: string; look: Look; onPick: (value: number) => void }) {
  const colors = COLORS[part]
  const chosen = colors[look[part] % colors.length]
  return (
    <fieldset className={styles.group}>
      <legend>
        {title} <span aria-hidden="true">{COLOR_NAMES[part][look[part] % colors.length]}</span>
      </legend>
      <div className={styles.swatches}>
        {colors.map((color, value) =>
          colors.indexOf(color) === value ? (
            <input key={color} type="radio" name={part} checked={color === chosen} onChange={() => onPick(value)} aria-label={COLOR_NAMES[part][value]} title={COLOR_NAMES[part][value]} style={{ background: color }} />
          ) : null,
        )}
      </div>
    </fieldset>
  )
}

function Editor({ person, at }: { person: Member; at: number }) {
  const { cast, me, act, busy, error, world: engine } = useVerse()
  const mine = at === cast.mine
  const [saved, setSaved] = useState(() => person.look ?? lookFrom(person.id))
  const [history, setHistory] = useState<Look[]>(() => [saved])
  const look = history.at(-1)!
  const changed = !same(look, saved)
  const [done, setDone] = useState(false)
  const [tab, setTab] = useState<Tab>('head')
  const { frame, close, ready, play, drag } = useClose(person, look)

  const now = useRef({ engine, look, saved })
  useLayoutEffect(() => {
    now.current = { engine, look, saved }
  })
  const reacted = useRef(0)
  /** Your own person in the crowd does something, and the people around them answer. Not every time. */
  const react = (doing: 'wave' | 'cheer', always = false) => {
    play(doing)
    if (!mine || (!always && performance.now() - reacted.current < 6000)) return
    reacted.current = performance.now()
    engine()?.react(doing)
  }

  // Look at your own person, close enough to see them, and leave the world as it was.
  useEffect(() => {
    if (!mine) return
    let before = 0
    let close = 0
    const timer = { id: 0 as ReturnType<typeof setTimeout> | number }
    timer.id = setTimeout(function begin() {
      const world = now.current.engine()
      // Not until the crowd is standing: taking their places also sets the zoom.
      if (!world?.current) return void (timer.id = setTimeout(begin, 100))
      before = world.world.scale
      close = Math.max(before, Math.min(6, Math.round(4 * window.devicePixelRatio)))
      if (close !== before) world.zoomBy(close - before)
      world.dress(now.current.look)
      world.hold(at)
    }, 80)
    return () => {
      clearTimeout(timer.id)
      const world = now.current.engine()
      if (!world) return
      world.dress(now.current.saved)
      if (before && close !== before && world.world.scale === close) world.zoomBy(before - close)
    }
  }, [mine, at])

  useEffect(() => {
    if (mine) engine()?.dress(look)
  }, [look, mine, engine])

  const wear = (next: Look, doing: 'wave' | 'cheer' = 'wave') => {
    if (same(next, look)) return
    setHistory((before) => [...before.slice(-40), next])
    setDone(false)
    react(doing)
  }
  const pick = (part: Part) => (value: number) => wear({ ...look, [part]: value })

  const save = async () => {
    if (!(await act('look', () => api('/home/look', { method: 'PUT', body: look })))) return
    setSaved(look)
    setHistory([look])
    setDone(true)
    react('cheer', true)
  }

  const hat = HATS.includes(HAIR_NAMES[look.hair % HAIRS.length])

  return (
    <div className={styles.you} data-tab={tab}>
      <div className={styles.head}>
        <h2>{YOU.title}</h2>
        <span role="status" data-changed={changed || undefined}>{changed ? YOU.unsaved : done ? YOU.saved : ''}</span>
        <button type="button" className={ui.primary} disabled={!changed || busy !== null} onClick={() => void save()}>
          {busy === 'look' ? YOU.saving : YOU.save}
        </button>
      </div>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <div className={styles.stage}>
        <div ref={frame} className={styles.frame} />
        <div className={styles.turn} role="group" tabIndex={0} aria-label={YOU.turn} {...drag} />
        <button type="button" className={styles.surprise} onClick={() => wear(surprise(), 'cheer')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 4h14v16H5zM9 8.5v.1M15 8.5v.1M12 12v.1M9 15.5v.1M15 15.5v.1" />
          </svg>
          {YOU.surprise}
        </button>
        <button type="button" className={styles.undo} disabled={history.length < 2} onClick={() => (setHistory((before) => before.slice(0, -1)), setDone(false))}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 6 4 11l5 5M4 11h10a5 5 0 0 1 0 10h-2" />
          </svg>
          {YOU.undo}
        </button>
      </div>

      <fieldset className={styles.tabs}>
        <legend className={ui.srOnly}>{YOU.title}</legend>
        {(Object.keys(YOU.tabs) as Tab[]).map((key) => (
          <label key={key}>
            <input type="radio" name="you-tab" checked={tab === key} onChange={() => setTab(key)} />
            {YOU.tabs[key]}
          </label>
        ))}
      </fieldset>

      <div className={styles.options}>
        {tab === 'head' && (
          <>
            <Pictures part="hair" names={HAIR_NAMES} look={look} person={person} close={close} ready={ready} onPick={pick('hair')} />
            {hat ? <Swatches part="trim" title={YOU.hat} look={look} onPick={pick('trim')} /> : <Swatches part="locks" title={YOU.locks} look={look} onPick={pick('locks')} />}
            <Swatches part="skin" title={YOU.skin} look={look} onPick={pick('skin')} />
          </>
        )}
        {tab === 'top' && (
          <>
            <Pictures part="outfit" names={OUTFIT_NAMES} look={look} person={person} close={close} ready={ready} onPick={pick('outfit')} />
            <Swatches part="top" title={YOU.top} look={look} onPick={pick('top')} />
            <Swatches part="trim" title={YOU.trim} look={look} onPick={pick('trim')} />
          </>
        )}
        {tab === 'bottom' && (
          <>
            <Swatches part="legs" title={YOU.legs} look={look} onPick={pick('legs')} />
            <Swatches part="shoes" title={YOU.shoes} look={look} onPick={pick('shoes')} />
          </>
        )}
      </div>

      <div className={styles.foot}>
        <ShowSwitch shown={me!.public} label={VISITORS.label} />
      </div>
    </div>
  )
}

/** ?at=you: your person, to change. */
export function You() {
  const { cast, me, view, href } = useVerse()
  const at = me ? cast.at.get(me.id) : undefined
  if (me && at !== undefined) return <Editor person={cast.people[at]} at={at} />
  return (
    <div className={styles.none}>
      <h2>{YOU.title}</h2>
      <p>{me ? YOU.unpublished : YOU.signedOut}</p>
      {me ? (
        <Link className={ui.primary} to={`${HOME_PATH}/profile`}>
          {YOU.finish}
        </Link>
      ) : (
        <a className={ui.primary} href={signInHref(href(view))}>
          {YOU.signIn}
        </a>
      )}
    </div>
  )
}
