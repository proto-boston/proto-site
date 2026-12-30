import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { DRAWING_INKS } from '../../../shared/protoverseInks'
import ui from '../../components/ui.module.css'
import { DRAWING_BOARD as WORDS } from '../../content/protoverseBoard'
import styles from '../board.module.css'
import { useVerse } from '../context'
import { type Cells, fill, H, isBlank, lineTo, pack, pagesOf, paint, redo, type Square, turn, undo, unpack, W } from './drawing'

type Tool = 'pencil' | 'eraser' | 'fill'
const TOOLS: readonly Tool[] = ['pencil', 'eraser', 'fill']
const SIZES = [1, 2, 4] as const
const ARROWS: Record<string, Square> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** What the panel needs besides the drawing, down and across, so a square can be a whole number of pixels and all of it fits. */
const AROUND = { down: 392, across: 48 + 48 + 24 + 176 }
/** What the panel covers the rest of the time, its margins included. */
const PANEL = 440
const scaleFor = () => Math.max(6, Math.min(14, Math.floor(Math.min((window.innerHeight - AROUND.down) / H, (window.innerWidth - AROUND.across) / W))))

const Mark = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true">
    {children}
  </svg>
)
const MARKS: Record<Tool | 'mirror', ReactNode> = {
  pencil: <Mark><path d="M8 1h2v1h1v2h-1v1H9v1H8v1H7v1H6v1H5v1H4v1H1V8h1V7h1V6h1V5h1V4h1V3h1V2h1z" /></Mark>,
  eraser: <Mark><path d="M7 2h2v1h1v1h1v2h-1v1H9v1H8v1H7v1H3V9H2V8H1V6h1V5h1v1h1v1h1v1h1V7H5V6H4V5H3V4h1V3h2V2zM1 11h10v1H1z" /></Mark>,
  fill: <Mark><path d="M5 1h1v1h1v1h1v1h1v1h1v1H9v1H8v1H7v1H6v1H5V9H4V8H3V7H2V6H1V5h1V4h1V3h1V2h1zM10 8h1v3h-1z" /></Mark>,
  mirror: <Mark><path d="M5.5 0h1v2h-1zM5.5 3.3h1v2h-1zM5.5 6.6h1v2h-1zM5.5 10h1v2h-1zM4 3v6H3V8H2V7H1V5h1V4h1V3zM8 3h1v1h1v1h1v2h-1v1H9v1H8z" /></Mark>,
}

/** The drawing board. Your person gets their sketchbook out while you use it. */
export function Easel({ drawing, onChange, issue }: { drawing: string | null; onChange: (drawing: string | null) => void; issue?: string }) {
  const { cast, world } = useVerse()
  const [pages, setPages] = useState(() => pagesOf(unpack(drawing)))
  const [tool, setTool] = useState<Tool>('pencil')
  const [ink, setInk] = useState(2)
  const [size, setSize] = useState<number>(SIZES[0])
  const [mirror, setMirror] = useState(false)
  const [scale, setScale] = useState(scaleFor)
  /** The square under the pointer or the keys, and what to say about it to someone who can't see it. */
  const [at, setAt] = useState<Square | null>(null)
  const [heard, setHeard] = useState('')
  const [idea, setIdea] = useState<number | null>(null)
  /** The stroke being made: what's drawn so far, and where it's got to. */
  const stroke = useRef<{ cells: Cells; last: Square; keys: boolean } | null>(null)
  const [wet, setWet] = useState<Cells | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const cells = wet ?? pages.now
  const laid = tool === 'eraser' ? 0 : ink

  useEffect(() => {
    const fit = () => setScale(scaleFor())
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  // The panel is wider while there's a drawing in it, so what's left of the world has its middle further over.
  useEffect(() => {
    const soon = requestAnimationFrame(() => world()?.beside(W * scale + AROUND.across))
    return () => {
      cancelAnimationFrame(soon)
      world()?.beside(PANEL)
    }
  }, [world, scale])

  useEffect(() => {
    const crowd = world()?.crowd
    crowd?.cue(cast.mine, 'sketch')
    return () => crowd?.cue(cast.mine, 'idle')
  }, [world, cast.mine])

  useEffect(() => {
    const context = canvas.current!.getContext('2d')!
    for (const [spot, one] of cells.entries()) {
      context.fillStyle = DRAWING_INKS[one]
      context.fillRect(spot % W, Math.floor(spot / W), 1, 1)
    }
  }, [cells])

  const show = (next: typeof pages) => {
    if (next === pages) return
    setPages(next)
    onChange(isBlank(next.now) ? null : pack(next.now))
  }
  const begin = (square: Square, keys = false) => {
    if (tool === 'fill') return show(turn(pages, fill(pages.now, square, ink, mirror)))
    stroke.current = { cells: paint(pages.now, [square], laid, { size, mirror }), last: square, keys }
    setWet(stroke.current.cells)
  }
  const draw = (squares: readonly Square[]) => {
    const it = stroke.current
    if (!it) return
    for (const square of squares) {
      if (square[0] === it.last[0] && square[1] === it.last[1]) continue
      it.cells = paint(it.cells, lineTo(it.last, square), laid, { size, mirror })
      it.last = square
    }
    setWet(it.cells)
  }
  const finish = () => {
    const it = stroke.current
    stroke.current = null
    setWet(null)
    if (it) show(turn(pages, it.cells))
  }

  const squareAt = ({ clientX, clientY }: { clientX: number; clientY: number }): Square => {
    const box = canvas.current!.getBoundingClientRect()
    return [Math.floor(((clientX - box.left) / box.width) * W), Math.floor(((clientY - box.top) / box.height) * H)]
  }
  const within = ([x, y]: Square) => x >= 0 && y >= 0 && x < W && y < H
  const pointer = {
    onPointerDown: (event: PointerEvent<HTMLCanvasElement>) => {
      if (event.button || stroke.current) return
      event.currentTarget.setPointerCapture(event.pointerId)
      begin(squareAt(event))
    },
    onPointerMove: (event: PointerEvent) => {
      const square = squareAt(event)
      setAt(within(square) ? square : null)
      // Every place the hand went since the last frame, so a quick curve is a curve.
      const between = event.nativeEvent.getCoalescedEvents?.() ?? []
      if (stroke.current && !stroke.current.keys) draw((between.length ? between : [event]).map(squareAt))
    },
    onPointerUp: finish,
    onPointerCancel: finish,
    onPointerLeave: () => !stroke.current && setAt(null),
  }

  const say = ([x, y]: Square, on: Cells) => setHeard(WORDS.at(x, y, WORDS.inks[on[y * W + x]]))
  const keys = (event: KeyboardEvent) => {
    const step = ARROWS[event.key]
    const from = at ?? [W / 2, H / 2]
    if (step) {
      event.preventDefault()
      const by = event.shiftKey ? 4 : 1
      const to: Square = [Math.max(0, Math.min(W - 1, from[0] + step[0] * by)), Math.max(0, Math.min(H - 1, from[1] + step[1] * by))]
      setAt(to)
      draw([to])
      say(to, stroke.current?.cells ?? pages.now)
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      if (event.repeat || stroke.current) return
      setAt(from)
      begin(from, true)
      setHeard(WORDS.at(...from, WORDS.inks[laid]))
    }
  }
  /** Anywhere on the drawing board: going back and forth, and a letter for each tool. */
  const quick = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase()
    if (event.ctrlKey || event.metaKey) {
      if (key !== 'z' && key !== 'y') return
      event.preventDefault()
      show(key === 'y' || event.shiftKey ? redo(pages) : undo(pages))
      return
    }
    if (event.altKey) return
    const picked = TOOLS.find((one) => one[0] === key)
    if (picked) setTool(picked)
    else if (key === 'm') setMirror(!mirror)
    else if (key >= '1' && key <= '8') pick(Number(key))
    else return
    event.preventDefault()
    event.stopPropagation()
  }
  const pick = (next: number) => {
    setInk(next)
    if (tool === 'eraser') setTool('pencil')
  }

  const reach = tool === 'fill' ? 1 : size
  const back = Math.floor((reach - 1) / 2)
  const tips = at ? [at[0] - back, ...(mirror ? [W - at[0] + back - reach] : [])] : []
  return (
    <div className={styles.easel} onKeyDown={quick}>
      <div className={styles.idea}>
        <button type="button" className={styles.quiet} onClick={() => setIdea(((idea ?? Math.floor(Math.random() * WORDS.ideas.length)) + 1) % WORDS.ideas.length)}>
          {idea === null ? WORDS.idea : WORDS.another}
        </button>
        <p role="status">{idea !== null && WORDS.ideas[idea]}</p>
      </div>
      <div className={styles.turns}>
        <button type="button" className={styles.quiet} disabled={!pages.past.length} onClick={() => show(undo(pages))}>
          {WORDS.undo}
        </button>
        <button type="button" className={styles.quiet} disabled={!pages.future.length} onClick={() => show(redo(pages))}>
          {WORDS.redo}
        </button>
        <button type="button" className={styles.quiet} disabled={isBlank(pages.now)} onClick={() => show(turn(pages, unpack(null)))}>
          {WORDS.wipe}
        </button>
      </div>
      <div className={styles.paper} data-issue={issue ? true : undefined} style={{ width: W * scale, height: H * scale, '--square': `${scale}px` } as CSSProperties}>
        <canvas
          ref={canvas}
          width={W}
          height={H}
          tabIndex={0}
          role="application"
          aria-label={WORDS.canvas}
          aria-describedby="easel-keys"
          data-tool={tool}
          {...pointer}
          onKeyDown={keys}
          onKeyUp={(event) => (event.key === ' ' || event.key === 'Enter') && stroke.current?.keys && finish()}
          onBlur={() => (stroke.current?.keys && finish(), setAt(null))}
        />
        {mirror && <span className={styles.fold} />}
        {tips.map((x, side) => (
          <span key={side} className={styles.tip} style={{ left: x * scale, top: (at![1] - back) * scale, width: reach * scale, height: reach * scale, background: tool === 'eraser' ? 'transparent' : DRAWING_INKS[ink] }} />
        ))}
      </div>
      <p id="easel-keys" className={ui.srOnly}>
        {WORDS.keys}
      </p>
      <p className={ui.srOnly} role="status">
        {heard}
      </p>
      <div className={styles.kit}>
        <div className={styles.inks} role="group" aria-label={WORDS.ink}>
          {DRAWING_INKS.slice(1).map((color, before) => (
            <button key={color} type="button" aria-label={WORDS.inks[before + 1]} title={WORDS.inks[before + 1]} aria-pressed={tool !== 'eraser' && ink === before + 1} style={{ background: color }} onClick={() => pick(before + 1)} />
          ))}
        </div>
        <div className={styles.toolsOf} role="group" aria-label={WORDS.tools}>
          {TOOLS.map((one) => (
            <button key={one} type="button" aria-pressed={tool === one} onClick={() => setTool(one)}>
              {MARKS[one]}
              {WORDS[one]}
            </button>
          ))}
          <button type="button" aria-pressed={mirror} onClick={() => setMirror(!mirror)}>
            {MARKS.mirror}
            {WORDS.mirror}
          </button>
        </div>
        <div className={styles.sizes} role="group" aria-label={WORDS.size}>
          {SIZES.map((one, order) => (
            <button key={one} type="button" aria-label={WORDS.sizes[order]} title={WORDS.sizes[order]} aria-pressed={size === one} disabled={tool === 'fill'} onClick={() => setSize(one)}>
              <span style={{ width: one * 4, height: one * 4 }} />
            </button>
          ))}
        </div>
      </div>
      {issue && (
        <p className={styles.problem} role="alert">
          {issue}
        </p>
      )}
    </div>
  )
}
