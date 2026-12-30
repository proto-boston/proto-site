import { useState, type ReactNode } from 'react'
import type { Person } from '../../shared/home'
import { yearName, type Pace } from '../../shared/match'
import ui from '../components/ui.module.css'
import { PERSON } from '../content/studentHome'
import { AwardList } from './Accolades'
import { DevpostIcon, DiscordIcon, GitHubIcon, InstagramIcon, LinkedInIcon, XIcon } from './icons'
import { Avatar, PaceMark, Tile } from './parts'
import { ProjectList } from './Projects'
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

/** Who they are, under their name: a line each, and always in this order. */
export const Lines = ({ pronouns, major, year }: { pronouns: string; major: string; year: string }) => (
  <div className={styles.lines}>
    {pronouns && <p>{pronouns}</p>}
    {major && <p>{major}</p>}
    {year && <p>{yearName(year)}</p>}
  </div>
)

/** What wouldn't make sense without its label: how they go at a weekend, and whether they've room. */
export const Facts = ({ pace, room }: { pace: Pace; room?: number }) => (
  <dl className={styles.whoFacts}>
    <div>
      <dt>{PERSON.pace}</dt>
      <dd>
        <PaceMark pace={pace} label />
      </dd>
    </div>
    {room !== undefined && (
      <div>
        <dt>{PERSON.team}</dt>
        <dd>{PERSON.after(room)}</dd>
      </div>
    )}
  </dl>
)

export const SkillList = ({ items }: { items: readonly string[] }) => (
  <ol className={styles.skills}>
    {items.map((skill, index) => (
      <li key={index}>{skill}</li>
    ))}
  </ol>
)

/** How to reach someone: an icon for each place. Discord has no page to open, so its icon copies their name there. */
function Reach({ person: { linkedin, instagram, x, github, devpost, discord }, email }: { person: Person; email?: string }) {
  const [copied, setCopied] = useState('')
  const pages = [
    { site: 'LinkedIn', href: linkedin, icon: <LinkedInIcon /> },
    { site: 'GitHub', href: github, icon: <GitHubIcon /> },
    { site: 'Devpost', href: devpost, icon: <DevpostIcon /> },
    { site: 'Instagram', href: instagram && `https://www.instagram.com/${instagram}/`, icon: <InstagramIcon /> },
    { site: 'X', href: x && `https://x.com/${x}`, icon: <XIcon /> },
  ].filter(({ href }) => href)
  if (!pages.length && !discord && !email) return null
  return (
    <div className={styles.contacts}>
      <div className={styles.icons}>
        {pages.map(({ site, href, icon }) => (
          <a key={site} className={styles.iconLink} href={href} target="_blank" rel="noopener noreferrer" title={site} aria-label={`${site} (opens in a new tab)`}>
            {icon}
          </a>
        ))}
        {discord && (
          <button
            type="button"
            className={styles.iconLink}
            title={PERSON.copy(discord)}
            aria-label={PERSON.copy(discord)}
            onClick={() =>
              navigator.clipboard.writeText(discord).then(
                () => setCopied(PERSON.copied(discord)),
                () => setCopied(PERSON.copyFailed(discord)),
              )
            }
          >
            <DiscordIcon />
          </button>
        )}
      </div>
      <p role="status" className={ui.small}>
        {copied}
      </p>
      {email && (
        <a className={ui.textLink} href={`mailto:${email}`}>
          {email}
        </a>
      )}
    </div>
  )
}

/**
 * Someone's card in full. Who they are is down the left: their picture, their name, what you can do,
 * how they go at a weekend and how to reach them. What they say is beside it, most useful first to someone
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
          <Lines pronouns={person.pronouns} major={person.major} year={person.year} />
        </div>
        {actions && <div className={styles.actions}>{actions}</div>}
        {planned && <Facts pace={person.pace} room={person.room} />}
        <Reach person={person} email={email} />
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
        {person.projects.length > 0 && (
          <Part title={PERSON.projects}>
            <ProjectList projects={person.projects} />
          </Part>
        )}
        {person.awards.length > 0 && (
          <Part title={PERSON.accolades}>
            <AwardList awards={person.awards} />
          </Part>
        )}
        {foot}
      </div>
    </div>
  )
}
