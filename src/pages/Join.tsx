import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useLocation } from 'react-router'
import { JoinForm } from '../components/JoinForm'
import { JoinPiece } from '../components/JoinPiece'
import motion from '../components/motion/motion.module.css'
import { useReveal } from '../components/motion/useReveal'
import ui from '../components/ui.module.css'
import { JOIN_FORM, JOIN_PAGE, JOIN_THANKS, PERKS, PERKS_INTRO } from '../content/join'
import { BRAND } from '../content/site'
import { NOTHING, sameAnswers, type Answers } from '../lib/joinAnswers'
import { ideaFrom } from '../lib/idea'
import { scrollPageTo } from '../lib/smoothScroll'
import styles from './Join.module.css'


/**
 * Joining, told with the landing's picture: you bring a piece. The scene is under the title and the
 * sign-up beside it, plain ruled rows with words to pick. Name, email and year each cut another
 * drawing into the record (the year once the field is picked too), the track or the skill builds
 * it, the other sets it off with a light round its rim, and sending it strikes the hub in its
 * middle: "You're in." School and what you're building are optional and move nothing. Under
 * that, what a member gets. All on the landing's dark ground.
 */
export function Join() {
  const [answers, setAnswers] = useState<Answers>(NOTHING)
  const [sent, setSent] = useState<{ firstName: string } | null>(null)
  const thanksRef = useRef<HTMLDivElement>(null)
  const revealRef = useReveal<HTMLDivElement>()
  // An idea typed on the landing comes along with the link here, and starts the last answer off.
  const idea = ideaFrom(useLocation().state)

  // Sent: the form gives way to the thanks, which takes the focus so it's read out, and the page
  // comes back up to its top (on a phone the scene is above the form) to watch the piece go in.
  useEffect(() => {
    if (!sent) return
    thanksRef.current?.focus({ preventScroll: true })
    scrollPageTo(0)
  }, [sent])

  // Name, email, and field with year each bring a piece in. Of the track and the skill, whichever
  // comes first builds the record, the whole way, and the second sets it off, ready to send.
  const pieces = Number(answers.name) + Number(answers.email) + Number(answers.field && answers.year)
  const made = Number(answers.track !== '') + Number(answers.skill)
  const built = made > 0 ? 1 : 0
  const ready = pieces === 3 && made === 2

  return (
    <div ref={revealRef} className={`${motion.reveal} ${styles.page}`}>
      <title>{`${JOIN_PAGE.tab} · ${BRAND.fullName}`}</title>
      {/* The site's own background ends at the page's top edge: it's the landing's dark ground from there. */}
      <span className={styles.groundEnd} data-ground-after="" aria-hidden="true" />

      <section className={styles.stage} aria-label={JOIN_FORM.label}>
        <div className={styles.inner} data-sent={sent ? '' : undefined}>
          {sent ? (
            <div ref={thanksRef} className={styles.head} role="status" tabIndex={-1}>
              <h1 className={ui.introTitle}>{JOIN_THANKS.title}</h1>
              <div className={styles.thanks}>
                <p className={styles.thanksText}>{JOIN_THANKS.text(sent.firstName)}</p>
                <Link className={`${ui.textLink} ${styles.more}`} to={JOIN_THANKS.link.href}>
                  {JOIN_THANKS.link.label}
                </Link>
              </div>
            </div>
          ) : (
            <div className={styles.head}>
              <h1 className={ui.introTitle}>{JOIN_PAGE.title}</h1>
            </div>
          )}

          <div className={styles.picture}>
            <JoinPiece pieces={pieces} built={built} ready={ready} sent={sent !== null} />
          </div>

          {!sent && (
            <JoinForm
              className={styles.sheet}
              idea={idea || undefined}
              onSent={(firstName) => setSent({ firstName })}
              onAnswers={(next) => setAnswers((was) => (sameAnswers(was, next) ? was : next))}
            />
          )}
        </div>
      </section>

      {/* What a member gets, ruled rows under the landing's heading. */}
      <section className={styles.get} aria-labelledby="perks">
        <header className={ui.sectionHead} data-reveal="rise">
          <h2 id="perks" className={ui.sectionTitle}>
            {PERKS_INTRO.title}
          </h2>
          <p className={ui.sectionLede}>{PERKS_INTRO.lede}</p>
        </header>
        <ul className={ui.rows}>
          {PERKS.map((perk, index) => (
            <li key={perk.title} className={styles.perk} data-reveal="rise" style={{ '--d': `${index * 70}ms` } as CSSProperties}>
              <h3 className={ui.name}>{perk.title}</h3>
              <p className={styles.perkText}>{perk.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
