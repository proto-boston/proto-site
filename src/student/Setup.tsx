import type { ReactNode } from 'react'
import { Link, Navigate, useLoaderData, useNavigate } from 'react-router'
import type { HomeData, Student } from '../../shared/home'
import { SETUP_STEPS, setupLeft, type SetupStep, type Social } from '../../shared/match'
import ui from '../components/ui.module.css'
import { BRAND, PROTO_DISCORD } from '../content/site'
import { VISITORS } from '../content/protoverseYou'
import { HOME_PATH, PACE_PAGE, PACE_PATH, PROFILE_PATH, SELECT_PATH, SETUP, SETUP_PATH, SOCIAL_PATH } from '../content/studentHome'
import { api } from '../lib/api'
import { useAct } from './data'
import { CheckIcon, DiscordIcon } from './icons'
import { Problem } from './parts'
import { PaceForm } from './PaceForm'
import { Part, ProfileForm } from './ProfileForm'
import { ShowSwitch } from './ShowSwitch'
import { Account, Head, Logo, Shell } from './Shell'
import look from './setup.module.css'
import styles from './student.module.css'

const PATHS: Record<SetupStep, string> = { profile: SETUP_PATH, pace: PACE_PATH, social: SOCIAL_PATH }

/**
 * A page of setting up: the three steps stand where the sidebar will, ticked as they're done. The
 * later two open once your profile is published.
 */
function SetupShell({ me, step, title, lede, children }: { me: Student; step: SetupStep; title: string; lede?: string; children: ReactNode }) {
  const left = setupLeft(me)
  return (
    <div className={`${styles.shell} ${look.shell}`} data-hue="iris">
      <title>{`${title} · ${BRAND.fullName}`}</title>
      <nav className={look.steps} aria-label={SETUP.title}>
        <Logo />
        <p className={look.stepsName}>{SETUP.title}</p>
        <ol role="list">
          {SETUP_STEPS.map((one, index) => {
            const done = !left.includes(one)
            const open = one === 'profile' || me.stage === 'published'
            const inside = (
              <>
                <span className={look.mark} aria-hidden="true">
                  {done ? <CheckIcon /> : index + 1}
                </span>
                {SETUP.steps[one]}
                {done && <span className={ui.srOnly}>, {SETUP.done}</span>}
              </>
            )
            return (
              <li key={one} data-done={done || undefined}>
                {open ? (
                  <Link to={PATHS[one]} aria-current={one === step ? 'step' : undefined}>
                    {inside}
                  </Link>
                ) : (
                  <span>{inside}</span>
                )}
              </li>
            )
          })}
        </ol>
        {me.stage !== 'new' && (
          <Link className={look.look} to={HOME_PATH}>
            {SETUP.look}
          </Link>
        )}
        <Account me={me} />
      </nav>
      <main className={styles.body}>
        <Head title={title} lede={lede} />
        {children}
      </main>
    </div>
  )
}

/** Where to go once a step is saved: the next one left, or, with all three done, to select hackathons. */
const after = (me: Student, done: SetupStep) => {
  const next = setupLeft(me).find((step) => step !== done)
  return next ? PATHS[next] : SELECT_PATH
}

/** /home/setup: your profile, the first step. */
export function SetupProfile() {
  const { me, shown } = useLoaderData<HomeData>()
  const navigate = useNavigate()
  if (setupLeft(me).length === 0) return <Navigate to={`${PROFILE_PATH}?edit`} replace />
  return (
    <SetupShell me={me} step="profile" {...SETUP.profile}>
      <ProfileForm me={me} onDone={() => navigate(after(me, 'profile'))}>
        <Part title={VISITORS.part}>
          <ShowSwitch shown={shown} label={VISITORS.setup} />
        </Part>
      </ProfileForm>
    </SetupShell>
  )
}

/** /home/setup/pace: how you go at a hackathon. Once you're set up it's an ordinary page, to change it on. */
export function SetupPace() {
  const { me, hackathons } = useLoaderData<HomeData>()
  const navigate = useNavigate()
  if (me.stage !== 'published') return <Navigate to={SETUP_PATH} replace />
  const setting = setupLeft(me).length > 0
  const form = <PaceForm me={me} hackathons={hackathons} setting={setting} onDone={() => navigate(setting ? after(me, 'pace') : PROFILE_PATH)} />
  return setting ? (
    <SetupShell me={me} step="pace" title={PACE_PAGE.title} lede={PACE_PAGE.lede}>
      {form}
    </SetupShell>
  ) : (
    <Shell me={me} title={PACE_PAGE.later} lede={PACE_PAGE.laterLede}>
      {form}
    </Shell>
  )
}

/** /home/setup/social: the way into the Discord. Nobody checks; saying how it went finishes the step. */
export function SetupSocial() {
  const { me } = useLoaderData<HomeData>()
  const navigate = useNavigate()
  const { act, busy, error } = useAct()
  if (me.stage !== 'published') return <Navigate to={SETUP_PATH} replace />
  const { title, lede, join, already, skip } = SETUP.social
  const say = (social: Social) =>
    void act(social, async () => {
      await api('/home/social', { method: 'PUT', body: { social } })
      await navigate(after(me, 'social'))
    })
  return (
    <SetupShell me={me} step="social" title={title} lede={lede}>
      <Problem>{error}</Problem>
      <div className={look.discord}>
        <DiscordIcon />
        {/* A link, so it opens like any other; saying they've joined goes with the press. */}
        <a className={ui.primary} href={PROTO_DISCORD} target="_blank" rel="noopener noreferrer" onClick={() => say('joined')}>
          {join} <span aria-hidden="true">↗</span>
          <span className={ui.srOnly}> (opens in a new tab)</span>
        </a>
        <div className={styles.buttons}>
          <button type="button" className={ui.secondary} disabled={busy !== null} onClick={() => say('already')}>
            {already}
          </button>
          <button type="button" className={styles.quiet} disabled={busy !== null} onClick={() => say('skipped')}>
            {skip}
          </button>
        </div>
      </div>
    </SetupShell>
  )
}
