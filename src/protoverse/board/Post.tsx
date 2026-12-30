import { useEffect, useRef, useState } from 'react'
import type { VersePost, VerseReply } from '../../../shared/protoverse'
import ui from '../../components/ui.module.css'
import { BOARD, POST } from '../../content/protoverseBoard'
import { api } from '../../lib/api'
import { CheckIcon } from '../../student/icons'
import styles from '../board.module.css'
import { useVerse } from '../context'
import { DrawingPicture } from '../pictures'
import { useBoard, useChange } from './boardContext'
import { keepReply, readReply } from './kept'
import { helpersOf, REPLY_MAX } from './logic'
import { Body, Face, JoinIn, Missing, Name, Problem, ProjectPicture, Remove, ReportIt, To, When, Words } from './pieces'
import { glad } from './world'

/** All of one post, its answers, and the box to add one. */
export function Post({ id }: { id: number }) {
  const { cast, me, go } = useVerse()
  const { back } = useBoard()
  /** The answer you've just sent, so it can be seen to land. */
  const [landed, setLanded] = useState<number | null>(null)
  const post = cast.posts.find((one) => one.id === id)
  if (!post) return <Missing what="post" />
  const help = post.kind === 'help'
  const mine = me?.id === post.person
  const made = cast.made.find(({ ids }) => post.project !== null && ids.includes(post.project))
  const who = cast.people[cast.at.get(post.person) ?? -1]
  const say = help ? POST.answers : POST.replies
  return (
    <>
      <Body>
        <article className={styles.whole}>
          <header className={styles.by}>
            <Face person={cast.at.get(post.person) ?? -1} />
            <h2>
              <Name id={post.person} />
              {help && !post.solved && <span> {mine ? POST.ask : POST.asks}</span>}
            </h2>
            <When iso={post.at} />
          </header>
          {post.text && (
            <p className={styles.text} data-long={post.text.length > 140 || undefined}>
              {post.text}
            </p>
          )}
          {post.drawing && <DrawingPicture drawing={post.drawing} label={`${BOARD.post.drawing}: ${post.text || who?.name}`} className={styles.drawing} />}
          {made && (
            <div className={styles.projectRow}>
              <ProjectPicture made={made} className={styles.small} />
              <To className={styles.cover} view={{ on: 'project', key: made.key }}>
                {made.title}
              </To>
            </div>
          )}
          {post.solved && (
            <p className={styles.verdict}>
              <CheckIcon />
              {post.helper !== null && cast.at.has(post.helper) ? POST.thanks(me?.id === post.helper ? BOARD.you : cast.people[cast.at.get(post.helper)!].name) : POST.alone}
            </p>
          )}
          {(post.topics.length > 0 || me?.can) && (
            <div className={styles.actions}>
              {post.topics.length > 0 && (
                <ul className={styles.topics} aria-label={POST.about}>
                  {post.topics.map((topic) => (
                    <li key={topic}>
                      <To view={{ on: 'island', by: 'interests', key: topic }}>{topic}</To>
                    </li>
                  ))}
                </ul>
              )}
              {me?.can && (mine ? <Remove what="post" id={post.id} onGone={() => go(back.on === 'world' ? { on: 'forum' } : back)} /> : <ReportIt what="post" id={post.id} name={who?.name ?? ''} />)}
            </div>
          )}
          {me?.can && mine && help && <Solve post={post} />}
        </article>
        <section>
          <h3>{say(post.replies.length)}</h3>
          {post.replies.length ? (
            <ol className={styles.replies}>
              {post.replies.map((reply) => (
                <Reply key={reply.id} reply={reply} post={post} landed={reply.id === landed} />
              ))}
            </ol>
          ) : (
            <p className={styles.soft}>{help ? POST.noAnswers : POST.noReplies}</p>
          )}
        </section>
      </Body>
      <div className={styles.foot}>{me?.can ? <Answer key={post.id} post={post} onSent={setLanded} /> : <JoinIn main label={help ? POST.signIn.help : POST.signIn.other} />}</div>
    </>
  )
}

function Reply({ reply, post, landed }: { reply: VerseReply; post: VersePost; landed: boolean }) {
  const { cast, me } = useVerse()
  const ref = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (landed) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [landed])
  const mine = me?.id === reply.person
  return (
    <li ref={ref} data-landed={landed || undefined}>
      <Face person={cast.at.get(reply.person) ?? -1} />
      <div>
        <p className={styles.meta}>
          <strong>
            <Name id={reply.person} />
          </strong>
          <When iso={reply.at} />
        </p>
        <p className={styles.said}>{reply.text}</p>
        {post.solved && post.helper === reply.person && (
          <p className={styles.meta}>
            <span className={styles.solved}>
              <CheckIcon />
              {POST.helped}
            </span>
          </p>
        )}
        {me?.can && (
          <div className={styles.tucked}>{mine || me.id === post.person ? <Remove what="reply" id={reply.id} /> : <ReportIt what="reply" id={reply.id} name={cast.people[cast.at.get(reply.person) ?? -1]?.name ?? ''} />}</div>
        )}
      </div>
    </li>
  )
}

/** For whoever asked: say it's solved, and thank whoever solved it. */
function Solve({ post }: { post: VersePost }) {
  const { cast, world } = useVerse()
  /** Null until it's first opened, as in Remove. */
  const [open, setOpen] = useState<boolean | null>(null)
  const { run, busy, doing, problem } = useChange()
  const helpers = helpersOf(post).filter((id) => cast.at.has(id))
  const mark = async (solved: boolean, helper: number | null) => {
    if (!(await run('solve', () => api(`/home/posts/${post.id}/solved`, { body: { solved, helper } })))) return
    setOpen(false)
    if (!solved) return
    if (helper === null) world()?.react('cheer')
    else glad(world(), cast.at.get(helper) ?? -1)
  }
  if (post.solved) {
    return (
      <>
        <button type="button" className={styles.quiet} autoFocus={open === false} disabled={busy !== null} onClick={() => mark(false, null)}>
          {POST.unsolve}
        </button>
        <Problem>{problem('solve')}</Problem>
      </>
    )
  }
  if (!open) {
    return (
      <>
        <button type="button" className={ui.secondary} autoFocus={open === false} disabled={busy !== null} onClick={() => (helpers.length ? setOpen(true) : mark(true, null))}>
          {doing('solve') ? POST.saving : POST.solve}
        </button>
        <Problem>{problem('solve')}</Problem>
      </>
    )
  }
  return (
    <div className={styles.inset} role="group" aria-label={POST.who} onKeyDown={(event) => event.key === 'Escape' && (event.stopPropagation(), setOpen(false))}>
      <p>{POST.who}</p>
      <ul className={styles.helpers}>
        {helpers.map((id, order) => (
          <li key={id}>
            <button type="button" autoFocus={order === 0} disabled={busy !== null} onClick={() => mark(true, id)}>
              <Face person={cast.at.get(id)!} />
              {cast.people[cast.at.get(id)!].name}
            </button>
          </li>
        ))}
      </ul>
      <div className={styles.buttons}>
        <button type="button" className={styles.quiet} disabled={busy !== null} onClick={() => mark(true, null)}>
          {POST.nobody}
        </button>
        <button type="button" className={styles.quiet} onClick={() => setOpen(false)}>
          {BOARD.cancel}
        </button>
      </div>
      <Problem>{problem('solve')}</Problem>
    </div>
  )
}

/** The box at the foot of a post. What's typed stays until it's sent. */
function Answer({ post, onSent }: { post: VersePost; onSent: (reply: number) => void }) {
  const { cast, me, world } = useVerse()
  const { intent, viewKey } = useBoard()
  const [text, setText] = useState(() => readReply(post.id))
  const [empty, setEmpty] = useState(false)
  const { run, busy, doing, problem } = useChange()
  const box = useRef<HTMLFormElement>(null)
  const type = (next: string) => {
    setText(next)
    setEmpty(false)
    keepReply(post.id, next)
  }
  const send = async () => {
    if (busy) return
    if (!text.trim()) return setEmpty(true)
    const done = await run('reply', () => api<VerseReply>(`/home/posts/${post.id}/replies`, { body: { text } }))
    if (!done) return
    type('')
    // The button went quiet while it sent, which drops the keyboard's place.
    box.current?.querySelector('textarea')?.focus({ preventScroll: true })
    onSent(done.value.id)
    // They walk over to whoever it's for, who's glad of it.
    if (me?.id !== post.person) world()?.approach(cast.at.get(post.person) ?? -1, 'cheer')
  }
  return (
    <form
      ref={box}
      className={styles.answer}
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      <Words label={post.kind === 'help' && me?.id !== post.person ? POST.answer : POST.reply} value={text} max={REPLY_MAX} onChange={type} issue={empty ? POST.empty : null} focus={intent?.to === viewKey && me?.id !== post.person} onSend={send} />
      <button type="submit" className={ui.primary} disabled={busy !== null}>
        {doing('reply') ? BOARD.sending : BOARD.send}
      </button>
      <Problem>{problem('reply')}</Problem>
    </form>
  )
}
