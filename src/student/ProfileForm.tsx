import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useRevalidator } from 'react-router'
import { YEARS } from '../../shared/constants'
import type { Project, Student, StudentProfileInput } from '../../shared/home'
import { DOMAINS, LIMITS, MAX_BRINGS, MAX_SKILLS, yearName } from '../../shared/match'
import { Field, FieldIssue, Form } from '../components/Form'
import { Select } from '../components/Select'
import ui from '../components/ui.module.css'
import { PROFILE } from '../content/studentHome'
import { api, ApiError } from '../lib/api'
import { AwardDialog, AwardsField } from './Accolades'
import { asShown, isOut, tidied } from './data'
import { DiscordIcon, GitHubIcon, InstagramIcon, LinkedInIcon, XIcon } from './icons'
import { MajorField } from './MajorField'
import { Choices, Count, LongAnswer } from './parts'
import { PhotoField } from './PhotoField'
import { ProfilePreview } from './ProfilePreview'
import { ProfileSheet } from './ProfileSheet'
import { DevpostField, ProjectDialog, ProjectsField } from './Projects'
import { Sheet } from './Sheet'
import styles from './student.module.css'

/** The lines for skills in their own words, by index. */
const LINES = Array.from({ length: MAX_SKILLS }, (_, index) => index)

export function Part({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className={styles.part} aria-labelledby={id}>
      <h2 id={id} className={ui.name}>
        {title}
      </h2>
      {children}
    </section>
  )
}

const REACH = [
  { name: 'discord', Icon: DiscordIcon },
  { name: 'instagram', Icon: InstagramIcon },
  { name: 'x', Icon: XIcon },
  { name: 'github', Icon: GitHubIcon },
  { name: 'linkedin', Icon: LinkedInIcon },
] as const

const TYPED = ['name', 'pronouns', 'bio', 'hopes', 'discord', 'instagram', 'x', 'linkedin', 'github'] as const

/** A row of three skills says what's wrong at its first line. */
const atField = (error: unknown) => {
  if (!(error instanceof ApiError)) return error
  const issues = Object.fromEntries(Object.entries(error.issues).map(([key, text]) => [key === 'skills' ? 'skill-0' : key.replace(/^skills\./, 'skill-'), text]))
  return new ApiError(error.status, { error: error.message, issues })
}

/**
 * Everything about you, and the card it makes. Before it's published it can be saved as a draft with
 * any of it missing, or looked at as others will see it; after that there's one button, and it's live.
 */
export function ProfileForm({ me, onDone, children }: { me: Student; onDone: () => Promise<void> | void; /** A last part of its own, in setting up. */ children?: ReactNode }) {
  const [brings, setBrings] = useState(me.brings)
  const [major, setMajor] = useState(me.major)
  const [year, setYear] = useState(me.year as (typeof YEARS)[number] | '')
  // What's been typed since the page opened, by field; the form itself keeps the fields.
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [project, setProject] = useState<Project | null | undefined>(undefined)
  const [awarding, setAwarding] = useState(false)
  const [looking, setLooking] = useState(false)
  const [drafted, setDrafted] = useState(false)
  const skillId = useId()
  const { revalidate } = useRevalidator()
  /** Which button sent the form. The first one, and Enter, publish. */
  const how = useRef<'publish' | 'draft' | 'preview'>('publish')

  const live = isOut(me)
  const now = (field: (typeof TYPED)[number]) => typed[field] ?? me[field]
  const words = Object.fromEntries(TYPED.map((field) => [field, now(field)])) as Record<(typeof TYPED)[number], string>
  const draft: Student = { ...me, ...words, skills: LINES.map((index) => typed[`skill-${index}`] ?? me.skills[index] ?? ''), major, year, brings }
  const saved: Student = { ...me, skills: LINES.map((index) => me.skills[index] ?? '') }
  const changed = JSON.stringify(draft) !== JSON.stringify(saved)

  const save = async (values: Record<string, string>) => {
    const by = how.current
    how.current = 'publish'
    setDrafted(false)
    const body = {
      ...Object.fromEntries(TYPED.map((field) => [field, values[field] ?? ''])),
      year,
      major,
      brings,
      skills: LINES.map((index) => values[`skill-${index}`]),
      publish: by === 'publish',
    } as unknown as StudentProfileInput
    try {
      // A Devpost typed and not connected yet goes with the rest.
      if (values.devpost?.trim()) await api('/home/devpost', { method: 'PUT', body: { devpost: values.devpost } })
      await api('/home/profile', { method: 'PUT', body })
    } catch (error) {
      throw atField(error)
    }
    if (by === 'publish') return onDone()
    await revalidate()
    if (by === 'draft') setDrafted(true)
    else setLooking(true)
  }

  const onInput = ({ target }: FormEvent) => {
    if (target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && target.type !== 'checkbox' && target.type !== 'file')) {
      const { name, value } = target
      if (name) setTyped((before) => ({ ...before, [name]: value }))
      setDrafted(false)
    }
  }

  return (
    <>
      <div className={styles.profile}>
        <div className={styles.profileForm} onInput={onInput}>
          <Form
            className={styles.form}
            submitLabel={live ? PROFILE.save : PROFILE.publish}
            pendingLabel={live ? PROFILE.saving : PROFILE.publishing}
            onSubmit={save}
            actions={
              <>
                {live ? (
                  <button type="button" className={ui.secondary} onClick={() => setLooking(true)}>
                    {PROFILE.previewButton}
                  </button>
                ) : (
                  <>
                    <button type="submit" formNoValidate className={ui.secondary} onClick={() => (how.current = 'preview')}>
                      {PROFILE.previewButton}
                    </button>
                    <button type="submit" formNoValidate className={styles.quiet} onClick={() => (how.current = 'draft')}>
                      {PROFILE.draft}
                    </button>
                  </>
                )}
                <span className={ui.small} role="status">
                  {drafted ? PROFILE.drafted : changed && PROFILE.unsaved}
                </span>
              </>
            }
          >
            <Part title={PROFILE.about}>
              <div className={styles.who}>
                <PhotoField me={me} />
                <div className={styles.beside}>
                  <Field label={PROFILE.name} wide>
                    <input className={styles.box} name="name" autoComplete="nickname" defaultValue={me.name} maxLength={60} />
                  </Field>
                  <Field label={PROFILE.pronouns} wide>
                    <input className={styles.box} name="pronouns" defaultValue={me.pronouns} maxLength={30} autoCapitalize="none" />
                  </Field>
                  <Field label={PROFILE.year} wide>
                    <Select className={styles.box} listClassName={styles.menu} name="year" options={YEARS.map((value) => ({ value, label: yearName(value) }))} placeholder={PROFILE.yearPlaceholder} value={year} onChange={setYear} />
                  </Field>
                  <Field label={PROFILE.major} wide>
                    <MajorField name="major" value={major} year={year} onChange={setMajor} />
                  </Field>
                </div>
              </div>
              <LongAnswer label={PROFILE.bio} name="bio" max={LIMITS.bio} value={me.bio} />
            </Part>
            <Part title={PROFILE.strengths}>
              <FieldIssue name="skill-0">
                {(issue, issueId) => (
                  <fieldset className={styles.choices}>
                    <legend className={styles.legend}>{PROFILE.skills}</legend>
                    <ol className={styles.skills}>
                      {LINES.map((index) => (
                        <li key={index}>
                          <input
                            className={styles.box}
                            name={`skill-${index}`}
                            aria-label={PROFILE.skill(index + 1)}
                            aria-describedby={[`${skillId}-${index}`, issue && index === 0 && issueId].filter(Boolean).join(' ')}
                            aria-invalid={issue && index === 0 ? true : undefined}
                            defaultValue={me.skills[index]}
                            maxLength={LIMITS.skill}
                          />
                          <Count id={`${skillId}-${index}`} length={draft.skills[index].length} max={LIMITS.skill} />
                        </li>
                      ))}
                    </ol>
                    {issue && (
                      <p id={issueId} className={styles.error}>
                        {issue}
                      </p>
                    )}
                  </fieldset>
                )}
              </FieldIssue>
              <Choices name="brings" legend={PROFILE.brings} choices={DOMAINS.map((value) => ({ value, label: value }))} picked={brings} onPick={setBrings} max={MAX_BRINGS} />
              <LongAnswer label={PROFILE.hopes} name="hopes" max={LIMITS.hopes} value={me.hopes} />
            </Part>
            <Part title={PROFILE.projects}>
              <DevpostField me={me} />
              <ProjectsField projects={me.projects} onOpen={setProject} />
            </Part>
            <Part title={PROFILE.accolades}>
              <AwardsField awards={me.awards} onAdd={() => setAwarding(true)} />
            </Part>
            <Part title={PROFILE.contacts}>
              {REACH.map(({ name, Icon }) => (
                <div key={name} className={styles.reach}>
                  <Icon />
                  <Field label={PROFILE[name]}>
                    <input className={styles.box} name={name} defaultValue={me[name]} maxLength={name === 'discord' ? 40 : 200} autoCapitalize="none" spellCheck={false} />
                  </Field>
                </div>
              ))}
            </Part>
            {children}
          </Form>
        </div>
        <ProfilePreview me={draft} />
      </div>
      {project !== undefined && <ProjectDialog project={project} onClose={() => setProject(undefined)} />}
      {awarding && <AwardDialog onClose={() => setAwarding(false)} />}
      {looking && (
        <Sheet labelledBy="preview-name" onClose={() => setLooking(false)}>
          <ProfileSheet person={asShown(tidied(draft))} titleId="preview-name" planned={me.planned} />
        </Sheet>
      )}
    </>
  )
}
