import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { VerseNews } from '../../shared/protoverse'
import ui from '../components/ui.module.css'
import { PROTOVERSE_PATH } from '../content/protoverse'
import { NEWS, VERSE_NEWS } from '../content/studentHome'
import { api } from '../lib/api'
import { formatDay } from '../lib/dates'
import look from './inbox.module.css'
import { Tile } from './parts'

const saying = ({ kind, question, person }: VerseNews) => VERSE_NEWS[kind === 'thanks' ? 'thanked' : kind === 'feedback' ? 'feedback' : question ? 'answered' : 'replied'](person.name.split(/\s+/)[0])

/** Answers and thanks from the Protoverse. Like announcements, having them open here is reading them, and what was new keeps its mark until you leave. */
export function VerseList({ items }: { items: readonly VerseNews[] }) {
  const [fresh] = useState(() => items.filter((item) => !item.read).map(({ id }) => id))
  useEffect(() => {
    // If this doesn't get through, they're still marked new the next time.
    if (fresh.length) void api('/home/news/read', { body: { ids: fresh } }).catch(() => {})
  }, [fresh])
  return (
    <section className={look.part} aria-labelledby="protoverse">
      <h2 id="protoverse">{VERSE_NEWS.title}</h2>
      <ul className={look.panels} role="list">
        {items.map((item) => (
          <li key={item.id} className={look.panel}>
            <div className={look.from}>
              <Tile name={item.person.name} photo={item.person.photo} />
              <div>
                <p>{item.person.name}</p>
                <p>{formatDay(item.day)}</p>
                {fresh.includes(item.id) && <p className={look.new}>{NEWS.fresh}</p>}
              </div>
            </div>
            <div className={look.says}>
              <h3>{saying(item)}</h3>
              {item.kind === 'thanks' && <p className={ui.small}>{VERSE_NEWS.helped}</p>}
              {/* A drawing can be posted with no words. */}
              {item.text && <p className={look.message}>{item.text}</p>}
            </div>
            <div className={look.act}>
              <Link className={ui.secondary} to={`${PROTOVERSE_PATH}?at=post:${item.post}`}>
                {VERSE_NEWS.open}
                <span className={ui.srOnly}>: {saying(item)}</span>
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
