import { useState } from 'react'
import type { HomeHackathon, PlansInput, Student } from '../../shared/home'
import { LIMITS, PACES, type Pace } from '../../shared/match'
import { FieldIssue, Form } from '../components/Form'
import { SampleTag } from '../components/SampleTag'
import ui from '../components/ui.module.css'
import { DASHBOARD, PACE_COPY, PLANS } from '../content/studentHome'
import { api, ApiError } from '../lib/api'
import { dateParts, formatRange } from '../lib/dates'
import { PaceFace } from './faces'
import { Choices, Facts, LongAnswer, Tick } from './parts'
import look from './setup.module.css'
import styles from './student.module.css'

/** In date order, under the month each starts in; the year goes with it once it isn't this one's. */
function byMonth(hackathons: readonly HomeHackathon[]) {
  const months: { name: string; items: HomeHackathon[] }[] = []
  for (const item of hackathons) {
    const { monthLong } = dateParts(item.hackathon.starts)
    const year = item.hackathon.starts.slice(0, 4)
    const name = year === String(new Date().getFullYear()) ? monthLong : `${monthLong} ${year}`
    const last = months.at(-1)
    if (last?.name === name) last.items.push(item)
    else months.push({ name, items: [item] })
  }
  return months
}

/** The four faces, one to pick. */
function PacePicker({ pace, onPick }: { pace: Pace | null; onPick: (pace: Pace) => void }) {
  return (
    <FieldIssue name="pace">
      {(issue, issueId) => (
        <fieldset className={look.paces} aria-describedby={issue ? issueId : undefined}>
          <legend className={ui.name}>{PLANS.pace}</legend>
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

/** Which hackathons you're going to, then how you go at one, said once for all of them. */
export function PlansForm({ me, hackathons, setting, onDone }: { me: Student; hackathons: readonly HomeHackathon[]; setting: boolean; onDone: () => Promise<void> | void }) {
  const [going, setGoing] = useState(() => hackathons.filter(({ entry }) => entry).map(({ hackathon }) => hackathon.id))
  /** Where they've sent an application. One that's been answered is Home's to change. */
  const [applied, setApplied] = useState(() => hackathons.filter(({ entry }) => entry?.application === 'sent').map(({ hackathon }) => hackathon.id))
  const answered = ({ entry }: HomeHackathon) => entry?.application === 'accepted' || entry?.application === 'rejected'
  const [pace, setPace] = useState<Pace | null>(me.planned ? me.pace : null)
  const [looking, setLooking] = useState(me.looking)
  const most = Math.max(3, ...hackathons.map(({ hackathon }) => hackathon.teamMax - 1))

  const save = async ({ wants }: Record<string, string>) => {
    if (!pace && going.length) throw new ApiError(400, { error: PLANS.pickPace, issues: { pace: PLANS.pick } })
    await api('/home/plans', { method: 'PUT', body: { hackathons: going, pace: pace ?? 'any', looking, wants } satisfies PlansInput })
    for (const item of hackathons) {
      const { id } = item.hackathon
      const sent = applied.includes(id)
      if (!going.includes(id) || answered(item) || sent === (item.entry?.application === 'sent')) continue
      await api(`/home/hackathons/${id}/application`, { method: 'PUT', body: { application: sent ? 'sent' : '' } })
    }
    await onDone()
  }

  return (
    <Form className={`${styles.form} ${look.plans}`} submitLabel={!setting ? PLANS.save : going.length ? PLANS.next : PLANS.nextNone} pendingLabel={PLANS.saving} onSubmit={save}>
      {hackathons.length === 0 && <p className={styles.note}>{PLANS.none}</p>}
      <div className={look.months}>
        {byMonth(hackathons).map(({ name, items }) => (
          <fieldset key={name}>
            <legend className={ui.name}>{name}</legend>
            {items.map((item) => {
              const { team, hackathon } = item
              const { id, name: title } = hackathon
              return (
                <div key={id}>
                  <label title={team ? PLANS.onTeam : undefined}>
                    <input type="checkbox" checked={going.includes(id)} disabled={team !== null} onChange={({ target }) => setGoing(target.checked ? [...going, id] : going.filter((one) => one !== id))} />
                    <span>
                      {title}
                      {hackathon.placeholder && <SampleTag />}
                    </span>
                    <span className={ui.small}>
                      <Facts items={[formatRange(hackathon.starts, hackathon.ends), hackathon.location]} />
                    </span>
                    {team && <span className={ui.small}>{PLANS.onTeam}</span>}
                  </label>
                  {!setting && going.includes(id) && !answered(item) && (
                    <Tick
                      label={
                        <>
                          {DASHBOARD.applied}
                          <span className={ui.srOnly}> to {title}</span>
                        </>
                      }
                      on={applied.includes(id)}
                      onChange={(on) => setApplied(on ? [...applied, id] : applied.filter((one) => one !== id))}
                    />
                  )}
                </div>
              )
            })}
          </fieldset>
        ))}
      </div>
      <div className={look.how}>
        <PacePicker pace={pace} onPick={setPace} />
        <Choices
          name="looking"
          legend={PLANS.looking}
          choices={Array.from({ length: most + 1 }, (_, count) => ({ value: String(count), label: count === 0 ? PLANS.lookingNone : String(count) }))}
          picked={[String(looking)]}
          onPick={([count]) => setLooking(Number(count))}
          single
        />
        <LongAnswer label={PLANS.wants} name="wants" max={LIMITS.wants} value={me.wants} />
      </div>
    </Form>
  )
}
