import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { slugOf } from '../../shared/slug'
import { BRAND } from '../content/site'
import ui from '../components/ui.module.css'
import { HOME_PATH, PROFILE_PATH, SHELL, TEAM, YOUR_TEAM } from '../content/studentHome'
import { api } from '../lib/api'
import { eventPath } from '../lib/paths'
import { hackathonPath, useAct } from './data'
import { DoorIcon, GridIcon, HouseIcon, MenuIcon, NightIcon, PersonIcon, TeamIcon } from './icons'
import { NightStreet } from './NightStreet'
import { rememberHackathon, type Place, type Places } from './sidebar'
import { rememberSignedIn } from './signedIn'
import styles from './student.module.css'

/** A place to go: one of these pages, one of the site's, or, with `out`, somewhere else in a new tab. */
function Item({ to, icon, out, end, children }: { to: string; icon: ReactNode; out?: boolean; end?: ReactNode; children: string }) {
  const here = useLocation().pathname === to
  return (
    <li>
      {out ? (
        <a className={styles.navItem} href={to} target="_blank" rel="noopener noreferrer">
          {icon}
          {children}
          <span className={ui.srOnly}> (opens in a new tab)</span>
        </a>
      ) : (
        <Link className={styles.navItem} to={to} aria-current={here ? 'page' : undefined}>
          {icon}
          {children}
          {end}
        </Link>
      )}
    </li>
  )
}

/** Some places under a name. */
function Group({ id, name, children }: { id: string; name: string; children: ReactNode }) {
  return (
    <li>
      <p id={id} className={styles.navLabel}>
        {name}
      </p>
      <ul aria-labelledby={id}>{children}</ul>
    </li>
  )
}

/** All there is for one hackathon: who's going, your team if you have a card, and the night to plan it. */
function HackathonGroup({ place }: { place: Place }) {
  const { prep, team } = place
  return (
    <Group id={`places-${place.id}`} name={place.name}>
      <Item to={hackathonPath(place)} icon={<GridIcon />}>
        {SHELL.directory}
      </Item>
      {team && (
        <Item
          to={`${HOME_PATH}?for=${slugOf(place.name)}#${YOUR_TEAM}`}
          icon={<TeamIcon />}
          end={
            <span className={styles.navTeam}>
              {Array.from({ length: Math.max(team.members, team.goal) }, (_, index) => (
                <PersonIcon key={index} hollow={index >= team.members} />
              ))}
              <span className={ui.srOnly}>, {TEAM.markText(team.members, team.goal)}</span>
            </span>
          }
        >
          {SHELL.team}
        </Item>
      )}
      {/* Its page on the site, or Luma, as anywhere else; until it's on the calendar, what we know. */}
      <Item to={prep ? (prep.registerUrl ?? eventPath(prep)) : hackathonPath(place, '#plan')} out={Boolean(prep?.registerUrl)} icon={<NightIcon />}>
        {SHELL.plan}
      </Item>
    </Group>
  )
}

const Logo = () => (
  <Link className={styles.logo} to="/" title={SHELL.site}>
    <span className={styles.seal} style={{ '--seal': `url(${BRAND.seal})` } as CSSProperties} aria-hidden="true" />
    {BRAND.name}
  </Link>
)

/**
 * Every signed-in page: the places to go down the left, the page's name over a rule, then the page.
 * Laid out after Hack the North's directory: no top bar, so the sidebar carries the way back to the
 * site too. On a narrow screen the same sidebar opens from a button.
 */
export function Shell({
  title,
  lede,
  actions,
  places: { at, list },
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
  const sidebar = useRef<HTMLElement>(null)
  const name = at?.name
  useEffect(() => {
    if (name) rememberHackathon(name)
  }, [name])
  // Some of its links stay on the same page, where nothing else would close it.
  const { key } = useLocation()
  useEffect(() => {
    if (sidebar.current?.matches(':popover-open')) sidebar.current.hidePopover()
  }, [key])
  const signOut = () =>
    act('sign-out', async () => {
      await api('/auth/student-logout', { method: 'POST' })
      rememberSignedIn(false)
    })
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
          {list.map((place) => (
            <HackathonGroup key={place.id} place={place} />
          ))}
          <Group id="places-you" name={SHELL.you}>
            <Item to={PROFILE_PATH} icon={<PersonIcon fill="none" />}>
              {SHELL.profile}
            </Item>
            <li>
              <button type="button" className={styles.navItem} disabled={busy !== null} onClick={signOut}>
                <DoorIcon />
                {SHELL.signOut}
              </button>
            </li>
          </Group>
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
