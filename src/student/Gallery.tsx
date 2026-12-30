import { useEffect, useRef, useState, type ReactNode, type SyntheticEvent } from 'react'
import type { Project } from '../../shared/home'
import { LIMITS, MAX_PROJECTS } from '../../shared/match'
import { Field, FieldIssue, Form } from '../components/Form'
import { IconButton } from '../components/IconButton'
import { CloseIcon } from '../components/icons'
import ui from '../components/ui.module.css'
import { ACT_ERROR, DROP, GALLERY, PERSON } from '../content/studentHome'
import { api, ApiError } from '../lib/api'
import { useAct } from './data'
import { GitHubIcon, LinkIcon, PlusIcon } from './icons'
import { Problem } from './parts'
import { drawn, saveProject } from './photo'
import { PictureDrop } from './PictureDrop'
import look from './setup.module.css'
import styles from './student.module.css'

/** A dialog that's open for as long as it's on the page. A press outside it closes it, as Escape does. */
export function Sheet({ labelledBy, className, onClose, children }: { labelledBy: string; className?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])
  // One can open over another, and React hands a close to both.
  const own = (event: SyntheticEvent) => event.target === event.currentTarget
  return (
    <dialog ref={ref} className={`${styles.dialog} ${className ?? ''}`} aria-labelledby={labelledBy} data-lenis-prevent data-fog-ignore onClose={(event) => own(event) && onClose()} onClick={(event) => own(event) && ref.current?.close()}>
      <IconButton className={styles.close} label={PERSON.close} onClick={() => ref.current?.close()}>
        <CloseIcon />
      </IconButton>
      {children}
    </dialog>
  )
}

/** Where a project can be seen, said plainly: whose site it is, then the page on it. */
function ProjectLink({ href }: { href: string }) {
  const { hostname, pathname } = new URL(href)
  const site = hostname.replace(/^www\./, '')
  const page = pathname.replace(/\/$/, '')
  return (
    <a className={look.link} href={href} target="_blank" rel="noopener noreferrer nofollow">
      {site === 'github.com' ? <GitHubIcon /> : <LinkIcon />}
      <span>
        <span>{site}</span>
        {page && <span>{page}</span>}
      </span>
      <span aria-hidden="true">↗</span>
      <span className={ui.srOnly}> (opens in a new tab)</span>
    </a>
  )
}

/**
 * Where a row that slides has got to. It counts by how far one press goes, so with two posts in view
 * of three there are two places to stop, not three. `start` is the post it opens on.
 */
function useSlides(start = 0) {
  const ref = useRef<HTMLUListElement>(null)
  const placed = useRef(false)
  const [{ index, stops }, setAt] = useState({ index: start, stops: 1 })
  const step = (track: HTMLElement) => {
    const [first, second] = track.children as unknown as HTMLElement[]
    return second ? second.offsetLeft - first.offsetLeft : track.clientWidth
  }
  const measure = () => {
    const track = ref.current
    if (!track?.clientWidth) return
    const most = track.scrollWidth - track.clientWidth
    const last = most > 2 ? Math.max(1, Math.ceil(most / step(track) - 0.05)) : 0
    setAt({ index: track.scrollLeft >= most - 2 ? last : Math.min(last, Math.round(track.scrollLeft / step(track))), stops: last + 1 })
  }
  useEffect(() => {
    const track = ref.current
    if (!track) return
    // In a dialog it has no size until that's open.
    const sized = new ResizeObserver(() => {
      if (!placed.current && track.clientWidth) {
        placed.current = true
        track.scrollTo({ left: step(track) * start, behavior: 'instant' })
      }
      measure()
    })
    sized.observe(track)
    return () => sized.disconnect()
  }, [start])
  const go = (to: number) => {
    const track = ref.current
    if (track) track.scrollTo({ left: step(track) * to })
  }
  return { ref, index, stops, measure, go }
}

/** The arrows at a carousel's edges and the dots under it. One with nowhere to slide has neither. */
function Slider({ slides: { index, stops, go }, children }: { slides: Pick<ReturnType<typeof useSlides>, 'index' | 'stops' | 'go'>; children: ReactNode }) {
  const arrow = (to: number, label: string, path: string) => (
    // Not disabled at an end: that would drop the focus of whoever just pressed it.
    <button type="button" className={look.arrow} aria-label={label} title={label} aria-disabled={to < 0 || to >= stops} onClick={() => to >= 0 && to < stops && go(to)}>
      <svg viewBox="0 0 12 12" aria-hidden="true">
        <path d={path} />
      </svg>
    </button>
  )
  return (
    <div className={look.slider}>
      {children}
      {stops > 1 && (
        <>
          {arrow(index - 1, GALLERY.previous, 'M7.5 2.5 4 6l3.5 3.5')}
          {arrow(index + 1, GALLERY.next, 'M4.5 2.5 8 6 4.5 9.5')}
          <div className={look.dots} aria-hidden="true">
            {Array.from({ length: stops }, (_, dot) => (
              <span key={dot} data-on={dot === index || undefined} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

/** One post, opened: its whole picture, a caption, and where to see it. It slides on to the others. */
function Posts({ projects, name, start, onClose }: { projects: readonly Project[]; name: string; start: number; onClose: () => void }) {
  const { ref, measure, ...slides } = useSlides(start)
  const { title, link } = projects[Math.min(slides.index, projects.length - 1)]
  return (
    <Sheet labelledBy="post-caption" className={look.post} onClose={onClose}>
      <Slider slides={slides}>
        <ul ref={ref} className={look.pictures} role="list" onScroll={measure}>
          {projects.map((project) => (
            <li key={project.id}>
              <img src={project.picture} alt="" />
            </li>
          ))}
        </ul>
      </Slider>
      <div className={look.caption}>
        <h2 id="post-caption" aria-live="polite">
          <strong>{name}</strong> {title}
        </h2>
        {link && <ProjectLink href={link} />}
      </div>
    </Sheet>
  )
}

/** What someone has made, as posts in a row that slides. Pressing one opens it. */
export function GalleryStrip({ projects, name }: { projects: readonly Project[]; name: string }) {
  const [open, setOpen] = useState<number | null>(null)
  const { ref, measure, ...slides } = useSlides()
  return (
    <>
      <Slider slides={slides}>
        <ul ref={ref} className={look.strip} role="list" onScroll={measure}>
          {projects.map((project, index) => (
            <li key={project.id}>
              <button type="button" onClick={() => setOpen(index)}>
                <img src={project.picture} alt="" loading="lazy" />
                <span>{project.title}</span>
              </button>
            </li>
          ))}
        </ul>
      </Slider>
      {open !== null && <Posts projects={projects} name={name} start={open} onClose={() => setOpen(null)} />}
    </>
  )
}

/** Your projects on the form: what's there, to change or take down, and a place for the next. `onOpen` null adds one. */
export function GalleryField({ projects, onOpen }: { projects: readonly Project[]; onOpen: (project: Project | null) => void }) {
  const { act, busy, error } = useAct()
  return (
    <div className={look.gallery}>
      <p>{GALLERY.lede}</p>
      <ul role="list">
        {projects.map((project) => (
          <li key={project.id}>
            {project.hidden ? <p className={styles.waiting}>{GALLERY.hidden}</p> : <img src={project.picture} alt="" />}
            <p>{project.title}</p>
            <div className={styles.buttons}>
              <button type="button" className={styles.quiet} onClick={() => onOpen(project)}>
                {GALLERY.edit}
                <span className={ui.srOnly}> {project.title}</span>
              </button>
              <button type="button" className={styles.quiet} disabled={busy !== null} onClick={() => void act('remove', () => api(`/home/projects/${project.id}`, { method: 'DELETE' }))}>
                {GALLERY.remove}
                <span className={ui.srOnly}> {project.title}</span>
              </button>
            </div>
          </li>
        ))}
        {projects.length < MAX_PROJECTS && (
          <li>
            <button type="button" className={look.addProject} onClick={() => onOpen(null)}>
              <PlusIcon />
              {GALLERY.add}
              <span className={ui.small}>
                <span aria-hidden="true">
                  {projects.length}/{MAX_PROJECTS}
                </span>
                <span className={ui.srOnly}>{GALLERY.count(projects.length, MAX_PROJECTS)}</span>
              </span>
            </button>
          </li>
        )}
      </ul>
      <Problem>{error}</Problem>
    </div>
  )
}

/** One project: its picture, what it is, and where to see it. Saved by itself, so it stands outside the profile's form. */
export function ProjectDialog({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const { act } = useAct()
  /** The picture just chosen, with an address to show it by until it's saved, or why it won't do. */
  const [chosen, setChosen] = useState<{ picture: Blob; url: string } | null>(null)
  const [wrong, setWrong] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const picture = chosen?.picture ?? null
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
  return (
    <Sheet labelledBy="project-title" className={look.projectForm} onClose={onClose}>
      <h2 id="project-title" className={ui.name}>
        {project ? GALLERY.editing : GALLERY.adding}
      </h2>
      <Form
        className={styles.form}
        submitLabel={GALLERY.save}
        pendingLabel={GALLERY.saving}
        onSubmit={async ({ title, link }) => {
          if (!picture && !project) throw new ApiError(400, { error: 'Add a picture of it.', issues: { file: 'Add a picture of it', ...(!title.trim() && { title: 'Required' }) } })
          await saveProject(project?.id ?? null, { title, link }, picture)
          await act('load', () => Promise.resolve())
          onClose()
        }}
      >
        <FieldIssue name="file">
          {(missing, issueId) => {
            const issue = wrong ?? (picture ? undefined : missing)
            return (
              <div className={styles.photo}>
                <p className={styles.legend}>{GALLERY.picture}</p>
                <PictureDrop name="file" label={DROP.project} src={chosen?.url ?? project?.picture ?? null} shape="wide" busy={reading} issue={issue} issueId={issueId} onFile={(file) => void choose(file)} />
                {issue && (
                  <p id={issueId} className={styles.error} role="alert">
                    {issue}
                  </p>
                )}
              </div>
            )
          }}
        </FieldIssue>
        <Field label={GALLERY.name} wide>
          <input className={styles.box} name="title" defaultValue={project?.title} maxLength={LIMITS.title} />
        </Field>
        <Field label={GALLERY.link} wide>
          <input className={styles.box} name="link" defaultValue={project?.link} maxLength={300} inputMode="url" autoCapitalize="none" spellCheck={false} />
        </Field>
      </Form>
    </Sheet>
  )
}
