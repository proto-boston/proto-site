import { useId, useState } from 'react'
import type { EntryInput, HackathonHomeData } from '../../shared/home'
import ui from '../components/ui.module.css'
import { DASHBOARD, DIRECTORY, PLANS } from '../content/studentHome'
import { api } from '../lib/api'
import type { useAct } from './data'
import { Choices, Confirm, Tick } from './parts'
import styles from './student.module.css'

const USUAL = 'usual'

/**
 * Whether you're going to this hackathon. Once you are, what can be different about this one: how
 * many teammates you want, whether you've applied, and whether your card shows. Changes are saved as they're made.
 */
export function Going({ data: { me, hackathon, entry, team }, act }: { data: HackathonHomeData; act: ReturnType<typeof useAct> }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const off = act.busy !== null
  const path = `/home/hackathons/${hackathon.id}/entry`
  /** What was just picked, shown until the server has answered, so a tick never flicks back. */
  const [picked, setPicked] = useState<EntryInput | null>(null)
  const put = async (name: string, body: EntryInput) => {
    setPicked(body)
    await act.act(name, () => api(path, { method: 'PUT', body }))
    setPicked(null)
  }

  if (!entry) {
    return (
      <button type="button" className={ui.primary} disabled={off || me.stage !== 'published'} onClick={() => void put('go', { looking: null, visible: true })}>
        {act.busy === 'go' ? DIRECTORY.goingSaving : DIRECTORY.going}
      </button>
    )
  }
  const { looking: own, visible } = picked ?? { looking: entry.ownLooking ? entry.looking : null, visible: entry.visible }
  return (
    <>
      <p className={styles.yours}>{DIRECTORY.goingYes}</p>
      <button type="button" className={styles.tool} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {DIRECTORY.options}
        <svg className={styles.chevron} viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>
      {open && (
        <div id={id} className={styles.options}>
          <Choices
            name="looking"
            legend={DIRECTORY.looking}
            choices={[{ value: USUAL, label: DIRECTORY.usual(me.looking) }, ...Array.from({ length: hackathon.teamMax }, (_, count) => ({ value: String(count), label: count === 0 ? PLANS.lookingNone : String(count) }))]}
            picked={[own === null ? USUAL : String(own)]}
            onPick={([count]) => void put('looking', { looking: count === USUAL ? null : Number(count), visible })}
            single
          />
          {/* Once they've heard back it was sent. Home has the answer. */}
          {(entry.application === '' || entry.application === 'sent') && (
            <Tick
              label={DASHBOARD.applied}
              on={entry.application === 'sent'}
              disabled={off}
              onChange={(on) => void act.act('applied', () => api(`/home/hackathons/${hackathon.id}/application`, { method: 'PUT', body: { application: on ? 'sent' : '' } }))}
            />
          )}
          <Tick label={DIRECTORY.hide} on={!visible} disabled={off} onChange={(hide) => void put('visible', { looking: own, visible: !hide })} />
          {team ? (
            <p className={ui.small}>{DIRECTORY.onTeam}</p>
          ) : (
            <Confirm label={DIRECTORY.leave} text={DIRECTORY.leaveText} yes={DIRECTORY.leaveYes} no={DIRECTORY.leaveNo} busy={off} onYes={() => void act.act('leave', () => api(path, { method: 'DELETE' }))} />
          )}
        </div>
      )}
    </>
  )
}
