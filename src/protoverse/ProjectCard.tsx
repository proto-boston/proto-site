import { Link } from 'react-router'
import { PROJECT } from '../content/protoverseBoard'
import { type Made, talkOf } from './cast'
import { useVerse } from './context'
import { ProjectPicture } from './pictures'
import styles from './protoverse.module.css'
import { Upvote } from './Upvote'

/**
 * A project, popping up over the people who make it: its picture, with its name, its upvotes and how
 * much it's been talked about on the picture itself. `data-card` keeps the world from taking the
 * pointer while it's over one (engine.ts).
 */
export function ProjectCard({ made, hang }: { made: Made; hang: (element: HTMLElement | null) => void }) {
  const { cast, href } = useVerse()
  const talk = talkOf(cast, made)
  return (
    <div ref={hang} className={styles.anchor}>
      <div className={`${styles.bubble} ${styles.card}`} data-card data-hot={made.heat || undefined}>
        <Link to={href({ on: 'project', key: made.key })} draggable={false}>
          <ProjectPicture made={made} className={styles.shot} />
          <span className={styles.titled}>{made.title}</span>
        </Link>
        <div className={styles.counts}>
          <Upvote made={made} />
          <span>
            <svg viewBox="0 0 11 10" width="11" height="10" shapeRendering="crispEdges" aria-hidden="true">
              <path d="M1 0h9v1h1v6h-1v1H5v1H4v1H3V8H1V7H0V1h1z" fill="currentColor" />
            </svg>
            <span aria-label={PROJECT.comments(talk)}>{talk}</span>
          </span>
        </div>
      </div>
    </div>
  )
}
