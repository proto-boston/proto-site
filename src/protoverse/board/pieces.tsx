// Small pieces the board's views share.

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { LIMITS, REPORT_REASONS, type ReportReason } from '../../../shared/match'
import type { VersePost } from '../../../shared/protoverse'
import ui from '../../components/ui.module.css'
import { BOARD, GONE, LIST, POST, REPORTING } from '../../content/protoverseBoard'
import { COUNT, PROFILE_PATH } from '../../content/studentHome'
import { api } from '../../lib/api'
import { signInHref } from '../../student/data'
import { CheckIcon } from '../../student/icons'
import styles from '../board.module.css'
import type { Made } from '../cast'
import { useVerse } from '../context'
import { DrawingPicture, TilePicture } from '../pictures'
import type { View } from '../view'
import { type Intent, type Some, useBoard, useChange, useLook } from './boardContext'
import { exactly, keyOf, whenOf } from './logic'
import { PORTRAIT, portrait } from './portrait'

/** A way to something else the board can show. `mean` is what to have ready when it opens. */
export function To({ view, mean, className, children, label }: { view: View; mean?: Omit<Intent, 'to'>; className?: string; children: ReactNode; label?: string }) {
  const { href } = useVerse()
  const board = useBoard()
  return (
    <Link className={className} to={href(view)} aria-label={label} onClick={() => board.mean(mean ? { to: keyOf(view), ...mean } : null)}>
      {children}
    </Link>
  )
}

/** The scrolling part of a view. Coming back to one puts it where it was. */
export function Body({ children, className }: { children: ReactNode; className?: string }) {
  const { kept, viewKey, returned } = useBoard()
  const ref = useRef<HTMLDivElement>(null)
  const key = `${viewKey} scroll`
  useLayoutEffect(() => {
    if (returned) ref.current!.scrollTop = Number(kept.get(key) ?? 0)
  }, [kept, key, returned])
  return (
    <div ref={ref} className={`${styles.body} ${className ?? ''}`} onScroll={(event) => event.target === event.currentTarget && kept.set(key, event.currentTarget.scrollTop)}>
      {children}
    </div>
  )
}

/** Someone's face, `scale` real pixels to a square. Their name is always beside it. */
export function Face({ person, scale = 2 }: { person: number; scale?: number }) {
  const { cast } = useVerse()
  const them = cast.people[person]
  const ref = useRef<HTMLCanvasElement>(null)
  const cells = useMemo(() => (them ? portrait({ id: them.id, look: them.look }) : []), [them])
  useEffect(() => {
    const context = ref.current?.getContext('2d')
    if (!context) return
    context.clearRect(0, 0, PORTRAIT, PORTRAIT)
    for (const [at, color] of cells.entries()) {
      if (!color) continue
      context.fillStyle = color
      context.fillRect(at % PORTRAIT, Math.floor(at / PORTRAIT), 1, 1)
    }
  }, [cells])
  return <canvas ref={ref} className={styles.face} width={PORTRAIT} height={PORTRAIT} style={{ width: PORTRAIT * scale, height: PORTRAIT * scale }} aria-hidden="true" />
}

export function When({ iso }: { iso: string }) {
  const { now } = useBoard()
  return (
    <time dateTime={iso} title={exactly(iso)}>
      {whenOf(iso, now)}
    </time>
  )
}

/** A person's name, going to them. */
export function Name({ id, className }: { id: number; className?: string }) {
  const { cast, me } = useVerse()
  const them = cast.people[cast.at.get(id) ?? -1]
  if (!them) return <span className={className}>{BOARD.someone}</span>
  return (
    <To className={className} view={{ on: 'person', id }}>
      {me?.id === id ? BOARD.you : them.name}
    </To>
  )
}

/** Whether a question has been answered, or how many have replied to anything else. */
export function State({ post }: { post: VersePost }) {
  const count = post.replies.length
  if (post.solved) {
    return (
      <span className={styles.solved}>
        <CheckIcon />
        {LIST.solved}
      </span>
    )
  }
  if (post.kind === 'help') return count ? <span>{LIST.answers(count)}</span> : <span className={styles.waiting}>{LIST.unanswered}</span>
  return count ? <span>{LIST.replies(count)}</span> : null
}

/** One post in a list. The whole row opens it. Without `by` or `of`, whoever wrote it or what it's about has been said already. */
export function PostRow({ post, by = true, of = true }: { post: VersePost; by?: boolean; of?: boolean }) {
  const { cast, me } = useVerse()
  const look = useLook()
  const at = cast.at.get(post.person) ?? -1
  const made = !of ? undefined : cast.made.find(({ ids }) => post.project !== null && ids.includes(post.project))
  return (
    <li className={styles.post} data-by={by || undefined} {...look(post.person)}>
      {by && <Face person={at} />}
      <div>
        <p className={styles.meta}>
          {by && <strong>{me?.id === post.person ? BOARD.you : cast.people[at]?.name}</strong>}
          <When iso={post.at} />
        </p>
        <To className={`${styles.cover} ${styles.said}`} view={{ on: 'post', id: post.id }}>
          {post.text || (post.kind === 'drawing' ? BOARD.post.drawing : '')}
        </To>
        {post.drawing && <DrawingPicture drawing={post.drawing} label={BOARD.post.drawing} className={styles.thumb} />}
        {(made || post.kind === 'help' || post.replies.length > 0) && (
          <p className={styles.under}>
            {made && <span className={styles.of}>{made.title}</span>}
            {post.kind === 'help' && !post.solved && <span className={styles.of}>{post.topics.join(', ')}</span>}
            <State post={post} />
          </p>
        )}
      </div>
    </li>
  )
}

/** A project's own picture where it has one, and its tile where it hasn't or the picture won't load. */
export function ProjectPicture({ made, className }: { made: Made; className?: string }) {
  const [gone, setGone] = useState<string | null>(null)
  if (made.picture && gone !== made.picture) return <img className={className} src={made.picture} alt="" onError={() => setGone(made.picture)} />
  return <TilePicture made={made} className={className} />
}

export function ProjectRow({ made }: { made: Made }) {
  return (
    <li className={styles.projectRow}>
      <ProjectPicture made={made} className={styles.small} />
      <To className={styles.cover} view={{ on: 'project', key: made.key }}>
        {made.title}
      </To>
    </li>
  )
}

/** The rest of a long list, a few at a time. */
export function More({ of: { left, next, show } }: { of: Pick<Some<unknown>, 'left' | 'next' | 'show'> }) {
  return left > 0 ? (
    <button type="button" className={styles.quiet} onClick={show}>
      {BOARD.more(Math.min(left, next))}
    </button>
  ) : null
}

/** What stands where someone would take part, when they can't yet: signing in, and back here after, or finishing their profile. */
export function JoinIn({ label = BOARD.signIn, main }: { label?: string; main?: boolean }) {
  const { me, href, view } = useVerse()
  const look = main ? ui.primary : ui.secondary
  if (me?.stopped) return <p className={styles.quietly}>{BOARD.stopped}</p>
  if (me && !me.can) {
    return (
      <Link className={look} to={PROFILE_PATH}>
        {BOARD.finish}
      </Link>
    )
  }
  return (
    <a className={look} href={signInHref(href(view))}>
      {label}
    </a>
  )
}

export function Problem({ children }: { children: ReactNode }) {
  return children ? (
    <p className={styles.problem} role="alert">
      {children}
    </p>
  ) : null
}

/** What the address asked for isn't there. */
export function Missing({ what }: { what: 'post' | 'person' | 'project' | 'island' | 'hackathon' }) {
  const { me } = useVerse()
  const [title, why] = GONE[what]
  return (
    <Body className={styles.missing}>
      <h2>{title}</h2>
      <p>{why}</p>
      <div className={styles.buttons}>
        {/* A visitor may only be missing it because they're a visitor. */}
        {!me && (what === 'person' || what === 'hackathon') && <JoinIn main />}
        <To className={ui.secondary} view={{ on: 'forum' }}>
          {GONE.toForum}
        </To>
      </div>
    </Body>
  )
}

/** Words to write, as tall as what's in it. The count shows once there's little room left. */
export function Words({ label, value, max, onChange, rows = 1, issue, hidden, focus, onSend }: { label: string; value: string; max: number; onChange: (value: string) => void; rows?: number; issue?: string | null; hidden?: boolean; focus?: boolean; onSend?: () => void }) {
  const id = useId()
  const near = value.length >= max * 0.8
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (!focus) return
    ref.current?.focus({ preventScroll: true })
    // All of what it belongs to, its button included.
    ref.current?.form?.scrollIntoView({ block: 'nearest' })
  }, [focus])
  return (
    <div className={styles.words}>
      <label htmlFor={id} className={hidden ? ui.srOnly : undefined}>
        {label}
      </label>
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        maxLength={max}
        value={value}
        placeholder={hidden ? label : undefined}
        aria-invalid={issue ? true : undefined}
        aria-describedby={issue ? `${id}-issue` : near ? `${id}-count` : undefined}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (!onSend || event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return
          event.preventDefault()
          onSend()
        }}
      />
      {near && (
        <span id={`${id}-count`} className={styles.count} data-near={value.length >= max * 0.9 || undefined}>
          <span aria-hidden="true">
            {value.length}/{max}
          </span>
          <span className={ui.srOnly}>{COUNT(value.length, max)}</span>
        </span>
      )}
      {issue && (
        <p id={`${id}-issue`} className={styles.problem} role="alert">
          {issue}
        </p>
      )}
    </div>
  )
}

/** A few things to pick, one or several. Real radios and checkboxes under the look. */
export function Picks<T extends string>({ legend, name, choices, picked, max, onPick, className, issue, hidden, focus }: { legend: string; name: string; choices: readonly { value: T; label: ReactNode }[]; picked: readonly T[]; max?: number; onPick: (picked: T[]) => void; className?: string; issue?: string | null; hidden?: boolean; focus?: boolean }) {
  const id = useId()
  return (
    <fieldset className={styles.picks} data-issue={issue ? true : undefined} aria-describedby={issue ? id : undefined}>
      <legend className={hidden ? ui.srOnly : undefined}>{legend}</legend>
      <div className={className ?? styles.chips}>
        {choices.map(({ value, label }, order) => {
          const on = picked.includes(value)
          return (
            <label key={value}>
              <input
                className={ui.srOnly}
                type={max === undefined ? 'radio' : 'checkbox'}
                name={name}
                value={value}
                autoFocus={focus && order === 0}
                checked={on}
                disabled={max !== undefined && !on && picked.length >= max}
                onChange={() => onPick(max === undefined ? [value] : on ? picked.filter((one) => one !== value) : [...picked, value])}
              />
              {label}
            </label>
          )
        })}
      </div>
      {issue && (
        <p id={id} className={styles.problem} role="alert">
          {issue}
        </p>
      )}
    </fieldset>
  )
}

/** Escape closes what's open inside the board before it closes the board. */
const closes = (close: () => void) => (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return
  event.stopPropagation()
  close()
}

/** Your own post or reply: take it down, once you've said so twice. */
export function Remove({ what, id, onGone }: { what: 'post' | 'reply'; id: number; onGone?: () => void }) {
  /** Null until it's first opened, so the button only takes the keyboard back when it's been closed again. */
  const [open, setOpen] = useState<boolean | null>(null)
  const { run, busy, problem } = useChange()
  const name = `remove-${what}-${id}`
  if (!open) {
    return (
      <button type="button" className={styles.quiet} autoFocus={open === false} onClick={() => setOpen(true)}>
        {POST.remove}
      </button>
    )
  }
  return (
    <div className={styles.confirm} role="group" aria-label={POST.sure[what]} onKeyDown={closes(() => setOpen(false))}>
      <p>{POST.sure[what]}</p>
      <button
        type="button"
        className={ui.secondary}
        disabled={busy !== null}
        onClick={() =>
          run(name, async () => {
            await api(`/home/${what === 'post' ? 'posts' : 'replies'}/${id}`, { method: 'DELETE' })
            // Gone from here before it's gone from the list, so nobody sees "this post is gone" about their own.
            onGone?.()
          })
        }
      >
        {busy === name ? POST.removing : POST.remove}
      </button>
      <button type="button" className={styles.quiet} autoFocus onClick={() => setOpen(false)}>
        {POST.keep}
      </button>
      <Problem>{problem(name)}</Problem>
    </div>
  )
}

/** Somebody else's: tell Proto something's wrong with it. They're never told who did. */
export function ReportIt({ what, id, name: by }: { what: 'post' | 'reply'; id: number; name: string }) {
  const [stage, setStage] = useState<'new' | 'closed' | 'open' | 'sent'>('new')
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [note, setNote] = useState('')
  const { run, busy, problem } = useChange()
  const name = `report-${what}-${id}`
  if (stage === 'sent') {
    return (
      <p className={styles.done} role="status">
        {REPORTING.sent}
      </p>
    )
  }
  if (stage !== 'open') {
    return (
      <button type="button" className={styles.quiet} autoFocus={stage === 'closed'} onClick={() => setStage('open')}>
        {REPORTING.open}
        <span className={ui.srOnly}>{REPORTING.of(by)}</span>
      </button>
    )
  }
  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (reason && (await run(name, () => api(`/home/${what === 'post' ? 'posts' : 'replies'}/${id}/report`, { body: { reason, note } })))) setStage('sent')
  }
  return (
    <form className={styles.inset} onSubmit={send} onKeyDown={closes(() => setStage('closed'))}>
      <Picks focus legend={REPORTING.why} name={name} className={styles.lines} choices={REPORT_REASONS.map((value) => ({ value, label: REPORTING.reasons[value] }))} picked={reason ? [reason] : []} onPick={([picked]) => setReason(picked)} />
      <Words label={REPORTING.note} value={note} max={LIMITS.report} onChange={setNote} />
      <Problem>{problem(name)}</Problem>
      <div className={styles.buttons}>
        <button type="submit" className={ui.secondary} disabled={!reason || busy !== null}>
          {busy === name ? REPORTING.sending : REPORTING.send}
        </button>
        <button type="button" className={styles.quiet} onClick={() => setStage('closed')}>
          {BOARD.cancel}
        </button>
      </div>
    </form>
  )
}
