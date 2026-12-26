import type { Student } from '../../shared/home'
import { paragraphs, yearName } from '../../shared/match'
import ui from '../components/ui.module.css'
import { PERSON, PROFILE } from '../content/studentHome'
import { DiscordIcon, GitHubIcon, LinkedInIcon } from './icons'
import { Facts, Tile } from './parts'
import { SkillList, Words } from './ProfileSheet'
import styles from './student.module.css'

/** Your card as it stands while you fill it in, from the same pieces the directory's profile is made
    of. What's still empty is named in a dimmer ink, so there's a card there from the start. */
export function ProfilePreview({ me }: { me: Student }) {
  const name = me.name.trim() || PROFILE.name
  // As they'll be kept: tidied, and no skill twice.
  const words = { icebreaker: me.icebreaker, bio: paragraphs(me.bio), answer: paragraphs(me.answer) }
  const skills = [...new Set(me.skills.map((skill) => skill.trim()).filter(Boolean))]
  return (
    <aside className={styles.preview} aria-label={PROFILE.preview}>
      <h2 className={ui.name}>{PROFILE.preview}</h2>
      <div className={styles.previewCard}>
        <div className={styles.previewWho}>
          <Tile name={name} photo={me.showPhoto ? me.avatarUrl : null} />
          <div>
            <p className={ui.name}>{name}</p>
            <p className={ui.small}>
              <Facts items={[me.pronouns, yearName(me.year) || PROFILE.year, me.major || PROFILE.major]} />
            </p>
            {/* Marks, not links: an address half typed goes nowhere yet. */}
            {(me.discord || me.linkedin || me.github) && (
              <p className={styles.handle}>
                {me.discord && <DiscordIcon />}
                {me.discord}
                {me.linkedin && <LinkedInIcon />}
                {me.github && <GitHubIcon />}
              </p>
            )}
          </div>
        </div>
        {words.bio || (words.icebreaker && words.answer) ? <Words person={words} /> : <p className={styles.blank}>{PROFILE.bio}</p>}
        <div className={styles.previewPart}>
          <h3>{PERSON.skills}</h3>
          {skills.length > 0 || me.brings.length > 0 ? <SkillList items={skills.length ? skills : me.brings} /> : <p className={styles.blank}>{PROFILE.skills}</p>}
        </div>
        {skills.length > 0 && me.brings.length > 0 && (
          <div className={styles.previewPart}>
            <h3>{PERSON.brings}</h3>
            <Facts items={me.brings} />
          </div>
        )}
      </div>
    </aside>
  )
}
