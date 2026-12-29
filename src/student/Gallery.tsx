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
import { PlusIcon } from './icons'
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

/** What someone has made, by its picture, in a row that slides. Pressing one shows it larger, with the way to it. */
export function GalleryStrip({ projects }: { projects: readonly Project[] }) {
  const [open, setOpen] = useState<Project | null>(null)
  return (
    <>
      <ul className={look.strip} role="list">
        {projects.map((project) => (
          <li key={project.id}>
            <button type="button" onClick={() => setOpen(project)}>
              <img src={project.picture} alt="" loading="lazy" />
              <span>{project.title}</span>
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <Sheet labelledBy="project-name" className={look.project} onClose={() => setOpen(null)}>
          <div>
            <img src={open.picture} alt="" />
            <div className={styles.buttons}>
              <h2 id="project-name" className={ui.name}>
                {open.title}
              </h2>
              {open.link && (
                <a className={ui.primary} href={open.link} target="_blank" rel="noopener noreferrer nofollow">
                  {PERSON.view} <span aria-hidden="true">↗</span>
                  <span className={ui.srOnly}> (opens in a new tab)</span>
                </a>
              )}
            </div>
          </div>
        </Sheet>
      )}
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
