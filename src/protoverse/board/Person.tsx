import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { LIMITS } from '../../../shared/match'
import ui from '../../components/ui.module.css'
import { ASK, BOARD, PERSON } from '../../content/protoverseBoard'
import { api } from '../../lib/api'
import { hackathonPath } from '../../student/data'
import styles from '../board.module.css'
import type { Member } from '../cast'
import { useVerse } from '../context'
import { useBoard, useChange, useSome } from './boardContext'
import { askedKey, canAsk, sideOf } from './logic'
import { Body, Face, Missing, More, Picks, PostRow, Problem, ProjectRow, To, Words } from './pieces'
import { glad } from './world'

/** One student: what they're into and making, what they've said, and a way to team up with them. */
export function Person({ id }: { id: number }) {
  const { cast, me } = useVerse()
  const at = cast.at.get(id) ?? -1
  const them = cast.people[at]
  const said = useSome('posts', cast.posts.filter(({ person }) => person === id), 3)
  if (!them) return <Missing what="person" />
  const mine = at === cast.mine
  const going = them.going.flatMap(({ hackathon, team, open }) => {
    const one = cast.hackathons.find((item) => item.id === hackathon)
    return one ? [{ ...one, team: cast.teams.find((item) => item.id === team) ?? null, open }] : []
  })
  return (
    <Body>
      <header className={styles.person}>
        <Face person={at} scale={4} />
        <div>
          <h2>{them.name}</h2>
          {them.interests.length > 0 && (
            <ul className={styles.topics} aria-label={PERSON.into}>
              {them.interests.map((topic) => (
                <li key={topic}>
                  <To view={{ on: 'island', by: 'interests', key: topic }}>{topic}</To>
                </li>
              ))}
            </ul>
          )}
        </div>
      </header>
      {mine ? (
        <To className={ui.secondary} view={{ on: 'you' }}>
          {PERSON.you}
        </To>
      ) : (
        me?.can && <TeamUp them={them} at={at} />
      )}
      <section>
        <h3>{PERSON.making}</h3>
        {them.making.length ? (
          <ul className={styles.projects}>
            {them.making.map((place) => (
              <ProjectRow key={cast.made[place].key} made={cast.made[place]} />
            ))}
          </ul>
        ) : (
          <p className={styles.soft}>{PERSON.noProjects}</p>
        )}
      </section>
      {said.some.length > 0 && (
        <section>
          <h3>{PERSON.posts}</h3>
          <ul className={styles.posts}>
            {said.some.map((post) => (
              <PostRow key={post.id} post={post} by={false} />
            ))}
          </ul>
          <More of={said} />
        </section>
      )}
      {going.length > 0 && (
        <section>
          <h3>{PERSON.going}</h3>
          <ul className={styles.going}>
            {going.map(({ id: hackathon, name, team, open }) => (
              <li key={hackathon}>
                <To className={styles.cover} view={{ on: 'island', by: 'hackathons', key: String(hackathon) }}>
                  {name}
                </To>
                {me?.can && <span>{team ? (team.room > 0 ? PERSON.onTeam(team.name) : PERSON.full) : open ? PERSON.looking : ''}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {/* Their whole card is in the directory of a hackathon they're going to. */}
      {me?.can && !mine && going[0] && (
        <Link className={styles.link} to={hackathonPath(going[0], `?who=${id}`)}>
          {PERSON.profile}
        </Link>
      )}
    </Body>
  )
}

/** Ask someone to join you, or to let you join them. The same request as in the Directory. */
function TeamUp({ them, at }: { them: Member; at: number }) {
  const { cast, world } = useVerse()
  const { intent, viewKey, asked, markAsked } = useBoard()
  const meant = intent?.to === viewKey && intent.hackathon !== undefined ? intent.hackathon : null
  const [open, setOpen] = useState<boolean | null>(meant !== null || null)
  const [chosen, setChosen] = useState(meant)
  const [note, setNote] = useState('')
  const [result, setResult] = useState<string | null>(null)
  const { run, busy, doing, problem } = useChange()
  const both = cast.hackathons.filter(({ id }) => sideOf(cast, id) && them.going.some(({ hackathon }) => hackathon === id))
  const together = both.filter(({ id }) => sideOf(cast, id)?.team?.people.includes(them.id))
  const waiting = both.filter(({ id }) => asked.has(askedKey(id, them.id)) && !together.some((one) => one.id === id))
  const can = both.filter(({ id }) => canAsk(cast, at, id) && !waiting.some((one) => one.id === id) && !together.some((one) => one.id === id))
  const hackathon = can.find(({ id }) => id === chosen) ?? can[0]

  const send = async (event?: FormEvent) => {
    event?.preventDefault()
    if (busy || !hackathon) return
    const done = await run('ask', () => api<{ kind: 'sent' | 'teamed' }>(`/home/hackathons/${hackathon.id}/requests`, { body: { to: them.id, note } }))
    if (!done) return
    const { kind } = done.value
    setResult(ASK[kind](them.name, hackathon.name))
    if (kind === 'sent') markAsked(askedKey(hackathon.id, them.id))
    setOpen(false)
    setNote('')
    if (kind === 'teamed') glad(world(), at)
    else world()?.approach(at, 'wave')
  }
  const said = [...together.filter(({ name }) => result !== ASK.teamed(them.name, name)).map(({ name }) => ASK.together(name)), ...waiting.filter(({ name }) => result !== ASK.sent(them.name, name)).map(({ name }) => ASK.sent(them.name, name))]
  return (
    <div className={styles.team}>
      {said.map((line) => (
        <p key={line} className={styles.done}>
          {line}
        </p>
      ))}
      {result && (
        <p className={styles.done} data-new role="status">
          {result}
        </p>
      )}
      {hackathon && !open && (
        <button type="button" className={ui.primary} autoFocus={open === false} onClick={() => setOpen(true)}>
          {can.length === 1 ? ASK.forOne(hackathon.name) : ASK.open}
        </button>
      )}
      {hackathon && open && (
        <form className={styles.inset} onSubmit={send} onKeyDown={(event) => event.key === 'Escape' && (event.stopPropagation(), setOpen(false))}>
          {can.length > 1 ? (
            <Picks legend={ASK.which} name="hackathon" choices={can.map(({ id, name }) => ({ value: String(id), label: name }))} picked={[String(hackathon.id)]} onPick={([id]) => setChosen(Number(id))} />
          ) : (
            <p>{ASK.forOne(hackathon.name)}</p>
          )}
          <Words label={ASK.note} value={note} max={LIMITS.note} rows={2} onChange={setNote} focus onSend={send} />
          <Problem>{problem('ask')}</Problem>
          <div className={styles.buttons}>
            <button type="submit" className={ui.primary} disabled={busy !== null}>
              {doing('ask') ? ASK.sending : ASK.send}
            </button>
            <button type="button" className={styles.quiet} onClick={() => setOpen(false)}>
              {BOARD.cancel}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
