import { Link, useLoaderData } from 'react-router'
import type { HomeData } from '../../shared/home'
import { PACES } from '../../shared/match'
import ui from '../components/ui.module.css'
import { PROTO_DISCORD } from '../content/site'
import { HOW, PACE_COPY } from '../content/studentHome'
import look from './dashboard.module.css'
import { PaceFace } from './faces'
import { Shell } from './Shell'

/** /home/how-it-works: the platform from start to finish, and what the paces mean. */
export function HowItWorks() {
  const { me } = useLoaderData<HomeData>()
  return (
    <Shell me={me} title={HOW.title} lede={HOW.lede}>
      <div className={look.how}>
        <ol role="list">
          {HOW.steps.map(({ title, text, link }, index) => (
            <li key={title}>
              <span aria-hidden="true">{index + 1}</span>
              <div>
                <h2 className={ui.name}>{title}</h2>
                <p>{text}</p>
                <Link className={ui.textLink} to={link.href}>
                  {link.label}
                </Link>
              </div>
            </li>
          ))}
        </ol>
        <aside>
          <section>
            <h2 className={ui.name}>{HOW.paces}</h2>
            <p>{HOW.pacesText}</p>
            <ul role="list">
              {PACES.map((pace) => (
                <li key={pace}>
                  <PaceFace pace={pace} />
                  <div>
                    <h3>{PACE_COPY[pace].label}</h3>
                    <p className={ui.small}>{PACE_COPY[pace].text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className={ui.name}>{HOW.stuck}</h2>
            <p>{HOW.stuckText}</p>
            <a className={ui.secondary} href={PROTO_DISCORD} target="_blank" rel="noopener noreferrer">
              {HOW.discord} <span aria-hidden="true">↗</span>
              <span className={ui.srOnly}> (opens in a new tab)</span>
            </a>
          </section>
        </aside>
      </div>
    </Shell>
  )
}
