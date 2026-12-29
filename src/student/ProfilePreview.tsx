import type { Student } from '../../shared/home'
import ui from '../components/ui.module.css'
import { PERSON, PROFILE } from '../content/studentHome'
import { tidied } from './data'
import { PaceMark, Tile } from './parts'
import { Quote, SkillList, Tags, WhoLines } from './ProfileSheet'
import styles from './student.module.css'

/** Something that's still empty, by its name. */
const Blank = ({ children }: { children: string }) => <p className={styles.blank}>{children}</p>

/** The start of your card as it stands while you fill it in. What's still empty is named in a dimmer
    ink, so there's a card there from the start. */
export function ProfilePreview({ me: typed }: { me: Student }) {
  const me = tidied(typed)
  const name = me.name || PROFILE.name
  return (
    <aside className={styles.preview} aria-label={PROFILE.preview}>
      <h2 className={ui.name}>{PROFILE.preview}</h2>
      <div className={styles.previewCard}>
        <div className={styles.previewWho}>
          <Tile name={name} photo={me.photo} pace={me.planned ? me.pace : undefined} />
          <div>
            <p className={ui.name}>{name}</p>
            {me.planned && <PaceMark pace={me.pace} label />}
            <WhoLines pronouns={me.pronouns} year={me.year || PROFILE.year} major={me.major || PROFILE.major} />
          </div>
        </div>
        {me.bio ? <p className={styles.bio}>{me.bio}</p> : <Blank>{PROFILE.bio}</Blank>}
        <Quote person={me} />
        <div className={styles.previewPart}>
          <h3>{PERSON.skills}</h3>
          {me.skills.length > 0 ? <SkillList items={me.skills} /> : <Blank>{PROFILE.skills}</Blank>}
        </div>
        <div className={styles.previewPart}>
          <h3>{PERSON.brings}</h3>
          {me.brings.length > 0 ? <Tags items={me.brings} /> : <Blank>{PROFILE.brings}</Blank>}
        </div>
      </div>
    </aside>
  )
}
