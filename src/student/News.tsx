import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { Announcement } from '../../shared/announcements'
import { CloseIcon } from '../components/icons'
import ui from '../components/ui.module.css'
import { NEWS } from '../content/studentHome'
import { api } from '../lib/api'
import { formatDay } from '../lib/dates'
import { Sheet } from './Gallery'
import panels from './inbox.module.css'
import look from './news.module.css'
import { Facts } from './parts'

// What the board tells students: the newest as a banner on Home until it's read, and all of them in
// the inbox. Read More opens the whole of one over the page.

const read = (ids: number[]) => api('/home/announcements/read', { body: { ids } })

/** The whole of one, over the page: its picture, everything it says, and its link at the end. */
function Story({ news, onFollow, onClose }: { news: Announcement; onFollow?: () => void; onClose: () => void }) {
  const { link } = news
  return (
    <Sheet labelledBy="story-title" className={look.sheet} onClose={onClose}>
      <article className={look.story}>
        <header>
          <h2 id="story-title">{news.title}</h2>
          <p className={ui.small}>
            <Facts items={[formatDay(news.day), news.hackathon && NEWS.about(news.hackathon)]} />
          </p>
        </header>
        {news.picture && <img src={news.picture} alt="" />}
        <p className={look.body}>{news.body}</p>
        {link &&
          (link.startsWith('/') ? (
            <Link className={ui.primary} to={link} onClick={onFollow}>
              {NEWS.page}
            </Link>
          ) : (
            <a className={ui.primary} href={link} target="_blank" rel="noopener noreferrer" onClick={onFollow}>
              {NEWS.visit(new URL(link).hostname.replace(/^www\./, ''))} <span aria-hidden="true">↗</span>
              <span className={ui.srOnly}> (opens in a new tab)</span>
            </a>
          ))}
      </article>
    </Sheet>
  )
}

/** The newest one, over the page. Closing it, or what Read More opens, reads it. */
export function Banner({ news }: { news: Announcement }) {
  const [closed, setClosed] = useState(false)
  const [open, setOpen] = useState(false)
  // If this doesn't get through, it's back the next time Home opens.
  const seen = () => void read([news.id]).catch(() => {})
  const done = () => {
    setOpen(false)
    setClosed(true)
    seen()
  }
  if (closed) return null
  return (
    <>
      <aside className={look.banner} aria-label={NEWS.label}>
        {news.picture && <img src={news.picture} alt="" />}
        <p>{news.title}</p>
        <button type="button" className={`${ui.textLink} ${look.more}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
          {NEWS.more}
          <span className={ui.srOnly}>: {news.title}</span>
        </button>
        <button type="button" className={look.close} aria-label={NEWS.close} title={NEWS.close} onClick={done}>
          <CloseIcon />
        </button>
      </aside>
      {open && <Story news={news} onFollow={seen} onClose={done} />}
    </>
  )
}

/** All of them in the inbox, newest first, by how they start. Having them open here is reading them; what was new keeps its mark until you leave. */
export function NewsList({ items }: { items: readonly Announcement[] }) {
  const [fresh] = useState(() => items.filter((item) => !item.read).map(({ id }) => id))
  const [open, setOpen] = useState<number | null>(null)
  const story = items.find(({ id }) => id === open)
  useEffect(() => {
    if (fresh.length) void read(fresh).catch(() => {})
  }, [fresh])
  return (
    <>
      <ul className={panels.panels} role="list">
        {items.map((item) => (
          <li key={item.id} className={panels.panel}>
            <div className={panels.about}>
              {item.picture && <img src={item.picture} alt="" />}
              <p>{formatDay(item.day)}</p>
              {item.hackathon && <p>{NEWS.about(item.hackathon)}</p>}
              {fresh.includes(item.id) && <p className={panels.new}>{NEWS.fresh}</p>}
            </div>
            <div className={panels.says}>
              <h3>{item.title}</h3>
              <p className={panels.starts}>{item.body}</p>
            </div>
            <div className={panels.act}>
              <button type="button" className={ui.secondary} aria-haspopup="dialog" onClick={() => setOpen(item.id)}>
                {NEWS.more}
                <span className={ui.srOnly}>: {item.title}</span>
              </button>
            </div>
          </li>
        ))}
      </ul>
      {story && <Story news={story} onClose={() => setOpen(null)} />}
    </>
  )
}
