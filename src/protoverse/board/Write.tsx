import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLoaderData } from 'react-router'
import { DOMAINS } from '../../../shared/match'
import type { PostInput, PostKind, Verse, VersePost } from '../../../shared/protoverse'
import ui from '../../components/ui.module.css'
import { WRITING } from '../../content/protoverseBoard'
import { PROFILE_PATH } from '../../content/studentHome'
import { api, ApiError } from '../../lib/api'
import styles from '../board.module.css'
import { knowing } from '../cast'
import { useVerse } from '../context'
import { useChange } from './boardContext'
import { Easel } from './Easel'
import { type Draft, keepDraft, readDraft } from './kept'
import { POST_MAX, TOPICS_MAX } from './logic'
import { Body, Face, JoinIn, Picks, Problem, Words } from './pieces'
import { ProjectPicture } from '../pictures'
import { hands, shown } from './world'

const KINDS = Object.keys(WRITING.kinds) as PostKind[]
const either = new Intl.ListFormat('en', { type: 'disjunction' })
type Issues = Partial<Record<'text' | 'project' | 'topics' | 'drawing', string>>

/** A new post: what kind first, and then only what that kind needs. */
export function Write({ topic }: { topic?: string }) {
  const { me } = useVerse()
  if (me?.can) return <Composer topic={topic} />
  return (
    <Body className={styles.missing}>
      <h2>{WRITING.title}</h2>
      <p>{WRITING.signIn}</p>
      <JoinIn main />
    </Body>
  )
}

function Composer({ topic }: { topic?: string }) {
  const { cast, me, world, go } = useVerse()
  // An update names the project on your own card, and a cast only knows whose teams have it.
  const own = useLoaderData<Verse>().projects.filter(({ person }) => person === me?.id)
  const latest = useRef(cast)
  useEffect(() => {
    latest.current = cast
  }, [cast])
  const [draft, setDraft] = useState<Draft>(() => {
    const saved = readDraft()
    const about = topic && (DOMAINS as readonly string[]).includes(topic) ? topic : null
    // Asking from a place is a question about it, whatever was being written before.
    return about ? { ...saved, kind: 'help', topics: saved.topics.includes(about) ? saved.topics : [about, ...saved.topics].slice(0, TOPICS_MAX) } : saved
  })
  const [issues, setIssues] = useState<Issues>({})
  const { run, busy, doing, problem } = useChange()
  const { kind, text, topics, drawing } = draft
  const change = (next: Partial<Draft>) => {
    const all = { ...draft, ...next }
    setDraft(all)
    keepDraft(all)
    setIssues((was) => Object.fromEntries(Object.entries(was).filter(([field]) => !(field in next))))
  }
  // With only one there's nothing to pick.
  const project = own.find(({ id }) => id === draft.project)?.id ?? (own.length === 1 ? own[0].id : null)
  const reached = kind === 'help' ? knowing(cast, topics) : []

  // You're who's writing, so it's you the world looks at, thinking about it.
  useEffect(() => {
    const at = latest.current.mine
    world()?.hold(at)
    world()?.crowd.cue(at, 'think', 0.4)
  }, [world])

  // They put a hand up as you pick what it's about, so you see who you're asking.
  const asking = kind === 'help' ? topics.join() : ''
  useEffect(() => {
    if (!asking) return
    const soon = window.setTimeout(() => hands(world(), knowing(latest.current, asking.split(','))), 250)
    return () => window.clearTimeout(soon)
  }, [asking, world])

  const form = useRef<HTMLFormElement>(null)
  /** Say what's wrong beside each thing, and put the keyboard in the first of them once it's marked. */
  const wrong = (found: Issues) => {
    setIssues(found)
    if (Object.keys(found).length) window.setTimeout(() => form.current?.querySelector<HTMLElement>('textarea[aria-invalid], [data-issue] :is(input, canvas)')?.focus(), 50)
  }
  const post = async (event?: FormEvent) => {
    event?.preventDefault()
    if (busy || !kind || !me) return
    const missing: Issues = {
      ...(kind !== 'drawing' && !text.trim() && { text: WRITING.needs.text }),
      ...(kind === 'drawing' && !drawing && { drawing: WRITING.needs.drawing }),
      ...(kind === 'update' && project === null && { project: WRITING.needs.project }),
      ...(kind === 'help' && !topics.length && { topics: WRITING.needs.topics }),
    }
    wrong(missing)
    if (Object.keys(missing).length) return
    const body: PostInput = { kind, text, project: kind === 'update' ? project : null, topics: kind === 'help' ? (topics as PostInput['topics']) : [], drawing: kind === 'drawing' ? drawing : null }
    const done = await run('post', async () => {
      try {
        return await api<VersePost>('/home/posts', { body })
      } catch (error) {
        if (error instanceof ApiError) wrong(error.issues)
        throw error
      }
    })
    if (!done) return
    keepDraft(null)
    go({ on: 'post', id: done.value.id })
    const crowd = world()
    if (kind === 'help') {
      crowd?.crowd.cue(cast.mine, 'beckon', 0.2)
      hands(crowd, reached)
    } else shown(crowd, kind === 'talk' ? 'wave' : 'present')
  }

  const inWords = Object.values(issues).length ? null : problem('post')
  const nothing = kind === 'update' && own.length === 0
  return (
    <form ref={form} className={styles.composer} data-kind={kind ?? undefined} onSubmit={post} noValidate>
      <Body>
        <h2>{WRITING.title}</h2>
        <Picks legend={WRITING.kind} hidden name="kind" className={styles.kinds} choices={KINDS.map((value) => ({ value, label: WRITING.kinds[value] }))} picked={kind ? [kind] : []} onPick={([picked]) => change({ kind: picked })} />
        {kind === 'update' &&
          (nothing ? (
            <div className={styles.empty}>
              <p>{WRITING.noProjects}</p>
              <Link className={ui.primary} to={PROFILE_PATH}>
                {WRITING.toProfile}
              </Link>
            </div>
          ) : (
            <Picks
              legend={WRITING.project}
              name="project"
              className={styles.ownProjects}
              issue={issues.project}
              choices={own.map(({ id, title }) => ({
                value: String(id),
                label: (
                  <>
                    <ProjectPicture made={cast.made.find(({ ids }) => ids.includes(id))!} className={styles.small} />
                    <span>{title}</span>
                  </>
                ),
              }))}
              picked={project === null ? [] : [String(project)]}
              onPick={([picked]) => change({ project: Number(picked) })}
            />
          ))}
        {kind === 'drawing' && <Easel drawing={drawing} issue={issues.drawing} onChange={(next) => change({ drawing: next })} />}
        {kind && kind !== 'drawing' && !nothing && <Words key={kind} label={WRITING.text[kind]} value={text} max={POST_MAX} rows={3} onChange={(next) => change({ text: next })} issue={issues.text} onSend={post} />}
        {kind === 'help' && (
          <Picks legend={WRITING.topics} name="topics" max={TOPICS_MAX} choices={DOMAINS.map((value) => ({ value, label: value }))} picked={topics as (typeof DOMAINS)[number][]} onPick={(picked) => change({ topics: picked })} issue={issues.topics} />
        )}
      </Body>
      {kind && !nothing && (
        <div className={styles.foot}>
          {kind === 'help' && reached.length > 0 && (
            <span className={styles.reach} aria-hidden="true">
              {reached.slice(0, 7).map((person) => (
                <Face key={person} person={person} />
              ))}
            </span>
          )}
          {kind === 'drawing' && <Words label={WRITING.text.drawing} value={text} max={POST_MAX} onChange={(next) => change({ text: next })} issue={issues.text} onSend={post} />}
          <button type="submit" className={ui.primary} disabled={busy !== null}>
            {doing('post') ? WRITING.posting : WRITING.post[kind]}
          </button>
          {kind === 'help' && (
            <p className={styles.reached} role="status">
              {topics.length > 0 && WRITING.reaches(reached.length, either.format(topics))}
            </p>
          )}
          <Problem>{inWords}</Problem>
        </div>
      )}
    </form>
  )
}
