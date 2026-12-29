import { Link, useLoaderData, useNavigate, useSearchParams } from 'react-router'
import type { HomeData } from '../../shared/home'
import ui from '../components/ui.module.css'
import { CARD, HOME_PATH, PLANS_PATH, PROFILE, PROFILE_PATH, SETUP_PATH } from '../content/studentHome'
import { api } from '../lib/api'
import { asShown, isOut, useAct } from './data'
import { Confirm, Problem } from './parts'
import { ProfileForm } from './ProfileForm'
import { ProfileSheet } from './ProfileSheet'
import { Shell } from './Shell'
import { rememberSignedIn } from './signedIn'
import styles from './student.module.css'

/** /home/profile: your card as others see it, with the ways to change it under it. ?edit is the form. */
export function Profile() {
  const { me } = useLoaderData<HomeData>()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { act, busy, error } = useAct()
  const live = isOut(me)

  if (params.has('edit') && live) {
    return (
      <Shell
        me={me}
        title={PROFILE.editing}
        actions={
          <Link className={ui.textLink} to={PROFILE_PATH}>
            {PROFILE.back}
          </Link>
        }
      >
        <ProfileForm me={me} onDone={() => navigate(PROFILE_PATH)} />
      </Shell>
    )
  }
  return (
    <Shell
      me={me}
      title={PROFILE.title}
      lede={me.stage === 'down' ? undefined : live ? CARD.lede : CARD.draft}
      actions={
        live ? (
          <>
            <Link className={ui.primary} to={`${PROFILE_PATH}?edit`}>
              {CARD.edit}
            </Link>
            <Link className={ui.secondary} to={PLANS_PATH}>
              {CARD.plans}
            </Link>
          </>
        ) : (
          <Link className={ui.secondary} to={SETUP_PATH}>
            {CARD.finish}
          </Link>
        )
      }
    >
      <div className={styles.own}>
        <ProfileSheet person={asShown(me)} planned={me.planned} />
      </div>
      <div className={styles.foot}>
        <Problem>{error}</Problem>
        <Confirm
          label={PROFILE.remove}
          text={PROFILE.removeText}
          yes={PROFILE.removeYes}
          no={PROFILE.removeNo}
          busy={busy !== null}
          onYes={() =>
            act('remove', async () => {
              await api('/home/account', { method: 'DELETE' })
              rememberSignedIn(false)
              await navigate(HOME_PATH)
            })
          }
        />
      </div>
    </Shell>
  )
}
