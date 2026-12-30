import type { ReactNode } from 'react'
import type { Person } from '../../shared/home'
import { yearName } from '../../shared/match'
import ui from '../components/ui.module.css'
import { PERSON, PROMPT_COPY } from '../content/studentHome'
import { GalleryStrip } from './Gallery'
import { DiscordIcon, GitHubIcon, InstagramIcon, LinkedInIcon, XIcon } from './icons'
import { Avatar, Badge, PaceMark, Tile } from './parts'
import styles from './student.module.css'

/** A part of the card under its own heading. */
const Part = ({ title, children }: { title: string; children: ReactNode }) => (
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

/** The line they picked and how they finished it. */
export const Quote = ({ person: { icebreaker, answer } }: { person: Pick<Person, 'icebreaker' | 'answer'> }) =>
  icebreaker && answer ? (
    <div className={styles.quote}>
      <p>{PROMPT_COPY[icebreaker]}</p>
      <p>“{answer}”</p>
    </div>
  ) : null

export const SkillList = ({ items }: { items: readonly string[] }) => (
  <ol className={styles.skills}>
    {items.map((skill, index) => (
      <li key={index}>{skill}</li>
    ))}
  </ol>
)

const IconLink = ({ href, label, children }: { href: string; label: string; children: ReactNode }) => (
  <a className={styles.iconLink} href={href} title={label} target="_blank" rel="noopener noreferrer">
    {children}
    <span className={ui.srOnly}>{label} (opens in a new tab)</span>
  </a>
)

/** How to reach someone: a mark for each place they have a page, then their Discord name, which has none. */
function Reach({ person: { linkedin, instagram, x, github, discord } }: { person: Person }) {
  return (
    <>
      {(linkedin || instagram || x || github) && (
        <div className={styles.iconLinks}>
          {linkedin && (
            <IconLink href={linkedin} label="LinkedIn">
              <LinkedInIcon />
            </IconLink>
          )}
          {instagram && (
            <IconLink href={`https://www.instagram.com/${instagram}/`} label="Instagram">
              <InstagramIcon />
            </IconLink>
          )}
          {x && (
            <IconLink href={`https://x.com/${x}`} label="X">
              <XIcon />
            </IconLink>
          )}
          {github && (
            <IconLink href={github} label="GitHub">
              <GitHubIcon />
            </IconLink>
          )}
        </div>
      )}
      {discord && (
        <p className={styles.handle}>
          <DiscordIcon />
          <span className={ui.srOnly}>{PERSON.discord}: </span>
          {discord}
        </p>
      )}
    </>
  )
}

/**
 * Someone's card in full. What they say about themselves is on the left; on the right their picture,
 * what you can do, how to reach them and who they're with. What they've made is under both.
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
  /** What you can do about them, beside how many people they're after. */
  actions?: ReactNode
  foot?: ReactNode
}) {
  return (
    <div className={styles.sheet}>
      <header className={styles.dialogHead}>
        <h2 id={titleId} className={ui.sectionTitle}>
          {person.name}
        </h2>
        {planned && <PaceMark pace={person.pace} label />}
        <WhoLines pronouns={person.pronouns} year={person.year} major={person.major} />
      </header>

      <div className={styles.dialogMain}>
        {person.bio && <p className={styles.bio}>{person.bio}</p>}
        <Quote person={person} />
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
        {person.hopes && (
          <Part title={PERSON.hopes}>
            <p className={styles.written}>{person.hopes}</p>
          </Part>
        )}
        {person.wants && person.room > 0 && (
          <Part title={PERSON.looking}>
            <p className={styles.written}>{person.wants}</p>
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
      </div>

      <aside className={styles.dialogSide}>
        <Tile name={person.name} photo={person.photo} pace={planned ? person.pace : undefined} />
        <div className={styles.actions}>
          {planned && <Badge person={person} long />}
          {actions}
        </div>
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
      </aside>

      {(person.projects.length > 0 || foot) && (
        <div className={styles.dialogFoot}>
          {person.projects.length > 0 && (
            <Part title={PERSON.gallery}>
              <GalleryStrip projects={person.projects} name={person.name} />
            </Part>
          )}
          {foot}
        </div>
      )}
    </div>
  )
}
