import { Link, useSearchParams } from 'react-router'
import { PageIntro } from '../components/PageIntro'
import ui from '../components/ui.module.css'
import { SIGNED_OUT } from '../content/studentHome'
import { safeNext, signInHref } from './data'
import { Problem } from './parts'
import styles from './student.module.css'

/** /home/sign-in: what's inside, and the way in. One of the site's own pages, with its bar. */
export function SignIn() {
  const [params] = useSearchParams()
  const error = params.get('error')
  return (
    <div className={ui.page}>
      <PageIntro intro={{ path: '~/proto/home', title: SIGNED_OUT.title, lede: SIGNED_OUT.lede }} spread>
        {error && <Problem>{SIGNED_OUT.errors[error] ?? SIGNED_OUT.errors.google}</Problem>}
        <a className={ui.primary} href={signInHref(safeNext(params.get('next')))} data-fog-clear="box">
          {SIGNED_OUT.cta}
        </a>
        <p className={ui.small} data-fog-clear>
          {SIGNED_OUT.who} {SIGNED_OUT.privacy}{' '}
          <Link className={ui.textLink} to="/privacy">
            {SIGNED_OUT.privacyLink}
          </Link>
        </p>
      </PageIntro>
      <ul className={ui.rows} role="list">
        {SIGNED_OUT.points.map((point) => (
          <li key={point.title} className={styles.point}>
            <h2 className={ui.name}>{point.title}</h2>
            <p>{point.text}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}
