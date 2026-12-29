import { Link } from 'react-router'
import type { HackathonHomeData, PastTeammate } from '../../shared/home'
import ui from '../components/ui.module.css'
import { BEFORE, INBOX, PERSON } from '../content/studentHome'
import { api } from '../lib/api'
import { formatRange } from '../lib/dates'
import type { useAct } from './data'
import { blockedBy } from './fit'
import { Avatar } from './parts'
import styles from './student.module.css'

interface BeforeProps {
  data: HackathonHomeData
  act: ReturnType<typeof useAct>
  openHref: (id: number) => string
}

/** One of them: where they stand here, and the one thing you can do about it. */
function Mate({ person, data, act, openHref }: BeforeProps & { person: PastTeammate }) {
  const { standing, name, going } = person
  const blocked = blockedBy(person, data)
  const off = act.busy !== null
  const button = (busy: string, words: string, run: () => Promise<unknown>, quiet = false) => (
    <button type="button" className={quiet ? styles.quiet : styles.tool} disabled={off} onClick={() => void act.act(busy, run)}>
      {act.busy === busy ? BEFORE.busy : words}
      <span className={ui.srOnly}>, {name}</span>
    </button>
  )
  const answer = (id: number, how: string) => () => api(`/home/requests/${id}/${how}`, { method: 'POST' })
  const words =
    standing.state !== 'none' ? BEFORE.standing[standing.state] : !going ? BEFORE.notGoing : person.teamSize > 1 ? BEFORE.teamed : person.room === 0 ? BEFORE.full : BEFORE.going
  return (
    <li>
      <Avatar name={name} photo={person.photo} />
      <div>
        <h3>
          {going ? (
            <Link to={openHref(person.id)} preventScrollReset>
              {name}
            </Link>
          ) : (
            name
          )}
        </h3>
        <p className={ui.small}>{words}</p>
      </div>
      {standing.state === 'sent' && button(`back-${person.id}`, PERSON.withdraw, answer(standing.requestId, 'withdraw'), true)}
      {standing.state === 'received' && button(`yes-${person.id}`, INBOX.accept, answer(standing.requestId, 'accept'))}
      {standing.state === 'none' &&
        !blocked &&
        button(`ask-${person.id}`, going ? BEFORE.invite : BEFORE.ask, () => api(`/home/hackathons/${data.hackathon.id}/requests`, { body: { to: person.id, note: '' } }))}
    </li>
  )
}

/**
 * The people you've been on a team with at hackathons that are over, to ask again: one at a time, or
 * the whole team while there's room for all of them. Someone who isn't going yet can be asked to come.
 */
export function Before({ data, act, openHref }: BeforeProps) {
  const { hackathon, team, before } = data
  // A team that's back together has nothing left to do here.
  const teams = before.filter(({ people }) => people.some(({ standing }) => standing.state !== 'teammate'))
  if (!teams.length) return null
  const room = team ? team.sizeGoal - team.members.length : hackathon.teamMax - 1
  return (
    <section className={styles.before} aria-labelledby="before">
      <h2 id="before">{BEFORE.title}</h2>
      {teams.map(({ hackathon: past, people }) => {
        const free = people.filter((person) => person.standing.state === 'none' && !blockedBy(person, data)).length
        const busy = `again-${past.id}`
        return (
          <div key={past.id} role="group" aria-label={past.name}>
            <div className={styles.beforeHead}>
              <p>
                {past.name} <span className={ui.small}>{formatRange(past.starts, past.ends)}</span>
              </p>
              {free > 1 && free <= room && (
                <button type="button" className={styles.tool} disabled={act.busy !== null} onClick={() => void act.act(busy, () => api(`/home/hackathons/${hackathon.id}/requests/again`, { body: { hackathon: past.id } }))}>
                  {act.busy === busy ? BEFORE.busy : BEFORE.all(free)}
                </button>
              )}
            </div>
            <ul role="list">
              {people.map((person) => (
                <Mate key={person.id} person={person} data={data} act={act} openHref={openHref} />
              ))}
            </ul>
          </div>
        )
      })}
    </section>
  )
}
