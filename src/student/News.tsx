import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import type { Announcement } from '../../shared/announcements'
import { CloseIcon } from '../components/icons'
import ui from '../components/ui.module.css'
import { INBOX_PATH, NEWS } from '../content/studentHome'
import { api } from '../lib/api'
import { formatDay } from '../lib/dates'
import panels from './inbox.module.css'
import look from './news.module.css'
import styles from './student.module.css'

// What the board tells students: the newest as a banner on Home until it's read, and all of them in
// the inbox.

const read = (ids: number[]) => api('/home/announcements/read', { body: { ids } })

/** The newest one, over the page. Closing it reads it. */
export function Banner({ news }: { news: Announcement }) {
  const [closed, setClosed] = useState(false)
  if (closed) return null
  return (
    <aside className={look.banner} aria-label={NEWS.label}>
      {news.picture && <img src={news.picture} alt="" />}
      <p>{news.title}</p>
      <Link className={ui.textLink} to={`${INBOX_PATH}#news-${news.id}`}>
        {NEWS.more}
        <span className={ui.srOnly}>: {news.title}</span>
      </Link>
      <button
        type="button"
        className={look.close}
        aria-label={NEWS.close}
        title={NEWS.close}
        onClick={() => {
          setClosed(true)
          // If this doesn't get through, it's back the next time Home opens.
          void read([news.id]).catch(() => {})
        }}
      >
        <CloseIcon />
      </button>
    </aside>
  )
}

/** All of them in the inbox, newest first. Having them open here is reading them; what was new keeps its mark until you leave. */
export function NewsList({ items }: { items: readonly Announcement[] }) {
  const { hash } = useLocation()
  const [fresh] = useState(() => items.filter((item) => !item.read).map(({ id }) => id))
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (fresh.length) void read(fresh).catch(() => {})
  }, [fresh])
  // The banner's link names one of them.
  useEffect(() => {
    if (/^#news-\d+$/.test(hash)) list.current?.querySelector(hash)?.scrollIntoView({ block: 'center' })
  }, [hash])
  return (
    <ul ref={list} className={panels.panels} role="list">
      {items.map((item) => (
        <li key={item.id} id={`news-${item.id}`} className={panels.panel}>
          <div className={panels.about}>
            {item.picture && <img src={item.picture} alt="" />}
            <p>{formatDay(item.day)}</p>
            {item.hackathon && <p>{NEWS.about(item.hackathon)}</p>}
            {fresh.includes(item.id) && <p className={panels.new}>{NEWS.fresh}</p>}
          </div>
          <div className={panels.says}>
            <h3>{item.title}</h3>
            <p className={styles.written}>{item.body}</p>
          </div>
          {item.link && (
            <div className={panels.act}>
              {item.link.startsWith('/') ? (
                <Link className={ui.secondary} to={item.link}>
                  {NEWS.open}
                  <span className={ui.srOnly}>: {item.title}</span>
                </Link>
              ) : (
                <a className={ui.secondary} href={item.link} target="_blank" rel="noopener noreferrer">
                  {NEWS.open} <span aria-hidden="true">↗</span>
                  <span className={ui.srOnly}>: {item.title} (opens in a new tab)</span>
                </a>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}
