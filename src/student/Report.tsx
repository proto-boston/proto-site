import { useState } from 'react'
import { LIMITS, REPORT_REASONS, type ReportReason } from '../../shared/match'
import ui from '../components/ui.module.css'
import { REPORT, REPORT_COPY } from '../content/studentHome'
import { api } from '../lib/api'
import { useAct } from './data'
import { Choices, Count, Problem } from './parts'
import styles from './student.module.css'

/** At the foot of someone's card: tell Proto something's wrong with it. They're never told who did. */
export function Report({ id, name }: { id: number; name: string }) {
  const { act, busy, error } = useAct()
  const [stage, setStage] = useState<'closed' | 'open' | 'sent'>('closed')
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [note, setNote] = useState('')
  if (stage === 'sent') {
    return (
      <p className={styles.note} role="status">
        {REPORT.sent}
      </p>
    )
  }
  if (stage === 'closed') {
    return (
      <button type="button" className={`${styles.quiet} ${styles.report}`} onClick={() => setStage('open')}>
        {REPORT.open}
        <span className={ui.srOnly}> {name}</span>
      </button>
    )
  }
  return (
    <form
      className={styles.options}
      onSubmit={async (event) => {
        event.preventDefault()
        if (reason && (await act('report', () => api(`/home/people/${id}/report`, { body: { reason, note } })))) setStage('sent')
      }}
    >
      <Choices name="reason" legend={REPORT.reason(name)} choices={REPORT_REASONS.map((value) => ({ value, label: REPORT_COPY[value] }))} picked={reason ? [reason] : []} onPick={([value]) => setReason(value as ReportReason)} single />
      <div className={styles.counted}>
        <label className={ui.small} htmlFor="report-note">
          {REPORT.note}
        </label>
        <textarea id="report-note" className={styles.box} rows={3} maxLength={LIMITS.report} aria-describedby="report-count" value={note} onChange={(event) => setNote(event.target.value)} />
        <Count id="report-count" length={note.length} max={LIMITS.report} />
      </div>
      <Problem>{error}</Problem>
      <div className={styles.buttons}>
        <button type="submit" className={ui.secondary} disabled={!reason || busy !== null}>
          {busy ? REPORT.sending : REPORT.send}
        </button>
        <button type="button" className={styles.quiet} onClick={() => setStage('closed')}>
          {REPORT.cancel}
        </button>
      </div>
    </form>
  )
}
