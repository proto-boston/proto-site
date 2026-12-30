import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import type { Student } from '../../shared/home'
import { setupLeft } from '../../shared/match'
import ui from '../components/ui.module.css'
import { BRAND } from '../content/site'
import { DIRECTORY_PATH, EVENTS_PATH, HOME_PATH, HOW_PATH, PACE_PATH, PROFILE_PATH, SETUP, SETUP_PATH, SHELL, SOCIAL_PATH } from '../content/studentHome'
import { PROTOVERSE_PATH } from '../content/protoverse'
import { api } from '../lib/api'
import { useAct } from './data'
import { CalendarIcon, CubeIcon, DoorIcon, GridIcon, HelpIcon, HouseIcon, MenuIcon, PersonIcon } from './icons'
import { NightStreet } from './NightStreet'
import { Avatar } from './parts'
import { rememberSignedIn } from './signedIn'
import styles from './student.module.css'

/** One of these pages. Its own pages, one for each hackathon in the directory, count as it. */
function Item({ to, icon, children }: { to: string; icon: ReactNode; children: string }) {
  const { pathname } = useLocation()
  const here = pathname === to || (to !== HOME_PATH && pathname.startsWith(`${to}/`))
  return (
    <li>
      <Link className={styles.navItem} to={to} aria-current={here ? 'page' : undefined}>
        {icon}
        {children}
      </Link>
    </li>
  )
}

export const Logo = () => (
  <Link className={styles.logo} to="/" title={SHELL.site}>
    <span className={styles.seal} style={{ '--seal': `url(${BRAND.seal})` } as CSSProperties} aria-hidden="true" />
    {BRAND.name}
  </Link>
)

/** Your name at the sidebar's foot, and the way out. */
export function Account({ me }: { me: Student }) {
  const { act, busy } = useAct()
  const signOut = () =>
    act('sign-out', async () => {
      await api('/auth/student-logout', { method: 'POST' })
      rememberSignedIn(false)
    })
  return (
    <div className={styles.account}>
      <Avatar name={me.name} photo={me.photo} />
      <p>{me.name}</p>
      <button type="button" className={styles.iconLink} disabled={busy !== null} title={SHELL.signOut} aria-label={SHELL.signOut} onClick={signOut}>
        <DoorIcon />
      </button>
    </div>
  )
}

/** What's left of setting up, or what Proto has taken off their card, over every page until it's done. */
function SetupLeft({ me }: { me: Student }) {
  const [step] = setupLeft(me)
  const { pathname } = useLocation()
  const hidden = me.photoHidden || me.projects.some((project) => project.hidden)
  if (hidden && me.stage === 'published') {
    return (
      <aside className={styles.left}>
        <p>{SETUP.left.hidden}</p>
        {pathname !== PROFILE_PATH && (
          <Link className={ui.primary} to={`${PROFILE_PATH}?edit`}>
            {SETUP.left.change}
          </Link>
        )}
      </aside>
    )
  }
  if (!step) return null
  const down = me.stage === 'down'
  return (
    <aside className={styles.left}>
      <p>{down ? SETUP.left.down : step === 'profile' ? SETUP.left.draft : SETUP.left[step]}</p>
      {!down && (
        <Link className={ui.primary} to={{ profile: SETUP_PATH, pace: PACE_PATH, social: SOCIAL_PATH }[step]}>
          {SETUP.left.go}
        </Link>
      )}
    </aside>
  )
}

/** A page's name over the street, with what it says of itself and what you can do. */
export const Head = ({ title, lede, actions }: { title: string; lede?: ReactNode; actions?: ReactNode }) => (
  <>
    <NightStreet />
    <header className={styles.head}>
      <div>
        <h1 className={ui.sectionTitle}>{title}</h1>
        {lede && <p className={ui.sectionLede}>{lede}</p>}
      </div>
      {actions && <div className={styles.buttons}>{actions}</div>}
    </header>
  </>
)

/**
 * Every signed-in page: the places to go down the left, the same on all of them, then the page's name
 * and the page. No top bar, so the sidebar carries the way back to the site too. On a narrow screen
 * the same sidebar opens from a button.
 */
export function Shell({ me, title, lede, actions, banner, children }: { me: Student; title: string; lede?: ReactNode; actions?: ReactNode; /** Goes over the page's name. */ banner?: ReactNode; children: ReactNode }) {
  const sidebar = useRef<HTMLElement>(null)
  // Some of its links stay on the same page, where nothing else would close it.
  const { key } = useLocation()
  useEffect(() => {
    if (sidebar.current?.matches(':popover-open')) sidebar.current.hidePopover()
  }, [key])
  return (
    <div className={styles.shell} data-hue="iris">
      <title>{`${title} · ${BRAND.fullName}`}</title>
      <div className={styles.strip}>
        <Logo />
        <button type="button" className={styles.navItem} popoverTarget="sidebar">
          <MenuIcon />
          {SHELL.menu}
        </button>
      </div>
      <nav ref={sidebar} id="sidebar" popover="auto" className={styles.nav} aria-label={SHELL.label}>
        <Logo />
        <ul>
          <Item to={HOME_PATH} icon={<HouseIcon />}>
            {SHELL.home}
          </Item>
          <Item to={EVENTS_PATH} icon={<CalendarIcon />}>
            {SHELL.events}
          </Item>
          <Item to={PROTOVERSE_PATH} icon={<CubeIcon />}>
            {SHELL.protoverse}
          </Item>
          <li>
            <p id="places-platform" className={styles.navLabel}>
              {SHELL.platform}
            </p>
            <ul aria-labelledby="places-platform">
              <Item to={HOW_PATH} icon={<HelpIcon />}>
                {SHELL.how}
              </Item>
              <Item to={DIRECTORY_PATH} icon={<GridIcon />}>
                {SHELL.directory}
              </Item>
              <Item to={PROFILE_PATH} icon={<PersonIcon fill="none" />}>
                {SHELL.profile}
              </Item>
            </ul>
          </li>
        </ul>
        <Account me={me} />
      </nav>
      <main className={styles.page}>
        {banner}
        <div className={styles.body}>
          <Head title={title} lede={lede} actions={actions} />
          <SetupLeft me={me} />
          {children}
        </div>
      </main>
    </div>
  )
}
