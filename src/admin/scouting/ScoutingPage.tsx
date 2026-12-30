import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import type { NotificationView } from '../../../shared/scouting'
import ui from '../admin.module.css'
import { PageHeader } from '../components/PageHeader'
import { PlusIcon } from '../components/icons'
import { formatRelative } from '../lib/format'
import type { PickedPerson } from '../components/PersonPicker'
import { AddRecord } from './forms'
import { ScoutingContext, send, useLoadMe, useMe, useScouting } from './lib'
import { Act, Drawer, Quiet, State } from './parts'
import styles from './scouting.module.css'

/** Around every Scouting page: who's looking, the bell, and adding a record. `needs` says who the page is for. */
export function ScoutingPage({ children, needs = (me) => me.role !== null }: { children: ReactNode; needs?: (me: ReturnType<typeof useMe>['me']) => boolean }) {
  const { me, error, reload } = useLoadMe()
  const session = useMemo(() => (me ? { me, refresh: reload } : null), [me, reload])
  // Someone's page in People sends them here to be added. Kept out of the address: it's a name.
  const location = useLocation()
  const navigate = useNavigate()
  const [sent, setSent] = useState(() => (location.state as { add?: PickedPerson } | null)?.add ?? null)
  const [adding, setAdding] = useState(sent !== null)
  // Taken once: going Back or reloading later shouldn't open the form again.
  useEffect(() => {
    if (location.state) void navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location, navigate])
  const close = () => {
    setAdding(false)
    setSent(null)
  }
  return (
    <div className={ui.page}>
      <PageHeader
        title="Scouting"
        actions={
          session && (
            <ScoutingContext value={session}>
              <Bell />
              {['scout', 'head', 'admin'].includes(session.me.role ?? '') && (
                <button type="button" className={ui.primary} onClick={() => setAdding(true)}>
                  <PlusIcon /> Add record
                </button>
              )}
            </ScoutingContext>
          )
        }
      />
      {session ? (
        <ScoutingContext value={session}>
          {needs(session.me) ? children : <div className={ui.empty}><h2>This part isn’t yours</h2><p>{session.me.role === 'board' ? 'The board’s view is on the Dashboard: totals, announcements and reports.' : 'A president gives people a part in Scouting on the Roles page.'}</p></div>}
          {adding && <AddRecord person={sent} onClose={close} />}
        </ScoutingContext>
      ) : error ? (
        <div className={ui.empty} role="alert"><h2>{error.status === 404 ? 'Scouting isn’t switched on' : 'Scouting couldn’t load'}</h2><p>{error.status === 404 ? 'It’s built but still off here.' : error.message}</p></div>
      ) : (
        <Quiet>Loading…</Quiet>
      )}
    </div>
  )
}

function Bell() {
  const { me, refresh } = useMe()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={ui.button} onClick={() => setOpen(true)}>
        Notifications {me.unread > 0 && <span className={styles.badge}>{me.unread}<span className={ui.srOnly}> unread</span></span>}
      </button>
      {open && <Notifications onClose={() => { setOpen(false); refresh() }} />}
    </>
  )
}

function Notifications({ onClose }: { onClose: () => void }) {
  const { data, error, reload } = useScouting<{ items: NotificationView[] }>('/notifications')
  const unread = data?.items.filter((item) => !item.read).length ?? 0
  return (
    <Drawer title="Notifications" kicker={data && `${unread} unread`} onClose={onClose}>
      {unread > 0 && <div><Act work={() => send('POST', '/notifications/read', {}).then(reload)}>Mark all read</Act></div>}
      {error && <Quiet>{error.message}</Quiet>}
      {data?.items.length === 0 && <Quiet>Nothing yet. Assignments, requests, reviews and due dates show up here.</Quiet>}
      <ul className={styles.rows}>
        {data?.items.map((item) => (
          <li key={item.id}>
            <div className={styles.grow}>
              <Link className={styles.name} to={item.to} onClick={() => { void send('POST', '/notifications/read', { ids: [item.id] }).catch(() => {}); onClose() }}>{item.title}</Link>
              <span className={styles.sub}>{item.text} {formatRelative(item.at)}</span>
            </div>
            <State tone={item.read ? 'none' : 'next'}>{item.kind}{!item.read && <span className={ui.srOnly}>, unread</span>}</State>
          </li>
        ))}
      </ul>
    </Drawer>
  )
}
