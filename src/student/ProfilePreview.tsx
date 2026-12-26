import type { Entry, Student } from '../../shared/home'
import { paragraphs } from '../../shared/match'
import ui from '../components/ui.module.css'
import { PERSON, PROFILE } from '../content/studentHome'
import type { Picks } from './data'
import { DiscordIcon, GitHubIcon, LinkedInIcon } from './icons'
import { Facts, Pace, Tile } from './parts'
import { SkillList, Tags, WhoLines, Words } from './ProfileSheet'
import styles from './student.module.css'

/** Your card as it stands while you fill it in, from the same pieces the directory's profile is made
    of. What's still empty is named in a dimmer ink, so there's a card there from the start. */
export function ProfilePreview({ me, weekend }: { me: Student; weekend: (Picks & Pick<Entry, 'why' | 'building' | 'wants'>) | null }) {
  const name = me.name.trim() || PROFILE.name
  // As they'll be kept: tidied, and no skill twice.
  const words = { icebreaker: me.icebreaker, bio: paragraphs(me.bio), answer: paragraphs(me.answer) }
  const why = paragraphs(weekend?.why ?? '')
  const building = paragraphs(weekend?.building ?? '')
  const wants = paragraphs(weekend?.wants ?? '')
  const skills = [...new Set(me.skills.map((skill) => skill.trim()).filter(Boolean))]
  return (
    <aside className={styles.preview} aria-label={PROFILE.preview}>
      <h2 className={ui.name}>{PROFILE.preview}</h2>
      <div className={styles.previewCard}>
        <div className={styles.previewWho}>
          <Tile name={name} photo={me.showPhoto ? me.avatarUrl : null} goal={weekend?.goal ?? undefined} />
          <div>
            <p className={ui.name}>{name}</p>
            {weekend?.goal && <Pace goal={weekend.goal} label />}
            <WhoLines pronouns={me.pronouns.trim()} year={me.year || PROFILE.year} major={me.major.trim() || PROFILE.major} />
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
          <h3>{PERSON.brings}</h3>
          {me.brings.length > 0 ? <Tags items={me.brings} /> : <p className={styles.blank}>{PROFILE.brings}</p>}
        </div>
        {skills.length > 0 && (
          <div className={styles.previewPart}>
            <h3>{PERSON.skills}</h3>
            <SkillList items={skills} />
          </div>
        )}
        {why && (
          <div className={styles.previewPart}>
            <h3>{PERSON.why}</h3>
            <p className={styles.bio}>{why}</p>
          </div>
        )}
        {building && (
          <div className={styles.previewPart}>
            <h3>{PERSON.idea}</h3>
            <p className={styles.bio}>{building}</p>
          </div>
        )}
        {weekend && (wants || weekend.needs.length > 0) && (
          <div className={styles.previewPart}>
            <h3>{PERSON.looking}</h3>
            {wants && <p className={styles.bio}>{wants}</p>}
            {weekend.needs.length > 0 && (
              <p>
                <Facts items={weekend.needs} />
              </p>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}
