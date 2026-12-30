import { type CSSProperties, useMemo } from 'react'
import { Link } from 'react-router'
import { PLANE } from '../content/protoverse'
import { DASHBOARD } from '../content/studentHome'
import { timeLeft } from '../student/agenda'
import { useNow } from '../student/useNow'
import { type Cast, readyFor } from './cast'
import { useVerse } from './context'
import styles from './plane.module.css'

/** The plane a square at a time, flying to the right. Each letter is an ink (INKS). */
const PLANE_ROWS = [
  '..rr..............................',
  '..rrr.............................',
  '..rrrr............ddddd...........',
  '..rrrrr..........dgwgggd..........',
  '..rrrrrr........dgwggggd..........',
  '.wwwwwwwrrrrrrrrrrrrrrrrrrrrrrrd..',
  '.wwwwwwwrrrrrrrrrrrrrrrrrrrrrrrddn',
  '...rrrrrccccccccccccccccccccccrddn',
  '....RRRRRRRwwwwwwwwwwwwwRRRRRRRd..',
  '......RRRRwwwwwwwwwwwwwwRRRRRR....',
  '.........bbbbbbbbbbbbbbb..d.......',
  '........................ddd.......',
  '........................dnd.......',
  '........................ddd.......',
]
const INKS: Record<string, string> = { r: 'var(--rose)', R: 'var(--plane-shade)', w: 'var(--paper)', c: 'var(--sun)', b: 'var(--iris)', g: 'var(--sky)', d: 'var(--plane-dark)', n: 'var(--iris)' }
const WIDE = PLANE_ROWS[0].length
/** One path for each ink, a run of squares at a time. */
const SHAPES = Object.entries(INKS).map(([ink, fill]) => ({
  fill,
  d: PLANE_ROWS.flatMap((row, y) => [...row.matchAll(new RegExp(`${ink}+`, 'g'))].map((run) => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`)).join(''),
}))
/** The banner is cut across into this many strips, each a moment behind the one before, so it waves. */
const STRIPS = 16

/**
 * A plane over the billboard, towing how long there is until the next hackathon anyone is going to.
 * engine.ts keeps it slanted alongside the billboard. Following it, everyone sorts themselves by who's going.
 */
export function Plane({ cast, hang }: { cast: Cast; hang: (element: HTMLElement | null) => void }) {
  const now = useNow()
  const { href } = useVerse()
  const next = useMemo(() => readyFor(cast, now), [cast, now])
  if (!next) return null
  const left = timeLeft(next.starts, now)
  const words = (
    <>
      <span className={styles.what}>{next.name}</span>
      <span className={styles.left}>
        {typeof left === 'string'
          ? DASHBOARD[left]
          : (['days', 'hours', 'minutes', 'seconds'] as const).map((unit) => (
              <span key={unit}>
                {unit === 'days' ? left.days : String(left[unit]).padStart(2, '0')}
                <small>{PLANE.units[unit]}</small>
              </span>
            ))}
      </span>
    </>
  )
  return (
    <div ref={hang} className={styles.sky}>
      <Link
        to={href({ on: 'place', by: 'hackathons', key: String(next.id) })}
        className={styles.flight}
        aria-label={PLANE.label(next.name, typeof left === 'string' ? DASHBOARD[left] : DASHBOARD.toGo(left.days, left.hours))}
        draggable={false}
        data-card
      >
        <span className={styles.banner} aria-hidden="true">
          {Array.from({ length: STRIPS }, (_, strip) => (
            <span key={strip} style={{ '--strip': strip } as CSSProperties}>
              <span>{words}</span>
            </span>
          ))}
        </span>
        <span className={styles.rope} aria-hidden="true" />
        <span className={styles.plane} aria-hidden="true">
          <svg viewBox={`0 0 ${WIDE} ${PLANE_ROWS.length}`} shapeRendering="crispEdges">
            {SHAPES.map(({ fill, d }) => (
              <path key={fill + d.length} d={d} style={{ fill }} />
            ))}
          </svg>
          <span className={styles.propeller} />
        </span>
      </Link>
    </div>
  )
}
