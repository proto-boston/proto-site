import { useEffect, useRef, useState } from 'react'
import type { Project, Student } from '../../shared/home'
import { LIMITS, MAX_PROJECTS } from '../../shared/match'
import { Field, Form } from '../components/Form'
import ui from '../components/ui.module.css'
import { ACT_ERROR, DEVPOST, DROP, PROJECTS } from '../content/studentHome'
import { api, ApiError } from '../lib/api'
import { Cover } from './Cover'
import { useAct } from './data'
import { DevpostIcon, GitHubIcon, LinkIcon } from './icons'
import { Problem } from './parts'
import { drawn, saveProject } from './photo'
import { PictureDrop } from './PictureDrop'
import look from './projects.module.css'
import { Sheet } from './Sheet'
import styles from './student.module.css'

const siteOf = (link: string) => new URL(link).hostname.replace(/^www\./, '')

const SITES: Record<string, typeof LinkIcon> = { 'github.com': GitHubIcon, 'devpost.com': DevpostIcon }

/** A project's picture, its name and whose site it's on. Without a picture it gets a small city of its own, made from its name. */
function Inside({ project, note }: { project: Project; note?: string }) {
  const site = project.link && siteOf(project.link)
  const Icon = SITES[site] ?? LinkIcon
  return (
    <>
      <Cover kind="Hackathon" of={project.title} photo={project.picture || null} />
      <span className={look.words}>
        <span className={look.title}>{project.title}</span>
        {note ? (
          <span className={styles.waiting}>{note}</span>
        ) : (
          site && (
            <span className={look.site}>
              <Icon />
              <span>{site}</span>
            </span>
          )
        )}
      </span>
    </>
  )
}

/** What someone's made, on their card: each one opens where it lives. */
export const ProjectList = ({ projects }: { projects: readonly Project[] }) => (
  <ul className={look.projects} role="list">
    {projects.map((project) => (
      <li key={project.id}>
        {project.link ? (
          <a className={look.project} href={project.link} target="_blank" rel="noopener noreferrer nofollow">
            <Inside project={project} />
            <span className={ui.srOnly}> (opens in a new tab)</span>
          </a>
        ) : (
          <div className={look.project}>
            <Inside project={project} />
          </div>
        )}
      </li>
    ))}
  </ul>
)

/** Yours, on the form: each to change or take down, and a button for the next. `onOpen` null adds one. */
export function ProjectsField({ projects, onOpen }: { projects: readonly Project[]; onOpen: (project: Project | null) => void }) {
  const { act, busy, error } = useAct()
  const full = projects.length >= MAX_PROJECTS
  return (
    <div className={look.field}>
      {projects.length > 0 && (
        <ul className={look.projects} role="list">
          {projects.map((project) => (
            <li key={project.id}>
              <div className={look.project}>
                <Inside project={project} note={project.hidden && PROJECTS.hidden} />
              </div>
              <div className={look.change}>
                <button type="button" className={styles.quiet} onClick={() => onOpen(project)}>
                  {PROJECTS.edit}
                  <span className={ui.srOnly}> {project.title}</span>
                </button>
                <button type="button" className={styles.quiet} disabled={busy !== null} onClick={() => void act('remove', () => api(`/home/projects/${project.id}`, { method: 'DELETE' }))}>
                  {PROJECTS.remove}
                  <span className={ui.srOnly}> {project.title}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className={look.add}>
        <button type="button" className={ui.secondary} disabled={full} onClick={() => onOpen(null)}>
          {PROJECTS.add}
        </button>
        <span className={ui.small}>{PROJECTS.count(projects.length, MAX_PROJECTS)}</span>
      </div>
      <Problem>{error}</Problem>
    </div>
  )
}

/**
 * Your Devpost: its address, or what connecting it brought. Its projects that aren't on your card yet are
 * listed to put there. The profile's own button connects a new one too, so nobody has to press both.
 */
export function DevpostField({ me }: { me: Student }) {
  const input = useRef<HTMLInputElement>(null)
  const { act, busy, error } = useAct()
  const connect = (devpost: string) => void act(devpost ? 'connect' : 'disconnect', () => api('/home/devpost', { method: 'PUT', body: { devpost } }))
  if (!me.devpost) {
    return (
      <div className={look.devpost}>
        <div className={styles.reach}>
          <DevpostIcon />
          <Field label={DEVPOST.label}>
            <input
              ref={input}
              className={styles.box}
              name="devpost"
              placeholder={DEVPOST.placeholder}
              maxLength={200}
              autoCapitalize="none"
              spellCheck={false}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                if (event.currentTarget.value.trim()) connect(event.currentTarget.value)
              }}
            />
          </Field>
        </div>
        <button
          type="button"
          className={ui.secondary}
          disabled={busy !== null}
          onClick={() => {
            const typed = input.current?.value.trim()
            if (typed) connect(typed)
            else input.current?.focus()
          }}
        >
          {busy ? DEVPOST.connecting : DEVPOST.connect}
        </button>
        <Problem>{error}</Problem>
      </div>
    )
  }
  const shown = new Set(me.projects.map(({ link }) => link))
  const more = me.devpostProjects.filter(({ url }) => !shown.has(url))
  return (
    <div className={look.field}>
      <div className={look.connected}>
        <DevpostIcon />
        <a className={ui.textLink} href={me.devpost} target="_blank" rel="noopener noreferrer">
          {me.devpost.replace('https://', '')}
          <span className={ui.srOnly}> (opens in a new tab)</span>
        </a>
        <span className={styles.buttons}>
          <button type="button" className={styles.quiet} disabled={busy !== null} onClick={() => connect(me.devpost)}>
            {busy === 'connect' ? DEVPOST.reading : DEVPOST.again}
          </button>
          <button type="button" className={styles.quiet} disabled={busy !== null} onClick={() => connect('')}>
            {DEVPOST.disconnect}
          </button>
        </span>
      </div>
      <p role="status" className={look.note}>
        {!me.devpostRead && busy === null && DEVPOST.shut}
      </p>
      {more.length > 0 && (
        <section className={look.more} aria-labelledby="devpost-more">
          <h3 id="devpost-more" className={styles.legend}>
            {DEVPOST.more}
          </h3>
          <ul role="list">
            {more.map(({ url, title }) => (
              <li key={url}>
                <span>{title}</span>
                <button
                  type="button"
                  className={styles.quiet}
                  disabled={busy !== null || me.projects.length >= MAX_PROJECTS}
                  onClick={() => void act(url, () => api('/home/devpost/feature', { method: 'POST', body: { url } }))}
                >
                  {DEVPOST.feature}
                  <span className={ui.srOnly}> {title}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Problem>{error}</Problem>
    </div>
  )
}

/**
 * One project: its link, which fills in the rest, then its name and a picture if they'd rather have their
 * own. Saved by itself, so it stands outside the profile's form.
 */
export function ProjectDialog({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const { act } = useAct()
  const title = useRef<HTMLInputElement>(null)
  /** The picture just chosen, with an address to show it by until it's saved, or why it won't do. */
  const [chosen, setChosen] = useState<{ picture: Blob; url: string } | null>(null)
  const [wrong, setWrong] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [naming, setNaming] = useState(false)
  const asked = useRef('')

  const choose = async (file: File) => {
    setReading(true)
    setWrong(null)
    try {
      const made = await drawn(file, false)
      setChosen({ picture: made, url: URL.createObjectURL(made) })
    } catch (error) {
      setWrong(error instanceof ApiError ? error.message : ACT_ERROR)
    } finally {
      setReading(false)
    }
  }
  useEffect(() => () => URL.revokeObjectURL(chosen?.url ?? ''), [chosen])

  /** Its name, from the link, if they haven't given it one. Not getting one is fine: they type it. */
  const fillName = async (link: string) => {
    if (!link.trim() || link === asked.current || title.current?.value) return
    asked.current = link
    setNaming(true)
    const found = await api<{ title: string }>(`/home/link?url=${encodeURIComponent(link.trim())}`).catch(() => null)
    setNaming(false)
    if (found && title.current && !title.current.value) title.current.value = found.title
  }

  return (
    <Sheet labelledBy="project-title" className={look.dialog} onClose={onClose}>
      <h2 id="project-title" className={ui.name}>
        {project ? PROJECTS.editing : PROJECTS.adding}
      </h2>
      <Form
        className={styles.form}
        submitLabel={PROJECTS.save}
        pendingLabel={PROJECTS.saving}
        onSubmit={async (values) => {
          await saveProject(project?.id ?? null, { title: values.title, link: values.link }, chosen?.picture ?? null)
          await act('load', () => Promise.resolve())
          onClose()
        }}
      >
        <Field label={PROJECTS.link} wide>
          <input
            className={styles.box}
            name="link"
            defaultValue={project?.link}
            placeholder={PROJECTS.linkPlaceholder}
            maxLength={300}
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            onPaste={(event) => void fillName(event.clipboardData.getData('text'))}
            onBlur={(event) => void fillName(event.currentTarget.value)}
          />
        </Field>
        <Field label={PROJECTS.name} wide>
          <input ref={title} className={styles.box} name="title" defaultValue={project?.title} placeholder={naming ? PROJECTS.naming : undefined} maxLength={LIMITS.title} />
        </Field>
        <div className={styles.photo}>
          <p className={styles.legend}>{PROJECTS.picture}</p>
          <PictureDrop name="file" label={DROP.project} src={chosen?.url ?? (project?.picture || null)} shape="wide" busy={reading} issue={wrong ?? undefined} issueId="project-picture-issue" onFile={(file) => void choose(file)} />
          {wrong && (
            <p id="project-picture-issue" className={styles.error} role="alert">
              {wrong}
            </p>
          )}
        </div>
      </Form>
    </Sheet>
  )
}
