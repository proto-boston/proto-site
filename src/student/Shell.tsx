import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import type { Hackathon } from '../../shared/api'
import { BRAND } from '../content/site'
import ui from '../components/ui.module.css'
import { HOME_PATH, PROFILE_PATH, SHELL } from '../content/studentHome'
import { api } from '../lib/api'
import { hackathonPath, useAct } from './data'
import { CardIcon, DoorIcon, GridIcon, HouseIcon, NightIcon, PersonIcon } from './icons'
import { NightStreet } from './NightStreet'
import { rememberSignedIn } from './signedIn'
import styles from './student.module.css'

function Item({ to, icon, children }: { to: string; icon: ReactNode; children: string }) {
  const here = useLocation().pathname === to
  const ref = useRef<HTMLAnchorElement>(null)
  // On a phone the places run off the side; bring the one you're on into view.
  useEffect(() => {
    const row = ref.current?.closest('nav')
    if (here && row && ref.current) row.scrollLeft = ref.current.offsetLeft - 60
  }, [here])
  return (
    <li>
      <Link ref={ref} title={children} className={styles.navItem} to={to} aria-current={here ? 'page' : undefined}>
        {icon}
        {children}
      </Link>
    </li>
  )
}

/**
 * Every signed-in page: the places to go down the left, the page's name over a rule, then the page.
 * Laid out after Hack the North's directory: no top bar, so the sidebar carries the way back to the
 * site too. On a narrow screen it lies along the top.
 */
export function Shell({
  title,
  lede,
  actions,
  hackathon,
  mine = [],
  children,
}: {
  title: string
  lede: string
  actions?: ReactNode
  /** The hackathon the page is about; its own pages are listed under its name. */
  hackathon?: Hackathon
  /** On the dashboard: the ones you have a card for. */
  mine?: Hackathon[]
  children: ReactNode
}) {
  const { act, busy } = useAct()
  const signOut = () =>
    act('sign-out', async () => {
      await api('/auth/student-logout', { method: 'POST' })
      rememberSignedIn(false)
    })
  return (
    <div className={styles.shell} data-hue="iris">
      <title>{`${title} · ${BRAND.fullName}`}</title>
      <nav className={styles.nav} aria-label={SHELL.label}>
        <Link className={styles.logo} to="/" title={SHELL.site}>
          <span className={styles.seal} style={{ '--seal': `url(${BRAND.seal})` } as CSSProperties} aria-hidden="true" />
          {BRAND.name}
        </Link>
        <ul>
          <Item to={HOME_PATH} icon={<HouseIcon />}>
            {SHELL.home}
          </Item>
          {hackathon && (
            <>
              <li className={styles.navLabel}>{hackathon.name}</li>
              <Item to={hackathonPath(hackathon)} icon={<GridIcon />}>
                {SHELL.directory}
              </Item>
              <Item to={hackathonPath(hackathon, '/card')} icon={<CardIcon />}>
                {SHELL.card}
              </Item>
              <Item to={hackathonPath(hackathon, '#plan')} icon={<NightIcon />}>
                {SHELL.plan}
              </Item>
            </>
          )}
          {mine.length > 0 && <li className={styles.navLabel}>{SHELL.yours}</li>}
          {mine.map((item) => (
            <Item key={item.id} to={hackathonPath(item)} icon={<GridIcon />}>
              {item.name}
            </Item>
          ))}
          <li className={styles.navLabel}>{SHELL.you}</li>
          <Item to={PROFILE_PATH} icon={<PersonIcon fill="none" />}>
            {SHELL.profile}
          </Item>
          <li>
            <button type="button" title={SHELL.signOut} className={styles.navItem} disabled={busy !== null} onClick={signOut}>
              <DoorIcon />
              {SHELL.signOut}
            </button>
          </li>
        </ul>
      </nav>
      <main className={styles.body}>
        <NightStreet />
        <header className={styles.head}>
          <div>
            <h1 className={ui.sectionTitle}>
              {title}
            </h1>
            <p className={ui.sectionLede}>
              {lede}
            </p>
          </div>
          {actions && <div className={styles.buttons}>{actions}</div>}
        </header>
        {children}
      </main>
    </div>
  )
}
