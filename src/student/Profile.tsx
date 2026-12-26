import { useState } from 'react'
import { useLoaderData, useNavigate, useSearchParams } from 'react-router'
import { YEARS } from '../../shared/constants'
import type { HomeData, StudentProfileInput } from '../../shared/home'
import { MAX_BRINGS, PARTS } from '../../shared/match'
import { Field, Form } from '../components/Form'
import { inputClass } from '../components/formFields'
import { PageIntro } from '../components/PageIntro'
import { Select } from '../components/Select'
import ui from '../components/ui.module.css'
import { HACKATHON, HOME_PATH, PROFILE } from '../content/studentHome'
import { api } from '../lib/api'
import { safeNext, useAct } from './data'
import { Choices, Confirm, Problem, Tick } from './parts'
import { rememberSignedIn } from './signedIn'
import styles from './student.module.css'

/** /home/profile: what goes on your card everywhere. */
export function Profile() {
  const { me } = useLoaderData<HomeData>()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [brings, setBrings] = useState(me.brings)
  const [showPhoto, setShowPhoto] = useState(me.showPhoto)
  const { act, busy, error } = useAct()

  const save = async (values: Record<string, string>) => {
    const { name, year, major, bio, discord, linkedin, github } = values
    const body = { name, year, major, bio, discord, linkedin, github, brings, showPhoto } as StudentProfileInput
    await api('/home/profile', { method: 'PUT', body })
    await navigate(safeNext(params.get('next')))
  }

  return (
    <div className={`${ui.page} ${ui.column}`}>
      <PageIntro intro={{ path: '~/proto/home/profile', title: PROFILE.title, lede: PROFILE.lede }} crumb={{ label: HACKATHON.crumb, href: HOME_PATH }} />
      <Form submitLabel={PROFILE.save} pendingLabel={PROFILE.saving} onSubmit={save}>
        <Field label={PROFILE.name}>
          <input className={inputClass} name="name" autoComplete="name" defaultValue={me.name} maxLength={60} required />
        </Field>
        <Field label={PROFILE.year}>
          <Select name="year" options={YEARS} placeholder={PROFILE.yearPlaceholder} defaultValue={me.year as (typeof YEARS)[number] | ''} required />
        </Field>
        <Field label={PROFILE.major} hint={PROFILE.majorHint} wide>
          <input className={inputClass} name="major" defaultValue={me.major} maxLength={60} required />
        </Field>
        <Choices
          name="brings"
          legend={PROFILE.brings}
          hint={PROFILE.bringsHint}
          choices={PARTS.map((part) => ({ value: part, label: part }))}
          picked={brings}
          onPick={setBrings}
          max={MAX_BRINGS}
        />
        <Field label={PROFILE.bio} hint={PROFILE.bioHint} wide>
          <textarea className={inputClass} name="bio" rows={2} maxLength={240} defaultValue={me.bio} placeholder={PROFILE.bioPlaceholder} />
        </Field>
        <div className={styles.formHead}>
          <h2 className={ui.sectionTitle}>{PROFILE.contacts}</h2>
          <p className={ui.sectionLede}>{PROFILE.contactsText}</p>
        </div>
        <Field label={PROFILE.discord}>
          <input className={inputClass} name="discord" defaultValue={me.discord} maxLength={40} autoCapitalize="none" spellCheck={false} />
        </Field>
        <Field label={PROFILE.linkedin}>
          <input className={inputClass} name="linkedin" defaultValue={me.linkedin} maxLength={200} inputMode="url" placeholder="linkedin.com/in/you" autoCapitalize="none" spellCheck={false} />
        </Field>
        <Field label={PROFILE.github}>
          <input className={inputClass} name="github" defaultValue={me.github} maxLength={200} inputMode="url" placeholder="github.com/you" autoCapitalize="none" spellCheck={false} />
        </Field>
        {me.avatarUrl && <Tick label={PROFILE.photo} hint={PROFILE.photoHint} on={showPhoto} onChange={setShowPhoto} />}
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
    </div>
  )
}
