import type { ReactNode } from 'react'
import type { HackathonHomeData, PastTeam, PastTeammate } from '../../shared/home'
import ui from '../components/ui.module.css'
import { BEFORE, INBOX, PERSON } from '../content/studentHome'
import { api } from '../lib/api'
import { formatRange } from '../lib/dates'
import type { useAct } from './data'
import { blockedBy } from './fit'
import styles from './student.module.css'

interface BeforeProps {
  data: HackathonHomeData
  act: ReturnType<typeof useAct>
}

/** At the foot of an old teammate's card: the one thing you can do about them here, or where they stand. */
export function Again({ person, data, act }: BeforeProps & { person: PastTeammate }) {
  const { standing, name, going } = person
  const button = (busy: string, words: string, run: () => Promise<unknown>) => (
    <button type="button" className={styles.tool} disabled={act.busy !== null} onClick={() => void act.act(busy, run)}>
      {act.busy === busy ? BEFORE.busy : words}
      <span className={ui.srOnly}>, {name}</span>
    </button>
  )
  const answer = (id: number, how: string) => () => api(`/home/requests/${id}/${how}`, { method: 'POST' })
  const words = standing.state !== 'none' ? BEFORE.standing[standing.state] : !going ? BEFORE.notGoing : person.teamSize > 1 ? BEFORE.teamed : person.room === 0 && BEFORE.full
  return (
    <div className={styles.again}>
      {words && <p>{words}</p>}
      {standing.state === 'sent' && button(`back-${person.id}`, PERSON.withdraw, answer(standing.requestId, 'withdraw'))}
      {standing.state === 'received' && button(`yes-${person.id}`, INBOX.accept, answer(standing.requestId, 'accept'))}
      {standing.state === 'none' &&
        !blockedBy(person, data) &&
        button(`ask-${person.id}`, going ? BEFORE.invite : BEFORE.ask, () => api(`/home/hackathons/${data.hackathon.id}/requests`, { body: { to: person.id, note: '' } }))}
    </div>
  )
}

/** An old team: the hackathon it was at, everyone from it to invite at once while there's room for them all, then their cards. */
export function OldTeam({ team: { hackathon: past, people }, data, act, children }: BeforeProps & { team: PastTeam; children: ReactNode }) {
  const { hackathon, team } = data
  const free = people.filter((person) => person.standing.state === 'none' && !blockedBy(person, data)).length
  const room = team ? team.sizeGoal - team.members.length : hackathon.teamMax - 1
  const busy = `again-${past.id}`
  return (
    <div className={styles.oldTeam} role="group" aria-label={past.name}>
      <div>
        <p>
          {past.name} <span className={ui.small}>{formatRange(past.starts, past.ends)}</span>
        </p>
        {free > 1 && free <= room && (
          <button type="button" className={ui.primary} disabled={act.busy !== null} onClick={() => void act.act(busy, () => api(`/home/hackathons/${hackathon.id}/requests/again`, { body: { hackathon: past.id } }))}>
            {act.busy === busy ? BEFORE.busy : BEFORE.all(free)}
          </button>
        )}
      </div>
      {children}
    </div>
  )
}
