import { useState } from 'react'
import type { HomeHackathon, PaceInput, Student } from '../../shared/home'
import { LIMITS, PACES, type Pace } from '../../shared/match'
import { FieldIssue, Form } from '../components/Form'
import ui from '../components/ui.module.css'
import { PACE_COPY, PACE_PAGE } from '../content/studentHome'
import { api, ApiError } from '../lib/api'
import { PaceFace } from './faces'
import { Choices, LongAnswer } from './parts'
import look from './setup.module.css'
import styles from './student.module.css'

/** The four faces, one to pick. */
function PacePicker({ pace, onPick }: { pace: Pace | null; onPick: (pace: Pace) => void }) {
  return (
    <FieldIssue name="pace">
      {(issue, issueId) => (
        <fieldset className={look.paces} aria-describedby={issue ? issueId : undefined}>
          <legend className={ui.name}>{PACE_PAGE.pace}</legend>
          {PACES.map((one) => (
            <label key={one} data-pace={one}>
              <input className={ui.srOnly} type="radio" name="pace" value={one} checked={pace === one} onChange={() => onPick(one)} />
              <PaceFace pace={one} />
              <span>{PACE_COPY[one].label}</span>
              <span className={ui.small}>{PACE_COPY[one].text}</span>
            </label>
          ))}
          {issue && (
            <p id={issueId} className={styles.error}>
              {issue}
            </p>
          )}
        </fieldset>
      )}
    </FieldIssue>
  )
}

/** How you go at a hackathon, said once for all of them. Which ones is on Events. */
export function PaceForm({ me, hackathons, setting, onDone }: { me: Student; hackathons: readonly HomeHackathon[]; setting: boolean; onDone: () => Promise<void> | void }) {
  const [pace, setPace] = useState<Pace | null>(me.planned ? me.pace : null)
  const [looking, setLooking] = useState(me.looking)
  const most = Math.max(3, ...hackathons.map(({ hackathon }) => hackathon.teamMax - 1))

  const save = async ({ wants }: Record<string, string>) => {
    if (!pace) throw new ApiError(400, { error: PACE_PAGE.pickPace, issues: { pace: PACE_PAGE.pick } })
    await api('/home/pace', { method: 'PUT', body: { pace, looking, wants } satisfies PaceInput })
    await onDone()
  }

  return (
    <Form className={`${styles.form} ${look.how}`} submitLabel={setting ? PACE_PAGE.next : PACE_PAGE.save} pendingLabel={PACE_PAGE.saving} onSubmit={save}>
      <PacePicker pace={pace} onPick={setPace} />
      <Choices
        name="looking"
        legend={PACE_PAGE.looking}
        choices={Array.from({ length: most + 1 }, (_, count) => ({ value: String(count), label: count === 0 ? PACE_PAGE.lookingNone : String(count) }))}
        picked={[String(looking)]}
        onPick={([count]) => setLooking(Number(count))}
        single
      />
      <LongAnswer label={PACE_PAGE.wants} name="wants" max={LIMITS.wants} value={me.wants} />
    </Form>
  )
}
