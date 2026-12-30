import type { ReactNode } from 'react'
import type { Person } from '../../shared/home'
import { yearName, type Pace } from '../../shared/match'
import ui from '../components/ui.module.css'
import { PERSON, PROMPT_COPY } from '../content/studentHome'
import { GalleryStrip } from './Gallery'
import { DiscordIcon, GitHubIcon, InstagramIcon, LinkedInIcon, XIcon } from './icons'
import { Avatar, PaceMark, Tile } from './parts'
import styles from './student.module.css'

/** A part of the card. Every one has the same heading. */
export const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className={styles.sheetPart}>
    <h3>{title}</h3>
    {children}
  </section>
)

export const Tags = ({ items }: { items: readonly string[] }) => (
  <ul className={styles.tags}>
    {items.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </ul>
)

/** Under a name, always in this order and each on its own line: pronouns, year, major. */
export const WhoLines = ({ pronouns, year, major }: { pronouns?: string; year: string; major: string }) => (
  <div className={`${ui.small} ${styles.whoLines}`}>
    {pronouns && <p>{pronouns}</p>}
    {year && <p>{yearName(year)}</p>}
    {major && <p>{major}</p>}
  </div>
)

/** Major, year, how they go at a weekend and whether they've room: a label and its answer on each line. */
export function WhoFacts({ year, major, pace, room }: { year: string; major: string; pace?: Pace; room?: number }) {
  const facts: [string, ReactNode][] = [
    [PERSON.major, major],
    [PERSON.year, yearName(year)],
    [PERSON.pace, pace && <PaceMark key="pace" pace={pace} label />],
    [PERSON.team, room !== undefined && PERSON.after(room)],
  ]
  return (
    <dl className={styles.whoFacts}>
      {facts.map(
        ([label, value]) =>
          value && (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ),
      )}
    </dl>
  )
}

/** The line they picked, as a heading like any other, and how they finished it. */
export const Quote = ({ person: { icebreaker, answer } }: { person: Pick<Person, 'icebreaker' | 'answer'> }) =>
  icebreaker && answer ? (
    <Part title={PROMPT_COPY[icebreaker]}>
      <p className={styles.written}>{answer}</p>
    </Part>
  ) : null

export const SkillList = ({ items }: { items: readonly string[] }) => (
  <ol className={styles.skills}>
    {items.map((skill, index) => (
      <li key={index}>{skill}</li>
    ))}
  </ol>
)

/** How to reach someone: a line for each place, its mark and their name there. Discord has no page to open. */
function Reach({ person: { linkedin, instagram, x, github, discord } }: { person: Person }) {
  const pages = [
    { site: 'LinkedIn', href: linkedin, name: 'LinkedIn', icon: <LinkedInIcon /> },
    { site: 'GitHub', href: github, name: github.replace(/\/$/, '').split('/').at(-1), icon: <GitHubIcon /> },
    { site: 'Instagram', href: instagram && `https://www.instagram.com/${instagram}/`, name: instagram, icon: <InstagramIcon /> },
    { site: 'X', href: x && `https://x.com/${x}`, name: x, icon: <XIcon /> },
  ].filter(({ href }) => href)
  if (!pages.length && !discord) return null
  return (
    <ul className={styles.places} role="list">
      {discord && (
        <li>
          <DiscordIcon />
          <span className={ui.srOnly}>{PERSON.discord}: </span>
          {discord}
        </li>
      )}
      {pages.map(({ site, href, name, icon }) => (
        <li key={site}>
          <a href={href} target="_blank" rel="noopener noreferrer" title={site}>
            {icon}
            {name !== site && <span className={ui.srOnly}>{site}: </span>}
            {name}
            <span className={ui.srOnly}> (opens in a new tab)</span>
          </a>
        </li>
      ))}
    </ul>
  )
}

/**
 * Someone's card in full. Who they are is down the left: their picture, their name, the facts, what
 * you can do and how to reach them. What they say is beside it, most useful first to someone
 * deciding whether to ask: about them, why you'd fit, what they can do, what they want.
 */
export function ProfileSheet({
  person,
  titleId,
  email,
  reasons = [],
  planned = true,
  actions,
  foot,
}: {
  person: Person
  titleId?: string
  email?: string
  reasons?: string[]
  /** False until they've said how they go at one and who they want: then the card leaves both out. */
  planned?: boolean
  /** What you can do about them, under who they are. */
  actions?: ReactNode
  foot?: ReactNode
}) {
  return (
    <div className={styles.sheet}>
      <header className={styles.identity}>
        <Tile name={person.name} photo={person.photo} pace={planned ? person.pace : undefined} />
        <div>
          <h2 id={titleId} className={ui.sectionTitle}>
            {person.name}
          </h2>
          {person.pronouns && <p>{person.pronouns}</p>}
        </div>
        <WhoFacts year={person.year} major={person.major} {...(planned && { pace: person.pace, room: person.room })} />
        {actions && <div className={styles.actions}>{actions}</div>}
        <Reach person={person} />
        {email && (
          <a className={ui.textLink} href={`mailto:${email}`}>
            {email}
          </a>
        )}
        {person.teammates.length > 0 && (
          <Part title={PERSON.teammates}>
            <ul className={styles.mates}>
              {person.teammates.map(({ id, name, photo }) => (
                <li key={id}>
                  <Avatar name={name} photo={photo} />
                  <span>{name}</span>
                </li>
              ))}
            </ul>
          </Part>
        )}
      </header>

      <div className={styles.about}>
        {person.bio && (
          <Part title={PERSON.about}>
            <p className={styles.written}>{person.bio}</p>
          </Part>
        )}
        {reasons.length > 0 && (
          <Part title={PERSON.fit}>
            <ul className={styles.reasons}>
              {reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </Part>
        )}
        <div className={styles.pair}>
          {person.skills.length > 0 && (
            <Part title={PERSON.skills}>
              <SkillList items={person.skills} />
            </Part>
          )}
          {person.brings.length > 0 && (
            <Part title={PERSON.brings}>
              <Tags items={person.brings} />
            </Part>
          )}
        </div>
        <div className={styles.pair}>
          {person.wants && person.room > 0 && (
            <Part title={PERSON.looking}>
              <p className={styles.written}>{person.wants}</p>
            </Part>
          )}
          {person.hopes && (
            <Part title={PERSON.hopes}>
              <p className={styles.written}>{person.hopes}</p>
            </Part>
          )}
        </div>
        <Quote person={person} />
        {person.projects.length > 0 && (
          <Part title={PERSON.gallery}>
            <GalleryStrip projects={person.projects} name={person.name} />
          </Part>
        )}
        {foot}
      </div>
    </div>
  )
}
