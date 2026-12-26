import { useState } from 'react'
import { useLoaderData, useNavigate, useSearchParams } from 'react-router'
import { YEARS } from '../../shared/constants'
import type { HomeData, StudentProfileInput } from '../../shared/home'
import { MAX_BRINGS, MAX_SKILLS, PARTS, PROMPTS, type Prompt } from '../../shared/match'
import { Field, Form } from '../components/Form'
import { Select } from '../components/Select'
import ui from '../components/ui.module.css'
import { HOME_PATH, PROFILE, PROMPT_COPY } from '../content/studentHome'
import { api } from '../lib/api'
import { safeNext, useAct } from './data'
import { Choices, Confirm, Problem, Tick } from './parts'
import { PhotoField } from './PhotoField'
import { rememberSignedIn } from './signedIn'
import { Shell } from './Shell'
import styles from './student.module.css'

const SKILLS = Array.from({ length: MAX_SKILLS }, (_, index) => index)

/** /home/profile: what goes on your card everywhere. */
export function Profile() {
  const { me } = useLoaderData<HomeData>()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [brings, setBrings] = useState(me.brings)
  const [icebreaker, setIcebreaker] = useState<Prompt | ''>(me.icebreaker)
  const [showPhoto, setShowPhoto] = useState(me.showPhoto)
  const { act, busy, error } = useAct()

  const save = async (values: Record<string, string>) => {
    const { name, year, major, pronouns, bio, answer = '', discord, linkedin, github } = values
    const skills = SKILLS.map((index) => values[`skill-${index}`])
    const body = { name, year, major, pronouns, bio, icebreaker, answer, skills, discord, linkedin, github, brings, showPhoto } as StudentProfileInput
    await api('/home/profile', { method: 'PUT', body })
    await navigate(safeNext(params.get('next')))
  }

  return (
    <Shell title={PROFILE.title}>
      <PhotoField me={me} shown={showPhoto} onUploaded={() => setShowPhoto(true)} />
      <Form className={styles.form} submitLabel={PROFILE.save} pendingLabel={PROFILE.saving} onSubmit={save}>
        {me.avatarUrl && <Tick label={PROFILE.photoShow} on={showPhoto} onChange={setShowPhoto} />}
        <Field label={PROFILE.name}>
          <input className={styles.box} name="name" autoComplete="name" defaultValue={me.name} maxLength={60} required />
        </Field>
        <Field label={PROFILE.pronouns}>
          <input className={styles.box} name="pronouns" defaultValue={me.pronouns} maxLength={30} autoCapitalize="none" />
        </Field>
        <Field label={PROFILE.year}>
          <Select className={styles.box} listClassName={styles.menu} name="year" options={YEARS} placeholder={PROFILE.yearPlaceholder} defaultValue={me.year as (typeof YEARS)[number] | ''} required />
        </Field>
        <Field label={PROFILE.major}>
          <input className={styles.box} name="major" defaultValue={me.major} maxLength={60} required />
        </Field>
        <Field label={PROFILE.bio} wide>
          <textarea className={styles.box} name="bio" rows={2} maxLength={240} defaultValue={me.bio} />
        </Field>
        <Field label={PROFILE.icebreaker} wide>
          <Select className={styles.box} listClassName={styles.menu} name="icebreaker" options={PROMPTS.map((value) => ({ value, label: PROMPT_COPY[value] }))} placeholder={PROFILE.icebreakerPlaceholder} value={icebreaker} onChange={setIcebreaker} />
        </Field>
        {/* Nothing to answer until there's a line to finish. */}
        {icebreaker && (
          <Field label={PROFILE.answer} wide>
            <textarea className={styles.box} name="answer" rows={2} maxLength={240} defaultValue={me.answer} />
          </Field>
        )}
        <fieldset className={styles.choices}>
          <legend className={styles.legend}>{PROFILE.skills}</legend>
          <ol className={styles.skills}>
            {SKILLS.map((index) => (
              <li key={index}>
                <input className={styles.box} name={`skill-${index}`} aria-label={PROFILE.skill(index + 1)} defaultValue={me.skills[index]} maxLength={50} />
              </li>
            ))}
          </ol>
        </fieldset>
        <Choices
          name="brings"
          legend={PROFILE.brings}
          choices={PARTS.map((part) => ({ value: part, label: part }))}
          picked={brings}
          onPick={setBrings}
          max={MAX_BRINGS}
        />
        <h2 className={`${ui.name} ${styles.formHead}`}>{PROFILE.contacts}</h2>
        <Field label={PROFILE.discord}>
          <input className={styles.box} name="discord" defaultValue={me.discord} maxLength={40} autoCapitalize="none" spellCheck={false} />
        </Field>
        <Field label={PROFILE.linkedin}>
          <input className={styles.box} name="linkedin" defaultValue={me.linkedin} maxLength={200} inputMode="url" autoCapitalize="none" spellCheck={false} />
        </Field>
        <Field label={PROFILE.github}>
          <input className={styles.box} name="github" defaultValue={me.github} maxLength={200} inputMode="url" autoCapitalize="none" spellCheck={false} />
        </Field>
      </Form>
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
