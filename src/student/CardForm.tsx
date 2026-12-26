import { useState } from 'react'
import { Navigate, useLoaderData, useNavigate } from 'react-router'
import type { EntryInput, HackathonHomeData } from '../../shared/home'
import { GOALS, MAX_TOPICS, PARTS, TOPICS } from '../../shared/match'
import { Field, Form } from '../components/Form'
import { CARD_FORM, GOAL_COPY } from '../content/studentHome'
import { api, ApiError } from '../lib/api'
import { hackathonPath, profileThen, useAct } from './data'
import { Choices, Confirm, Problem, Tick } from './parts'
import { Shell } from './Shell'
import styles from './student.module.css'

const plain = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

/** The form for your card: what you want out of one hackathon, and who you want to go with. */
export function CardForm() {
  const { me, hackathon, entry, team } = useLoaderData<HackathonHomeData>()
  const navigate = useNavigate()
  const { act, busy, error } = useAct()
  const [goal, setGoal] = useState<string[]>(entry ? [entry.goal] : [])
  const [topics, setTopics] = useState(entry?.topics ?? [])
  const [needs, setNeeds] = useState(entry?.needs ?? [])
  const [looking, setLooking] = useState(String(entry?.looking ?? hackathon.teamMax - 1))
  const [visible, setVisible] = useState(entry?.visible ?? true)

  const here = hackathonPath(hackathon)
  // The card shows who you are too, so the profile comes first, then straight back here.
  if (!me.ready) return <Navigate to={profileThen(`${here}/card`)} replace />

  const save = async (values: Record<string, string>) => {
    // The choices can't use the browser's own "required", so say what's missing before the server does.
    const issues = { ...(goal.length ? {} : { goal: 'Pick one' }), ...(topics.length ? {} : { topics: 'Pick at least one' }) }
    if (Object.keys(issues).length) throw new ApiError(400, { error: 'Something’s missing above.', issues })
    const body = { goal: goal[0], topics, needs, building: values.building, why: values.why, wants: values.wants, looking: Number(looking), visible } as EntryInput
    await api(`/home/hackathons/${hackathon.id}/entry`, { method: 'PUT', body })
    await navigate(entry ? `${here}/card` : here)
  }

  return (
    <Shell title={CARD_FORM.title(hackathon.name)} lede={CARD_FORM.lede} hackathon={hackathon}>
      <Form className={styles.form} submitLabel={CARD_FORM.save} pendingLabel={CARD_FORM.saving} onSubmit={save}>
        <Choices
          name="goal"
          legend={CARD_FORM.goal}
          choices={GOALS.map((value) => ({ value, label: GOAL_COPY[value].label, text: GOAL_COPY[value].text }))}
          picked={goal}
          onPick={setGoal}
          single
          stacked
        />
        <Field label={CARD_FORM.why} wide>
          <textarea className={styles.box} name="why" rows={2} maxLength={160} defaultValue={entry?.why} />
        </Field>
        <Choices name="topics" legend={CARD_FORM.topics} hint={CARD_FORM.topicsHint} choices={plain(TOPICS)} picked={topics} onPick={setTopics} max={MAX_TOPICS} />
        <Field label={CARD_FORM.building} wide>
          <textarea className={styles.box} name="building" rows={2} maxLength={240} defaultValue={entry?.building} />
        </Field>
        {/* On a team, the room is the team's. */}
        {!team && (
          <Choices
            name="looking"
            legend={CARD_FORM.looking}
            choices={Array.from({ length: hackathon.teamMax }, (_, count) => ({ value: String(count), label: count === 0 ? CARD_FORM.lookingNone : String(count) }))}
            picked={[looking]}
            onPick={([count]) => setLooking(count)}
            single
          />
        )}
        <Choices name="needs" legend={CARD_FORM.needs} hint={CARD_FORM.needsHint} choices={plain(PARTS)} picked={needs} onPick={setNeeds} />
        <Field label={CARD_FORM.wants} wide>
          <textarea className={styles.box} name="wants" rows={2} maxLength={160} defaultValue={entry?.wants} />
        </Field>
        <Tick label={CARD_FORM.visible} hint={CARD_FORM.visibleHint} on={visible} onChange={setVisible} />
      </Form>
      {entry && !team && (
        <div className={styles.foot}>
          <Problem>{error}</Problem>
          <Confirm
            label={CARD_FORM.leave}
            text={CARD_FORM.leaveText}
            yes={CARD_FORM.leaveYes}
            no={CARD_FORM.leaveNo}
            busy={busy !== null}
            onYes={() =>
              act('leave', async () => {
                await api(`/home/hackathons/${hackathon.id}/entry`, { method: 'DELETE' })
                await navigate(here)
              })
            }
          />
        </div>
      )}
    </Shell>
  )
}
