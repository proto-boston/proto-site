import type { ReactNode } from 'react'
import type { Person } from '../../shared/home'
import { yearName } from '../../shared/match'
import ui from '../components/ui.module.css'
import { GOAL_COPY, PERSON, PROMPT_COPY } from '../content/studentHome'
import { DiscordIcon, GitHubIcon, LinkedInIcon } from './icons'
import { Badge, Facts, Pace, Tile } from './parts'
import styles from './student.module.css'

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

const Tags = ({ items }: { items: readonly string[] }) => (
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

/** Their bio, and the line they finished. */
export const Words = ({ person }: { person: Pick<Person, 'bio' | 'icebreaker' | 'answer'> }) => (
  <>
    {person.bio && <p className={styles.bio}>{person.bio}</p>}
    {person.icebreaker && person.answer && (
      <div className={styles.quote}>
        <p>{PROMPT_COPY[person.icebreaker]}</p>
        <p>“{person.answer}”</p>
      </div>
    )}
  </>
)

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

/**
 * Someone's profile, laid out like Hack the North's: their bio, a line they finished, their skills, and
 * what they say about this weekend; beside it their picture, how to reach them and what you can do.
 */
export function ProfileSheet({ person, titleId, email, reasons = [], side, foot }: { person: Person; titleId?: string; email?: string; reasons?: string[]; side?: ReactNode; foot?: ReactNode }) {
  const looking = person.room > 0 && (person.wants !== '' || person.needs.length > 0)
  return (
    <div className={styles.sheet}>
      <header className={styles.dialogHead}>
        <h2 id={titleId} className={ui.sectionTitle}>
          {person.name}
        </h2>
        <Pace goal={person.goal} label />
      </header>

      <aside className={styles.dialogSide}>
        <Tile name={person.name} photo={person.photo} goal={person.goal} />
        <div className={styles.dialogWho}>
          <p className={styles.sideName}>{person.name}</p>
          <Badge person={person} long />
        </div>
        <div className={styles.dialogReach}>
          <WhoLines pronouns={person.pronouns} year={person.year} major={person.major} />
          {(person.linkedin || person.github) && (
            <span className={styles.iconLinks}>
              {person.linkedin && (
                <IconLink href={person.linkedin} label="LinkedIn">
                  <LinkedInIcon />
                </IconLink>
              )}
              {person.github && (
                <IconLink href={person.github} label="GitHub">
                  <GitHubIcon />
                </IconLink>
              )}
            </span>
          )}
        </div>
        {person.discord && (
          <p className={styles.handle}>
            <DiscordIcon />
            <span className={ui.srOnly}>{PERSON.discord}: </span>
            {person.discord}
          </p>
        )}
        {email && (
          <a className={ui.textLink} href={`mailto:${email}`}>
            {email}
          </a>
        )}
        {side}
      </aside>

      <div className={styles.dialogMain}>
        <Words person={person} />
        <dl className={styles.card}>
          <Fact label={PERSON.skills}>
            <SkillList items={person.skills.length ? person.skills : person.brings} />
          </Fact>
          {/* The parts the filters go by, when the skills above are in their own words. */}
          {person.skills.length > 0 && (
            <Fact label={PERSON.brings}>
              <Facts items={person.brings} />
            </Fact>
          )}
          <Fact label={PERSON.interests}>
            <Tags items={person.topics} />
          </Fact>
          <Fact label={PERSON.why}>{person.why || GOAL_COPY[person.goal].text}</Fact>
          {person.building && <Fact label={PERSON.idea}>{person.building}</Fact>}
          {looking && (
            <Fact label={PERSON.looking}>
              {person.wants && <p>{person.wants}</p>}
              {person.needs.length > 0 && (
                <p className={person.wants ? ui.small : undefined}>
                  <Facts items={person.needs} />
                </p>
              )}
            </Fact>
          )}
          {person.teammates.length > 0 && (
            <Fact label={PERSON.others}>
              <Tags items={person.teammates} />
            </Fact>
          )}
          {reasons.length > 0 && (
            <Fact label={PERSON.fit}>
              {reasons.map((reason) => (
                <p key={reason}>{reason}.</p>
              ))}
            </Fact>
          )}
        </dl>
        {foot}
      </div>
    </div>
  )
}
