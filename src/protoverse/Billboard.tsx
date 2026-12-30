import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { BILLBOARD } from '../content/protoverse'
import { reducedMotion } from '../lib/useInView'
import styles from './billboard.module.css'
import { type Cast, newest } from './cast'
import { ProjectPicture } from './pictures'

/** How many projects it goes through, and how long each is up, in milliseconds. */
export const NEWEST = 5
const UP = 6000

/**
 * What's on the billboard in the skyline: the newest projects, one after another. It lies behind the
 * canvas, which leaves a hole for it, so a project's picture is as sharp as the page is. engine.ts
 * keeps it slanted into its place. The pointer never meets it, since the world takes every click. What else lies behind the canvas goes in it too.
 */
export function Billboard({ cast, hang, children }: { cast: Cast; hang: (element: HTMLElement | null) => void; children?: ReactNode }) {
  const all = useMemo(() => newest(cast, NEWEST), [cast])
  const [at, setAt] = useState(0)
  useEffect(() => {
    if (all.length < 2 || reducedMotion()) return
    const every = setInterval(() => document.hidden || setAt((now) => now + 1), UP)
    return () => clearInterval(every)
  }, [all.length])
  const one = all[at % all.length]
  return (
    <div className={styles.behind} aria-hidden="true">
      <div ref={hang} className={styles.board}>
        {one && (
          <>
            {/* Keyed, so each comes in as it's shown. */}
            <div className={styles.now} key={one.key} data-made={one.key}>
              <ProjectPicture made={one} className={styles.shot} />
              <div className={styles.about}>
                <p>{one.title}</p>
                <span>{BILLBOARD.by(one.people.map((person) => cast.people[person].name.split(' ')[0]))}</span>
              </div>
            </div>
            <p className={styles.head}>{BILLBOARD.newest}</p>
            <ul className={styles.list}>
              {all.map((other) => (
                <li key={other.key} data-made={other.key} data-on={other === one || undefined}>
                  {other.title}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {children}
    </div>
  )
}
