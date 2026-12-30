import { useState } from 'react'
import type { VersePost, VerseReply } from '../../../shared/protoverse'
import ui from '../../components/ui.module.css'
import { BOARD, PROJECT } from '../../content/protoverseBoard'
import { api, ApiError } from '../../lib/api'
import styles from '../board.module.css'
import type { Made } from '../cast'
import { useVerse } from '../context'
import { useChange, useLook, useSome } from './boardContext'
import { newestUpdate, POST_MAX, postsAbout } from './logic'
import { Body, Face, JoinIn, Missing, More, Name, PostRow, Problem, ProjectPicture, To, Words } from './pieces'

/** One project: open it, like it, say something useful about it. */
export function Project({ id }: { id: string }) {
  const { cast, together } = useVerse()
  const look = useLook()
  const made = cast.made.find(({ key }) => key === id)
  const said = useSome('posts', made ? postsAbout(cast, made) : [], 5)
  if (!made) return <Missing what="project" />
  const mine = made.people.includes(cast.mine)
  return (
    <Body>
      <ProjectPicture made={made} className={made.picture ? styles.shot : styles.big} />
      <h2>{made.title}</h2>
      <div className={styles.buttons}>
        {made.link && (
          <a className={ui.primary} href={made.link} target="_blank" rel="noreferrer">
            {PROJECT.visit}
          </a>
        )}
        {!mine && <Like made={made} />}
      </div>
      {/* Always there, so it's heard when somebody comes along. */}
      <div className={styles.together} role="status">
        {together.length > 0 && (
          <>
            <span aria-hidden="true">
              {together.slice(0, 4).map((person) => (
                <Face key={person} person={person} />
              ))}
            </span>
            <p>{PROJECT.together(cast.people[together[0]].name, together.length - 1)}</p>
          </>
        )}
      </div>
      <section>
        <h3>{PROJECT.by}</h3>
        <ul className={styles.names}>
          {made.people.map((person) => (
            <li key={person} {...look(cast.people[person].id)}>
              <Face person={person} />
              <Name id={cast.people[person].id} className={styles.cover} />
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>{PROJECT.posts}</h3>
        {said.some.length ? (
          <ul className={styles.posts}>
            {said.some.map((post) => (
              <PostRow key={post.id} post={post} of={false} />
            ))}
          </ul>
        ) : (
          <p className={styles.soft}>{mine ? PROJECT.noneMine : PROJECT.none}</p>
        )}
        <More of={said} />
        {mine ? (
          <To className={ui.secondary} view={{ on: 'write' }}>
            {PROJECT.update}
          </To>
        ) : (
          <Feedback made={made} />
        )}
      </section>
    </Body>
  )
}

/** Shows at once, and goes back if it didn't take. The people who made it are glad of it. */
function Like({ made }: { made: Made }) {
  const { me, world } = useVerse()
  const [wish, setWish] = useState<boolean | null>(null)
  const { run, problem } = useChange()
  if (!me?.can) return null
  const liked = wish ?? made.liked
  const press = async () => {
    setWish(!liked)
    if (!liked) world()?.hail(made.people, 'cheer')
    // The same project on each teammate's card.
    await run('like', () => Promise.all(made.ids.map((id) => api(`/home/projects/${id}/like`, { body: { liked: !liked } }))))
    setWish(null)
  }
  return (
    <>
      <button type="button" className={`${ui.secondary} ${styles.like}`} aria-pressed={liked} onClick={press}>
        <svg viewBox="0 0 11 10" shapeRendering="crispEdges" aria-hidden="true">
          <path d="M2 0h2v1h1v1h1V1h1V0h2v1h1v1h1v3h-1v1H9v1H8v1H7v1H6v1H5V9H4V8H3V7H2V6H1V5H0V2h1V1h1z" />
        </svg>
        {liked ? PROJECT.liked : PROJECT.like}
      </button>
      <Problem>{problem('like')}</Problem>
    </>
  )
}

/** Words for whoever made it: an answer to their newest update, or a post of its own when there's none to answer. */
function Feedback({ made }: { made: Made }) {
  const { cast, me, world, go } = useVerse()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const { run, busy, doing, problem } = useChange()
  if (!me?.can) return <JoinIn />
  if (!open) {
    return (
      <button type="button" className={ui.secondary} onClick={() => setOpen(true)}>
        {PROJECT.give}
      </button>
    )
  }
  const update = newestUpdate(cast, made)
  const send = async () => {
    if (busy || !text.trim()) return
    const done = await run('feedback', async () => {
      if (!update) return (await postAbout(made, text)).id
      await api<VerseReply>(`/home/posts/${update.id}/replies`, { body: { text } })
      return update.id
    })
    if (!done) return
    go({ on: 'post', id: done.value })
    world()?.approach(update ? cast.at.get(update.person)! : made.people[0], 'cheer')
  }
  return (
    <form
      className={styles.inset}
      onKeyDown={(event) => event.key === 'Escape' && (event.stopPropagation(), setOpen(false))}
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      <Words label={PROJECT.label(made.title)} value={text} max={update ? POST_MAX : POST_MAX - PROJECT.about(made.title, '').length} rows={2} onChange={setText} focus onSend={send} />
      <Problem>{problem('feedback')}</Problem>
      <div className={styles.buttons}>
        <button type="submit" className={ui.primary} disabled={busy !== null || !text.trim()}>
          {doing('feedback') ? BOARD.sending : BOARD.send}
        </button>
        <button type="button" className={styles.quiet} onClick={() => setOpen(false)}>
          {BOARD.cancel}
        </button>
      </div>
    </form>
  )
}

/** Open talk about somebody else's project. A server that only ties a post to its author's own project gets the title in the words instead. */
async function postAbout(made: Made, text: string): Promise<VersePost> {
  const post = { kind: 'talk', topics: [], drawing: null }
  try {
    return await api<VersePost>('/home/posts', { body: { ...post, text, project: made.ids[0] } })
  } catch (error) {
    if (!(error instanceof ApiError && error.issues.project)) throw error
    return api<VersePost>('/home/posts', { body: { ...post, text: PROJECT.about(made.title, text), project: null } })
  }
}
