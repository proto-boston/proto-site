import { Link, useLoaderData, useSearchParams } from 'react-router'
import type { HomeData, HomeHackathon } from '../../shared/home'
import { slugOf } from '../../shared/slug'
import ui from '../components/ui.module.css'
import { CARD, DIRECTORY, HOME_PATH, PROFILE } from '../content/studentHome'
import { profilePath, useFreshOnReturn } from './data'
import { ProfileForm } from './ProfileForm'
import { ProfileSheet, type Shown } from './ProfileSheet'
import { Shell } from './Shell'
import { placesHome, type Places } from './sidebar'
import styles from './student.module.css'

/** You, the way a hackathon's directory shows you to everyone else; without a card there, just who you are. */
function asShown({ me }: HomeData, item: HomeHackathon | null): Shown {
  const entry = item?.entry
  const team = item?.team
  // The names on your team include yours, once.
  const mine = team?.members.indexOf(me.name) ?? -1
  return {
    ...me,
    photo: me.showPhoto ? me.avatarUrl : null,
    goal: entry?.goal ?? null,
    needs: entry?.needs ?? [],
    building: entry?.building ?? '',
    why: entry?.why ?? '',
    wants: entry?.wants ?? '',
    teamSize: team?.members.length ?? 1,
    teammates: team?.members.filter((_, index) => index !== mine) ?? [],
    room: team ? Math.max(0, team.sizeGoal - team.members.length) : (entry?.looking ?? 0),
    standing: { state: 'none' },
  }
}

/** Your card as others see it, at one hackathon at a time. */
function YourCard({ data, item, places }: { data: HomeData; item: HomeHackathon | null; places: Places }) {
  useFreshOnReturn()
  const entry = item?.entry
  const going = data.hackathons.filter((other) => other.entry || other === item)
  return (
    <Shell title={PROFILE.title} lede={item && entry ? CARD.lede(item.hackathon.name) : undefined} places={places}>
      {going.length > 1 && (
        <nav className={styles.which} aria-label={CARD.which}>
          {going.map((other) => (
            <Link key={other.hackathon.id} to={profilePath(other.hackathon)} aria-current={other === item ? 'page' : undefined}>
              {other.hackathon.name}
            </Link>
          ))}
        </nav>
      )}
      {!item && (
        <p className={styles.note}>
          {CARD.nowhere}{' '}
          <Link className={ui.textLink} to={HOME_PATH}>
            {CARD.pick}
          </Link>
        </p>
      )}
      {item && !entry && <p className={styles.note}>{CARD.notYet(item.hackathon.name)}</p>}
      {entry && !entry.visible && <p className={styles.note}>{CARD.hidden}</p>}
      <div className={styles.own}>
        <ProfileSheet
          person={asShown(data, item)}
          foot={
            <div className={styles.buttons}>
              {item && !entry && (
                <Link className={ui.primary} to={profilePath(item.hackathon, 'edit')}>
                  {DIRECTORY.makeCard}
                </Link>
              )}
              {/* Naming a hackathon asks for a card there, so without one it's only who you are. */}
              <Link className={item && !entry ? ui.secondary : ui.primary} to={profilePath(entry ? item.hackathon : null, 'edit')}>
                {CARD.edit}
              </Link>
            </div>
          }
        />
      </div>
    </Shell>
  )
}

/**
 * /home/profile: your card, with Edit under it, as Hack the North has it. ?for names the hackathon
 * it's for (else the one in the sidebar), and ?edit is the one form for you and that weekend.
 */
export function Profile() {
  const data = useLoaderData<HomeData>()
  const [params] = useSearchParams()
  const asked = params.get('for')
  const places = placesHome(data, asked)
  const item = data.hackathons.find(({ hackathon }) => hackathon.id === places.open?.id) ?? null
  if (data.me.ready && !params.has('edit')) return <YourCard data={data} item={item} places={places} />
  const forIt = item && (item.entry || slugOf(item.hackathon.name) === asked) ? item : null
  return <ProfileForm key={forIt?.hackathon.id} data={data} item={forIt} places={places} />
}
