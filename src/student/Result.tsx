import { useState } from 'react'
import type { OpenResult } from '../../shared/home'
import { LIMITS } from '../../shared/match'
import { Field, Form } from '../components/Form'
import ui from '../components/ui.module.css'
import { RESULT } from '../content/studentHome'
import { api } from '../lib/api'
import { useAct } from './data'
import look from './news.module.css'
import { Problem } from './parts'
import dialog from './projects.module.css'
import { Sheet } from './Sheet'
import styles from './student.module.css'

/** Over Home once a hackathon they went to is over: did they win anything? A win goes on the whole team's cards. */
export function ResultBanner({ result }: { result: OpenResult }) {
  const [open, setOpen] = useState(false)
  const { act, busy, error } = useAct()
  const send = (body: { prizes: string; project: string }) => api(`/home/results/${result.id}`, { method: 'POST', body })
  return (
    <>
      <aside className={`${look.banner} ${look.result}`} aria-label={RESULT.label}>
        <p>{RESULT.ask(result.name)}</p>
        <div>
          <button type="button" className={ui.primary} aria-haspopup="dialog" onClick={() => setOpen(true)}>
            {RESULT.won}
          </button>
          <button type="button" className={ui.secondary} disabled={busy !== null} onClick={() => void act('no', () => send({ prizes: '', project: '' }))}>
            {RESULT.no}
          </button>
        </div>
        <Problem>{error}</Problem>
      </aside>
      {open && (
        <Sheet labelledBy="result-title" className={dialog.dialog} onClose={() => setOpen(false)}>
          <h2 id="result-title" className={ui.name}>
            {RESULT.title(result.name)}
          </h2>
          <Form
            className={styles.form}
            submitLabel={RESULT.save}
            pendingLabel={RESULT.saving}
            onSubmit={async ({ prizes, project }) => {
              await send({ prizes, project })
              setOpen(false)
              await act('load', () => Promise.resolve())
            }}
          >
            <Field label={RESULT.prizes} wide>
              <textarea className={styles.box} name="prizes" rows={3} maxLength={410} required />
            </Field>
            <Field label={RESULT.project} wide>
              <input className={styles.box} name="project" defaultValue={result.team} maxLength={LIMITS.title} />
            </Field>
            {result.teammates.length > 0 && <p className={dialog.note}>{RESULT.team(result.teammates)}</p>}
          </Form>
        </Sheet>
      )}
    </>
  )
}
