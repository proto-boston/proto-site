import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { BoardPerson } from '../../shared/api'
import { Link, useLoaderData, useLocation } from 'react-router'
import { AboutTeam } from '../components/AboutTeam'
import { JoinForm } from '../components/JoinForm'
import { JoinPiece } from '../components/JoinPiece'
import motion from '../components/motion/motion.module.css'
import { useReveal } from '../components/motion/useReveal'
import { Picture } from '../components/Picture'
import { ProgramMark } from '../components/ProgramMark'
import { RoleList } from '../components/RoleList'
import ui from '../components/ui.module.css'
import { ABOUT_INTRO, DIFFERENT, INVOLVED, MANIFESTO, PROGRAMS, TEAM, type Program } from '../content/about'
import { JOIN_CTA } from '../content/home'
import { JOIN_THANKS } from '../content/join'
import { CONTACT_EMAIL } from '../content/legal'
import { BRAND } from '../content/site'
import type { AboutData } from '../lib/content'
import { nextFor, nextWhen, photoFor, shortTitle } from '../lib/aboutNext'
import { formatDay } from '../lib/dates'
import { ideaFrom } from '../lib/idea'
import { NOTHING, progress, sameAnswers, type Answers } from '../lib/joinAnswers'
import { roleIsOpen } from '../lib/roles'
import { scrollPageTo } from '../lib/smoothScroll'
import styles from './About.module.css'

/** How many open roles are named on the page; the rest are a link away, on the board page. */
const ROLES_SHOWN = 3

/** A step's number. The order is the point here: each step is a little more than the last. */
const numbered = (index: number) => String(index + 1).padStart(2, '0')

/**
 * What Proto is, said straight, for someone new. The headline and lede stand on the field, a
 * planet's edge under a night sky. Then, on harbor: the idea in four large lines, what makes it
 * different as four figures across, everything it runs (the three nights as a timetable, each
 * with when the next one is, photos from nights that have happened, then what's in between, four
 * across, each with its picture printed in the field's cells), who runs it
 * (their faces and one sentence from the board), how to get more involved (three steps, and the
 * roles open now), and the ask with the sign-up itself beside it. Every photo is the portal's: none are kept in the site.
 */
export function About() {
  // Without the board, the roles and the events (they couldn't load) there's no telling who runs
  // it, which roles are open or what's on next, so none of that is said; the way to the roles stays.
  const data = useLoaderData<AboutData | null>()
  const open = data ? data.roles.filter(roleIsOpen) : []
  const revealRef = useReveal<HTMLDivElement>()
  // The sign-up at the foot of the page: what's been answered (the picture beside it builds with
  // it), and once sent, their first name for the thanks.
  const [answers, setAnswers] = useState<Answers>(NOTHING)
  const [joined, setJoined] = useState<string | null>(null)
  const joinRef = useRef<HTMLElement>(null)
  // An idea typed on the landing comes along with the link here, and starts the last answer off.
  const idea = ideaFrom(useLocation().state)
  const { pieces, built, ready } = progress(answers)
  // Sent: the section comes back to its top, so the picture is in view as the piece goes in (on a
  // phone it's above the form).
  useEffect(() => {
    const title = joinRef.current?.querySelector('h2')
    if (joined !== null && title) scrollPageTo(title)
  }, [joined])

  return (
    <div className={`${ui.page} ${styles.page}`}>
      <title>{`${ABOUT_INTRO.tab} · ${BRAND.fullName}`}</title>

      {/* The first screen: the title and lede in the night sky, over the planet's edge, which the
          field draws in the foot of the screen (pageGround's about). The harbor starts under it. */}
      <header className={`${ui.intro} ${styles.first}`} data-spread data-ground-after="">
        <div className={ui.introHead}>
          <h1 className={ui.introTitle} data-fog-clear>
            {ABOUT_INTRO.title}
          </h1>
        </div>
        <div className={ui.introSide}>
          <p className={ui.introLede} data-fog-clear>
            {ABOUT_INTRO.lede}
          </p>
        </div>
      </header>

      <div ref={revealRef} className={`${motion.reveal} ${styles.lit}`}>
        {/* A sky held behind the page as it scrolls: the field's dots, faint, and a few stars. */}
        <div className={styles.sky} aria-hidden="true">
          <span className={styles.dots} />
          <span className={styles.stars} />
        </div>

        {/* The idea, in four large lines, the words they turn on in the tracks' colours. */}
        <section className={styles.idea} aria-label={MANIFESTO.label} data-reveal="rise">
          {MANIFESTO.lines.map((line, index) => (
            <p key={index} className={styles.line}>
              {line.map(([text, hue], at) => (
                <span key={at} data-hue={hue} className={hue ? styles.turn : undefined}>
                  {text}
                </span>
              ))}
            </p>
          ))}
        </section>

        {/* What makes it different, to take in at a glance: four figures across, each in its colour
            over a hairline, a few words under it. */}
        <section className={styles.section} aria-labelledby="different">
          <h2 id="different" className={`${ui.sectionTitle} ${styles.head}`} data-reveal="rise">
            {DIFFERENT.title}
          </h2>
          <ul className={styles.figures}>
            {DIFFERENT.figures.map((item, index) => (
              <li key={item.figure} className={styles.figure} data-hue={item.hue} data-reveal="rise" style={{ '--d': `${index * 90}ms` } as CSSProperties}>
                <span className={styles.figureMark}>{item.figure}</span>
                <span className={styles.figureLabel}>{item.label}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Everything we run, in two tiers so it reads as a few things and not a list: the three
            kinds of night as rows, then what's there in between, four across. */}
        <section className={styles.section} aria-labelledby="programs">
          <header className={`${ui.sectionHead} ${styles.head}`} data-reveal="rise">
            <h2 id="programs" className={ui.sectionTitle}>
              {PROGRAMS.title}
            </h2>
            <p className={ui.sectionLede}>{PROGRAMS.lede}</p>
          </header>

          <ul className={`${ui.rows} ${styles.nights}`}>
            {PROGRAMS.nights.map((night) => (
              <NightRow key={night.name} night={night} next={data ? nextFor(night.name, data.events) : undefined} />
            ))}
          </ul>

          {data && <NightPhotos photos={PROGRAMS.nights.flatMap((night) => photoFor(night.name, data.events) ?? [])} />}

          <h3 className={`${ui.name} ${styles.betweenTitle}`} data-reveal="rise">
            {PROGRAMS.betweenTitle}
          </h3>
          <ul className={styles.between}>
            {PROGRAMS.between.map((part, index) => (
              <li key={part.name} className={styles.part} data-hue={part.hue} data-reveal="rise" style={{ '--d': `${index * 90}ms` } as CSSProperties}>
                <ProgramMark program={part.name} hue={part.hue} className={styles.partMark} />
                <h4 className={ui.name}>
                  <Link className={styles.stretch} to={part.where.href}>
                    {part.name}
                  </Link>
                </h4>
                <p className={ui.small}>{part.when}</p>
                <p className={styles.text}>{part.text}</p>
                {part.soon && <p className={styles.soon}>{part.soon}</p>}
              </li>
            ))}
          </ul>
        </section>

        {/* Who runs it: the people, in one sentence from the board (AboutTeam), how it stands with
            BU, and the way to reach us. */}
        <Row id="team" title={TEAM.title}>
          {data && <Faces people={data.seats.flatMap((seat) => seat.people)} />}
          {data?.seats.some((seat) => seat.people.length > 0) && <AboutTeam seats={data.seats} />}
          <p className={styles.text}>{TEAM.standing}</p>
          <p className={styles.links}>
            <Link className={ui.textLink} to={TEAM.board.href}>
              {TEAM.board.label}
            </Link>
            <span className={styles.contact}>
              {TEAM.contact}{' '}
              <a className={ui.textLink} href={`mailto:${CONTACT_EMAIL}`}>
                {CONTACT_EMAIL}
              </a>
            </span>
          </p>
        </Row>

        {/* How to get more involved: three steps across, each a little more than the last, and
            under them the roles open now, set as the board page sets them. */}
        <section id={INVOLVED.id} className={styles.section} aria-labelledby="involved-title">
          <header className={`${ui.sectionHead} ${styles.head}`} data-reveal="rise">
            <h2 id="involved-title" className={ui.sectionTitle}>
              {INVOLVED.title}
            </h2>
            <p className={ui.sectionLede}>{INVOLVED.lede}</p>
          </header>

          <ol className={styles.steps}>
            {INVOLVED.steps.map((step, index) => (
              <li key={step.name} className={styles.step} data-hue={step.hue} data-reveal="rise" style={{ '--d': `${index * 120}ms` } as CSSProperties}>
                <span className={styles.number} aria-hidden="true">
                  {numbered(index)}
                </span>
                <h3 className={ui.name}>{step.name}</h3>
                <p className={styles.text}>{step.text}</p>
                {step.where && (
                  <Link className={ui.textLink} to={step.where.href}>
                    {step.where.label}
                  </Link>
                )}
                {/* The last step is the roles: named under the steps when any are open. */}
                {index === INVOLVED.steps.length - 1 && data && open.length === 0 && <p className={styles.text}>{INVOLVED.none}</p>}
                {index === INVOLVED.steps.length - 1 && (
                  <Link className={ui.textLink} to={INVOLVED.roles.href}>
                    {open.length > 0 ? INVOLVED.all(open.length) : INVOLVED.roles.label}
                  </Link>
                )}
              </li>
            ))}
          </ol>

          {open.length > 0 && (
            <div className={styles.roles} data-reveal="rise">
              <h3 className={ui.small}>{INVOLVED.rolesLabel}</h3>
              <RoleList roles={open.slice(0, ROLES_SHOWN)} />
            </div>
          )}
        </section>

        {/* The ask, and the sign-up itself right there: no page to go to first. */}
        <section ref={joinRef} className={styles.row} aria-labelledby="join" data-reveal="rise">
          <div className={`${styles.rowBody} ${styles.joinAsk}`}>
            <h2 id="join" className={ui.sectionTitle}>
              {JOIN_CTA.title}
            </h2>
            <p className={styles.ask}>{JOIN_CTA.lede}</p>
            <div className={styles.joinPicture}>
              <JoinPiece pieces={pieces} built={built} ready={ready} sent={joined !== null} />
            </div>
          </div>
          {joined === null ? (
            <JoinForm
              idea={idea || undefined}
              onSent={setJoined}
              onAnswers={(next) => setAnswers((was) => (sameAnswers(was, next) ? was : next))} />
          ) : (
            <div className={styles.joined} role="status">
              <h3 className={ui.name}>{JOIN_THANKS.title}</h3>
              <p className={styles.ask}>{JOIN_THANKS.text(joined)}</p>
              <Link className={ui.textLink} to={JOIN_THANKS.link.href}>
                {JOIN_THANKS.link.label}
              </Link>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

/** A section as one line of the page: its title at the left, what it says at the right. */
function Row({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className={styles.row} aria-labelledby={id} data-reveal="rise">
      <h2 id={id} className={ui.sectionTitle}>
        {title}
      </h2>
      <div className={styles.rowBody}>{children}</div>
    </section>
  )
}

/** The people who run it, by their portal photos: only those who have one, each once. */
function Faces({ people }: { people: readonly BoardPerson[] }) {
  const seen = new Set<string>()
  const shown = people.filter((person) => person.photo && !seen.has(person.name) && seen.add(person.name))
  if (shown.length === 0) return null
  return (
    <ul className={styles.faces}>
      {shown.map((person) => (
        <li key={person.id}>
          <Picture src={person.photo} alt={person.name} name={person.name} shape={1} className={styles.face} />
        </li>
      ))}
    </ul>
  )
}

/**
 * One kind of night, as a line of a timetable: how often, in its colour, over its name; what it is;
 * and when the next one is, from the calendar. The whole row is the link.
 */
function NightRow({ night, next }: { night: Program; next: ReturnType<typeof nextFor> }) {
  return (
    <li className={styles.night} data-hue={night.hue} data-reveal="rise">
      <div className={styles.nightName}>
        <p className={styles.cadence}>{night.when}</p>
        <h3 className={ui.name}>
          <Link className={styles.stretch} to={night.where.href}>
            {night.name}
          </Link>
        </h3>
      </div>
      <div className={styles.nightBody}>
        <p className={styles.text}>{night.text}</p>
        {night.points.length > 0 && (
          <ul className={styles.points}>
            {night.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        )}
      </div>
      <div className={styles.nightNext}>
        <span className={ui.small}>{PROGRAMS.nextUp}</span>
        <span className={styles.when}>{next ? nextWhen(next) : PROGRAMS.noDate}</span>
        <span className={styles.where}>{night.where.label}</span>
      </div>
    </li>
  )
}

/** Photos from nights that have happened, from their galleries in the portal: one wide, or a few side by side. */
function NightPhotos({ photos }: { photos: readonly NonNullable<ReturnType<typeof photoFor>>[] }) {
  if (photos.length === 0) return null
  return (
    <div className={styles.photos} style={{ '--count': photos.length } as CSSProperties} data-reveal="rise">
      {photos.map((photo) => (
        <figure key={photo.src} className={styles.photo}>
          <Picture src={photo.src} alt={shortTitle(photo.event.title)} name={shortTitle(photo.event.title)} shape={photos.length === 1 ? 2.4 : 1.5} />
          <figcaption className={ui.small}>{PROGRAMS.photo(shortTitle(photo.event.title), formatDay(photo.event.date))}</figcaption>
        </figure>
      ))}
    </div>
  )
}
