import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { BRAND } from '../content/site'
import ui from '../components/ui.module.css'
import { HOME_PATH, PROFILE_PATH, SHELL } from '../content/studentHome'
import { api } from '../lib/api'
import { eventPath } from '../lib/paths'
import { hackathonPath, useAct } from './data'
import { CardIcon, DoorIcon, GridIcon, HouseIcon, NightIcon, PersonIcon } from './icons'
import { NightStreet } from './NightStreet'
import { rememberHackathon, type Places } from './sidebar'
import { rememberSignedIn } from './signedIn'
import styles from './student.module.css'

/** A place to go: one of these pages, one of the site's, or, with `out`, somewhere else in a new tab. */
function Item({ to, icon, out, children }: { to: string; icon: ReactNode; out?: boolean; children: string }) {
  const here = useLocation().pathname === to
  const ref = useRef<HTMLAnchorElement>(null)
  // On a phone the places run off the side; bring the one you're on into view.
  useEffect(() => {
    const row = ref.current?.closest('nav')
    if (here && row && ref.current) row.scrollLeft = ref.current.offsetLeft - 60
  }, [here])
  if (out) {
    return (
      <li>
        <a title={children} className={styles.navItem} href={to} target="_blank" rel="noopener noreferrer">
          {icon}
          {children}
          <span className={ui.srOnly}> (opens in a new tab)</span>
        </a>
      </li>
    )
  }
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
  places: { open, others },
  children,
}: {
  title: string
  lede?: string
  actions?: ReactNode
  /** What the sidebar lists, the same from page to page (sidebar.ts). */
  places: Places
  children: ReactNode
}) {
  const { act, busy } = useAct()
  const name = open?.name
  useEffect(() => {
    if (name) rememberHackathon(name)
  }, [name])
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
          {open && (
            <>
              <li className={styles.navLabel}>{open.name}</li>
              <Item to={hackathonPath(open)} icon={<GridIcon />}>
                {SHELL.directory}
              </Item>
              <Item to={hackathonPath(open, '/card')} icon={<CardIcon />}>
                {SHELL.card}
              </Item>
              {/* Its page on the site, or Luma, as anywhere else; until it's on the calendar, what we know. */}
              <Item to={open.prep ? (open.prep.registerUrl ?? eventPath(open.prep)) : hackathonPath(open, '#plan')} out={Boolean(open.prep?.registerUrl)} icon={<NightIcon />}>
                {SHELL.plan}
              </Item>
            </>
          )}
          {others.length > 0 && <li className={styles.navLabel}>{SHELL.others}</li>}
          {others.map((item) => (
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
            {lede && <p className={ui.sectionLede}>{lede}</p>}
          </div>
          {actions && <div className={styles.buttons}>{actions}</div>}
        </header>
        {children}
      </main>
    </div>
  )
}
