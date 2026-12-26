import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { useLoaderData, useNavigate, useSearchParams } from 'react-router'
import { YEARS } from '../../shared/constants'
import type { HomeData, Student, StudentProfileInput } from '../../shared/home'
import { DOMAINS, LIMITS, MAX_BRINGS, MAX_SKILLS, PROMPTS, yearName, type Prompt } from '../../shared/match'
import { Field, Form } from '../components/Form'
import { Select } from '../components/Select'
import ui from '../components/ui.module.css'
import { HOME_PATH, PROFILE, PROMPT_COPY } from '../content/studentHome'
import { api } from '../lib/api'
import { safeNext, useAct } from './data'
import { DiscordIcon, GitHubIcon, LinkedInIcon } from './icons'
import { MajorField } from './MajorField'
import { Choices, Confirm, Count, LongAnswer, Problem } from './parts'
import { PhotoField } from './PhotoField'
import { ProfilePreview } from './ProfilePreview'
import { rememberSignedIn } from './signedIn'
import { Shell } from './Shell'
import { placesHome } from './sidebar'
import styles from './student.module.css'

/** The lines for skills in their own words, by index. */
const LINES = Array.from({ length: MAX_SKILLS }, (_, index) => index)

function Part({ title, children }: { title: string; children: ReactNode }) {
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

/** /home/profile: what goes on your card everywhere, and the card as it comes together. */
export function Profile() {
  const data = useLoaderData<HomeData>()
  const { me } = data
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [brings, setBrings] = useState(me.brings)
  const [major, setMajor] = useState(me.major)
  const [year, setYear] = useState(me.year as (typeof YEARS)[number] | '')
  const [icebreaker, setIcebreaker] = useState<Prompt | ''>(me.icebreaker)
  const [showPhoto, setShowPhoto] = useState(me.showPhoto)
  // What's been typed since the page opened, by field; the form itself keeps the fields.
  const [typed, setTyped] = useState<Record<string, string>>({})
  const skillId = useId()
  const { act, busy, error } = useAct()

  const now = (field: 'name' | 'pronouns' | 'bio' | 'answer' | 'discord' | 'linkedin' | 'github') => typed[field] ?? me[field]
  const draft: Student = {
    ...me,
    name: now('name'),
    major,
    pronouns: now('pronouns'),
    bio: now('bio'),
    answer: now('answer'),
    discord: now('discord'),
    linkedin: now('linkedin'),
    github: now('github'),
    skills: LINES.map((index) => typed[`skill-${index}`] ?? me.skills[index] ?? ''),
    year,
    icebreaker,
    brings,
    showPhoto,
  }
  const saved: Student = { ...me, skills: LINES.map((index) => me.skills[index] ?? '') }
  const changed = JSON.stringify(draft) !== JSON.stringify(saved)

  const save = async (values: Record<string, string>) => {
    const { name, pronouns, bio, answer = '', discord, linkedin, github } = values
    const skills = LINES.map((index) => values[`skill-${index}`])
    const body = { name, year, major, pronouns, bio, icebreaker, answer, skills, discord, linkedin, github, brings, showPhoto } as StudentProfileInput
    await api('/home/profile', { method: 'PUT', body })
    await navigate(safeNext(params.get('next')))
  }

  const onInput = ({ target }: FormEvent) => {
    if (target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && target.type !== 'checkbox' && target.type !== 'file')) {
      const { name, value } = target
      if (name) setTyped((before) => ({ ...before, [name]: value }))
    }
  }

  return (
    <Shell title={PROFILE.title} places={placesHome(data)}>
      <div className={styles.profile}>
        <div className={styles.profileForm} onInput={onInput}>
          <Form
            className={styles.form}
            submitLabel={PROFILE.save}
            pendingLabel={PROFILE.saving}
            onSubmit={save}
            actions={
              <span className={ui.small} role="status">
                {changed && PROFILE.unsaved}
              </span>
            }
          >
            <Part title={PROFILE.basics}>
              <PhotoField me={me} shown={showPhoto} onShow={setShowPhoto} />
              <Field label={PROFILE.name} wide>
                <input className={styles.box} name="name" autoComplete="name" defaultValue={me.name} maxLength={60} required />
              </Field>
              <Field label={PROFILE.pronouns} wide>
                <input className={styles.box} name="pronouns" defaultValue={me.pronouns} maxLength={30} autoCapitalize="none" />
              </Field>
              <Field label={PROFILE.year} wide>
                <Select className={styles.box} listClassName={styles.menu} name="year" options={YEARS.map((value) => ({ value, label: yearName(value) }))} placeholder={PROFILE.yearPlaceholder} value={year} onChange={setYear} required />
              </Field>
              <Field label={PROFILE.major} wide>
                <MajorField name="major" value={major} year={year} onChange={setMajor} />
              </Field>
            </Part>
            <Part title={PROFILE.words}>
              <LongAnswer label={PROFILE.bio} name="bio" max={LIMITS.bio} value={me.bio} />
              <Field label={PROFILE.icebreaker} wide>
                <Select className={styles.box} listClassName={styles.menu} name="icebreaker" options={PROMPTS.map((value) => ({ value, label: PROMPT_COPY[value] }))} placeholder={PROFILE.icebreakerPlaceholder} value={icebreaker} onChange={setIcebreaker} />
              </Field>
              {/* Nothing to answer until there's a line to finish. */}
              {icebreaker && <LongAnswer label={PROFILE.answer} name="answer" max={LIMITS.answer} value={now('answer')} />}
            </Part>
            <Part title={PROFILE.strengths}>
              <Choices
                name="brings"
                legend={PROFILE.brings}
                choices={DOMAINS.map((value) => ({ value, label: value }))}
                picked={brings}
                onPick={setBrings}
                max={MAX_BRINGS}
              />
              <fieldset className={styles.choices}>
                <legend className={styles.legend}>{PROFILE.skills}</legend>
                <ol className={styles.skills}>
                  {LINES.map((index) => (
                    <li key={index}>
                      <input className={styles.box} name={`skill-${index}`} aria-label={PROFILE.skill(index + 1)} aria-describedby={`${skillId}-${index}`} defaultValue={me.skills[index]} maxLength={LIMITS.skill} />
                      <Count id={`${skillId}-${index}`} length={draft.skills[index].length} max={LIMITS.skill} />
                    </li>
                  ))}
                </ol>
              </fieldset>
            </Part>
            <Part title={PROFILE.contacts}>
              <div className={styles.reach}>
                <DiscordIcon />
                <Field label={PROFILE.discord}>
                  <input className={styles.box} name="discord" defaultValue={me.discord} maxLength={40} autoCapitalize="none" spellCheck={false} />
                </Field>
              </div>
              <div className={styles.reach}>
                <GitHubIcon />
                <Field label={PROFILE.github}>
                  <input className={styles.box} name="github" defaultValue={me.github} maxLength={200} inputMode="url" autoCapitalize="none" spellCheck={false} />
                </Field>
              </div>
              <div className={styles.reach}>
                <LinkedInIcon />
                <Field label={PROFILE.linkedin}>
                  <input className={styles.box} name="linkedin" defaultValue={me.linkedin} maxLength={200} inputMode="url" autoCapitalize="none" spellCheck={false} />
                </Field>
              </div>
            </Part>
          </Form>
        </div>
        <ProfilePreview me={draft} />
      </div>
      <div className={styles.foot}>
        <Problem>{error}</Problem>
        <Confirm
          label={PROFILE.remove}
          text={PROFILE.removeText}
          yes={PROFILE.removeYes}
          no={PROFILE.removeNo}
          busy={busy !== null}
          onYes={() =>
            act('remove', async () => {
              await api('/home/account', { method: 'DELETE' })
              rememberSignedIn(false)
              await navigate(HOME_PATH)
            })
          }
        />
      </div>
    </Shell>
  )
}
