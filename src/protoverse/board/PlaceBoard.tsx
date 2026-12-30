import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { DOMAINS } from '../../../shared/match'
import ui from '../../components/ui.module.css'
import { PLACE } from '../../content/protoverseBoard'
import { DIRECTORY_PATH } from '../../content/studentHome'
import { hackathonPath, listed } from '../../student/data'
import styles from '../board.module.css'
import { type By, OPEN, questionsOn, type Step } from '../cast'
import { useVerse } from '../context'
import { TilePicture } from '../pictures'
import { useBoard, useLook, useSome } from './boardContext'
import { askedKey, canAsk, daysOf, type Fit, fitsFor, helpersOf, peopleAt, recentAt, sideOf, stepAt, teamsAt } from './logic'
import { Body, Face, JoinIn, Missing, More, Name, PostRow, To } from './pieces'

/** A place: who's here, the one thing you could usefully do, and then everything else there is. */
export function PlaceBoard({ by, id }: { by: By; id: string }) {
  const { cast, me } = useVerse()
  const { asked } = useBoard()
  const hackathon = by === 'hackathons' ? cast.hackathons.find((one) => String(one.id) === id) : undefined
  const real = id === OPEN || (by === 'interests' ? (DOMAINS as readonly string[]).includes(id) : hackathon)
  const here = peopleAt(cast, by, id)
  const step = stepAt(cast, by, id, asked)
  const list = useSome('recent', recentAt(cast, by, id), 3)
  // Visitors aren't told who's going where, so they can't be told whether this one is over, or who isn't going to any.
  if (by === 'hackathons' && !me) return <Missing what="hackathon" />
  if (!real) return <Missing what="place" />
  const making = here.filter((person) => cast.people[person].making.length > 0).length
  const title = id === OPEN ? PLACE.others[by] : (hackathon?.name ?? id)
  const line = id === OPEN ? PLACE.here(here.length) : hackathon ? PLACE.going(daysOf(hackathon.starts, hackathon.ends), here.length) : PLACE.into(here.length, making)
  const questions = by === 'interests' && id !== OPEN ? questionsOn(cast, id).filter((post) => !(step && 'post' in step && step.post.id === post.id)) : []
  return (
    <Body>
      <header className={styles.place}>
        {by === 'interests' && id !== OPEN && <TilePicture made={EMBLEM(id)} />}
        <div>
          <h2>{title}</h2>
          <p>{line}</p>
        </div>
      </header>
      {me?.can ? (
        <Next by={by} id={id} step={step} others={here.filter((person) => person !== cast.mine).length} />
      ) : (
        <Do why={PLACE.signInWhy[by]}>
          <JoinIn main label={PLACE.signIn} />
        </Do>
      )}
      {questions.length > 0 && <Questions questions={questions} />}
      {hackathon && <Teams hackathon={hackathon.id} />}
      {hackathon ? <Looking hackathon={hackathon.id} here={here} /> : <People here={here} topic={id} />}
      {list.some.length > 0 && (
        <section>
          <h3>{PLACE.recent}</h3>
          <ul className={styles.posts}>
            {list.some.map((post) => (
              <PostRow key={post.id} post={post} />
            ))}
          </ul>
          <More of={list} />
        </section>
      )}
    </Body>
  )
}

/** An interest's own tile, from the same place as a project's. */
const EMBLEM = (topic: string) => ({ key: topic, title: topic, topics: [topic], link: '', picture: '', ids: [], people: [], bright: false, liked: false })

/** The suggestion, and the button that does it. */
function Do({ why, quote, person, children }: { why?: string; quote?: string; person?: number; children: ReactNode }) {
  const { cast } = useVerse()
  const look = useLook()
  return (
    <div className={styles.do} {...(person === undefined ? {} : look(cast.people[person].id))}>
      {person !== undefined && <Face person={person} />}
      <div>
        {why && <p>{why}</p>}
        {quote && <p className={styles.quote}>{quote}</p>}
        {children}
      </div>
    </div>
  )
}

function Next({ by, id, step, others }: { by: By; id: string; step: Step | null; others: number }) {
  const { cast } = useVerse()
  const hackathon = cast.hackathons.find((one) => by === 'hackathons' && String(one.id) === id)
  if (step?.kind === 'answers') {
    return (
      <Do why={PLACE.yourQuestion} quote={step.post.text} person={cast.at.get(helpersOf(step.post).at(-1) ?? -1) ?? cast.mine}>
        <To className={ui.primary} view={{ on: 'post', id: step.post.id }}>
          {PLACE.read(step.post.replies.length)}
        </To>
      </Do>
    )
  }
  if (step?.kind === 'answer') {
    const person = cast.at.get(step.post.person)!
    return (
      <Do why={PLACE.asksYou(cast.people[person].name)} quote={step.post.text} person={person}>
        <To className={ui.primary} view={{ on: 'post', id: step.post.id }} mean={{}}>
          {PLACE.answer(cast.people[person].name)}
        </To>
        <To className={styles.link} view={{ on: 'write', topic: id }}>
          {PLACE.askToo}
        </To>
      </Do>
    )
  }
  if (step?.kind === 'team') {
    const { name, id: who } = cast.people[step.person]
    return (
      <Do why={step.brings.length ? PLACE.bringsYou(name, listed(step.brings)) : PLACE.sharesYou(name)} person={step.person}>
        <To className={ui.primary} view={{ on: 'person', id: who }} mean={{ hackathon: step.hackathon }}>
          {PLACE.team(name)}
        </To>
      </Do>
    )
  }
  if (hackathon) {
    const [why, does] = step?.kind === 'go' ? [PLACE.goWhy, PLACE.go(hackathon.name)] : step?.kind === 'teamed' ? [PLACE.teamedWhy, PLACE.teamed] : [PLACE.nobodyWhy, PLACE.nobody]
    return (
      <Do why={why}>
        <Link className={ui.primary} to={hackathonPath(hackathon)}>
          {does}
        </Link>
      </Do>
    )
  }
  if (by === 'hackathons' && cast.mine >= 0 && cast.people[cast.mine].going.length === 0) {
    return (
      <Do why={PLACE.pickWhy}>
        <Link className={ui.primary} to={DIRECTORY_PATH}>
          {PLACE.pick}
        </Link>
      </Do>
    )
  }
  if (step?.kind === 'ask') {
    return step.topic ? (
      <Do why={PLACE.askWhy(others, step.topic)}>
        <To className={ui.primary} view={{ on: 'write', topic: step.topic }}>
          {PLACE.ask}
        </To>
      </Do>
    ) : (
      <Do why={PLACE.start}>
        <To className={ui.primary} view={{ on: 'write' }}>
          {PLACE.write}
        </To>
      </Do>
    )
  }
  return null
}

function Questions({ questions }: { questions: ReturnType<typeof questionsOn> }) {
  const list = useSome('questions', questions, 4)
  return (
    <section>
      <h3>{PLACE.questions}</h3>
      <ul className={styles.posts}>
        {list.some.map((post) => (
          <PostRow key={post.id} post={post} />
        ))}
      </ul>
      <More of={list} />
    </section>
  )
}

/** Someone here: their name, a line about them, and a way to ask them when there's something to ask. */
function Someone({ person, line, hackathon }: { person: number; line: string; hackathon?: number }) {
  const { cast } = useVerse()
  const { asked } = useBoard()
  const look = useLook()
  const { id, name } = cast.people[person]
  const was = hackathon !== undefined && asked.has(askedKey(hackathon, id))
  return (
    <li {...look(id)}>
      <Face person={person} />
      <div>
        <Name id={id} className={styles.cover} />
        {line && <p>{line}</p>}
      </div>
      {was ? (
        <span className={styles.was}>{PLACE.was}</span>
      ) : (
        hackathon !== undefined &&
        canAsk(cast, person, hackathon) && (
          <To className={styles.ask} view={{ on: 'person', id }} mean={{ hackathon }} label={PLACE.askThem(name)}>
            {PLACE.ask1}
          </To>
        )
      )}
    </li>
  )
}

function People({ here, topic }: { here: readonly number[]; topic: string }) {
  const { cast } = useVerse()
  // Whoever has something to show comes first, and whoever is into this above anything else.
  const rank = (person: number) => Number(cast.people[person].making.length === 0) * 10 + Math.max(0, cast.people[person].interests.indexOf(topic))
  const list = useSome('people', here.filter((person) => person !== cast.mine).toSorted((a, b) => rank(a) - rank(b)), 6)
  if (!list.some.length) return null
  return (
    <section>
      <h3>{PLACE.people}</h3>
      <ul className={styles.people}>
        {list.some.map((person) => (
          <Someone key={person} person={person} line={cast.people[person].making.length ? PLACE.making(cast.made[cast.people[person].making[0]].title) : ''} />
        ))}
      </ul>
      <More of={list} />
    </section>
  )
}

/** Those still looking, whoever would add the most to your side first. */
function Looking({ hackathon, here }: { hackathon: number; here: readonly number[] }) {
  const { cast, me } = useVerse()
  const alone = (person: number) => cast.people[person].going.some((one) => one.hackathon === hackathon && one.team === null)
  const best = fitsFor(cast, hackathon).filter(({ person }) => alone(person))
  const rest = here.filter((person) => person !== cast.mine && alone(person) && !best.some((fit) => fit.person === person) && (!me?.can || cast.people[person].going.some((one) => one.hackathon === hackathon && one.open)))
  const all: Fit[] = [...best, ...rest.map((person) => ({ person, brings: [], shares: [] }))]
  const list = useSome('looking', all, 6)
  if (!list.some.length) return null
  return (
    <section>
      <h3>{me?.can ? PLACE.looking : PLACE.everyone}</h3>
      <ul className={styles.people}>
        {list.some.map(({ person, brings, shares }) => (
          <Someone key={person} person={person} hackathon={hackathon} line={brings.length ? PLACE.brings(listed(brings)) : shares.length ? PLACE.shares(listed(shares)) : listed(cast.people[person].interests)} />
        ))}
      </ul>
      <More of={list} />
    </section>
  )
}

function Teams({ hackathon }: { hackathon: number }) {
  const { cast } = useVerse()
  const look = useLook()
  const list = useSome('teams', teamsAt(cast, hackathon), 4)
  const mine = sideOf(cast, hackathon)?.team?.id
  if (!list.some.length) return null
  return (
    <section>
      <h3>{PLACE.teams}</h3>
      <ul className={styles.teams}>
        {list.some.map((team) => {
          const people = team.people.flatMap((id) => cast.at.get(id) ?? [])
          const first = cast.people[people[0]]
          return (
            <li key={team.id} {...look(first.id)}>
              <h4>{team.name || (team.id === mine ? PLACE.yourTeam : PLACE.unnamed(first.name))}</h4>
              <p className={styles.room} data-full={team.room === 0 || undefined}>
                {Array.from({ length: Math.min(team.room, 6) }, (_, spot) => (
                  <i key={spot} aria-hidden="true" />
                ))}
                {PLACE.room(team.room)}
              </p>
              <ul className={styles.names}>
                {people.map((person) => (
                  <li key={person}>
                    <Face person={person} scale={1} />
                    <Name id={cast.people[person].id} />
                  </li>
                ))}
              </ul>
              {canAsk(cast, people[0], hackathon) && (
                <To className={styles.ask} view={{ on: 'person', id: first.id }} mean={{ hackathon }} label={PLACE.askThem(first.name)}>
                  {PLACE.ask1}
                </To>
              )}
            </li>
          )
        })}
      </ul>
      <More of={list} />
    </section>
  )
}
