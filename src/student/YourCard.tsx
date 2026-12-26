import { Link, useLoaderData, useSearchParams } from 'react-router'
import type { Entry, HackathonHomeData, Person } from '../../shared/home'
import ui from '../components/ui.module.css'
import { CARD, CARD_FORM } from '../content/studentHome'
import { CardForm } from './CardForm'
import { hackathonPath, profileThen } from './data'
import { ProfileSheet } from './ProfileSheet'
import { Shell } from './Shell'
import { placesAt } from './sidebar'
import styles from './student.module.css'

/** You, the way the directory shows you to everyone else. */
function asPerson({ me, team }: HackathonHomeData, entry: Entry): Person {
  return {
    ...me,
    ...entry,
    photo: me.showPhoto ? me.avatarUrl : null,
    teamSize: team?.members.length ?? 1,
    teammates: team?.members.filter((member) => member.id !== me.id).map((member) => member.name) ?? [],
    room: team ? Math.max(0, team.sizeGoal - team.members.length) : entry.looking,
    standing: { state: 'none' },
  }
}

/** /home/hackathons/:name/card: your card as others see it, once there is one; the form until then
    and at ?edit. */
export function YourCard() {
  const data = useLoaderData<HackathonHomeData>()
  const [params] = useSearchParams()
  const { hackathon, entry } = data
  if (!entry || params.has('edit')) return <CardForm />
  const here = hackathonPath(hackathon, '/card')
  return (
    <Shell title={CARD_FORM.title(hackathon.name)} lede={CARD.lede} places={placesAt(data)}>
      {!entry.visible && <p className={styles.note}>{CARD.hidden}</p>}
      <div className={styles.own}>
        <ProfileSheet
          person={asPerson(data, entry)}
          foot={
            <div className={styles.buttons}>
              <Link className={ui.primary} to={`${here}?edit`}>
                {CARD.edit}
              </Link>
              <Link className={ui.secondary} to={profileThen(here)}>
                {CARD.editProfile}
              </Link>
            </div>
          }
        />
      </div>
    </Shell>
  )
}
