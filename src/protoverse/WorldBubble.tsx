import { FORUM, PROTOVERSE } from '../content/protoverse'
import type { VersePost } from '../../shared/protoverse'
import type { Cast } from './cast'
import { DrawingPicture, ProjectPicture } from './pictures'
import styles from './protoverse.module.css'

/** What someone is saying, over their head: their newest post, and all of it when they're looked at. */
export function WorldBubble({ cast, person, full, post, spoken, hang }: {
  cast: Cast
  person: number
  full: boolean
  /** The one of their posts that's open, when that isn't their newest. */
  post?: VersePost
  /** What they've just said out loud, in place of what they posted. */
  spoken?: string
  hang: (element: HTMLElement | null) => void
}) {
  const them = cast.people[person]
  if (spoken !== undefined)
    return (
      <div ref={hang} className={styles.anchor}>
        <div className={`${styles.bubble} ${styles.spoken}`}>
          <p className={styles.who}>{them.name}</p>
          <p>{spoken}</p>
        </div>
      </div>
    )
  const said = post ?? them.asking ?? them.said
  const made = cast.made[them.making[0]]
  return (
    <div ref={hang} className={styles.anchor}>
      <div className={`${styles.bubble} ${full ? styles.full : ''}`}>
        <p className={styles.who}>
          {them.name}
          {said?.kind === 'help' && !said.solved && <span>{PROTOVERSE.asks}</span>}
        </p>
        {said?.drawing && <DrawingPicture drawing={said.drawing} label={FORUM.drawing} className={styles.drawn} />}
        <p className={styles.line}>{said?.text || made?.title || PROTOVERSE.noProject}</p>
        {full && made && (
          <p className={styles.making}>
            <ProjectPicture made={made} />
            <span>{made.title}</span>
          </p>
        )}
      </div>
    </div>
  )
}
