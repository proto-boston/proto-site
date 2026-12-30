import type { PostKind } from '../../../shared/protoverse'
import ui from '../../components/ui.module.css'
import { LIST } from '../../content/protoverseBoard'
import styles from '../board.module.css'
import { useVerse } from '../context'
import { useKept, useSome } from './boardContext'
import { Body, JoinIn, More, PostRow } from './pieces'
import { ForYou } from './Steps'

const KINDS = ['all', ...(Object.keys(LIST.kinds) as PostKind[])] as const
type Show = (typeof KINDS)[number]

/** What needs you, then everything anyone's posted. */
export function Forum() {
  const { cast, me, go } = useVerse()
  const [show, setShow] = useKept<Show>('show', 'all')
  const posts = cast.posts.filter(({ kind }) => show === 'all' || kind === show)
  const list = useSome(`posts ${show}`, posts, 15)
  return (
    <Body>
      <h2>{LIST.title}</h2>
      <ForYou />
      <section>
        <h3>{LIST.latest}</h3>
        <div className={styles.tabs} role="group" aria-label={LIST.show}>
          {KINDS.map((kind) => (
            <button key={kind} type="button" aria-pressed={show === kind} onClick={() => setShow(kind)}>
              {kind === 'all' ? LIST.all : LIST.kinds[kind]}
            </button>
          ))}
        </div>
        {list.some.length ? (
          <ul className={styles.posts}>
            {list.some.map((post) => (
              <PostRow key={post.id} post={post} />
            ))}
          </ul>
        ) : (
          <div className={styles.empty}>
            <p>{LIST.empty[show]}</p>
            {me?.can ? (
              <button type="button" className={ui.secondary} onClick={() => go({ on: 'write' })}>
                {LIST.start[show]}
              </button>
            ) : (
              <JoinIn />
            )}
          </div>
        )}
        <More of={list} />
      </section>
    </Body>
  )
}
