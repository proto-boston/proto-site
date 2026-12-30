import { useEffect, useRef, useState, type FormEvent } from 'react'
import { REPORT_REASONS, type ReportReason } from '../../shared/match'
import { SAY_MAX } from '../../shared/protoverseInks'
import ui from '../components/ui.module.css'
import { TOGETHER } from '../content/protoverse'
import { REPORTING } from '../content/protoverseBoard'
import { api } from '../lib/api'
import styles from './together.module.css'

/** Something said out loud: `id` is what a report names. */
export interface Heard {
  id: number
  name: string
  text: string
  /** Yours can't be reported. */
  mine: boolean
}

/** The last few things said near you, and somewhere to say something back. Bubbles go after a few seconds, so this is where to catch what you missed. */
export function Together({ heard, problem, onSay }: { heard: readonly Heard[]; problem: string | null; onSay: (text: string) => boolean }) {
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.ctrlKey || event.metaKey || event.altKey || (event.target instanceof HTMLElement && event.target.closest('a, button, input, textarea, select'))) return
      event.preventDefault()
      box.current?.focus()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])

  const say = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const text = box.current!.value.trim()
    if (!text || onSay(text)) {
      box.current!.value = ''
      // Back to walking, and Enter again to say something else.
      box.current!.blur()
    }
  }
  return (
    <div className={styles.together}>
      {heard.length > 0 && (
        <ul className={styles.heard} aria-label={TOGETHER.heard} aria-live="polite">
          {heard.map((line) => (
            <Line key={line.id} line={line} />
          ))}
        </ul>
      )}
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <form className={styles.say} onSubmit={say}>
        <input ref={box} maxLength={SAY_MAX} aria-label={TOGETHER.say} placeholder={TOGETHER.placeholder} autoComplete="off" onKeyDown={(event) => event.key === 'Escape' && event.currentTarget.blur()} />
        <button type="submit">{TOGETHER.send}</button>
      </form>
    </div>
  )
}

function Line({ line }: { line: Heard }) {
  const [stage, setStage] = useState<'none' | 'why' | 'sending' | 'sent' | 'failed'>('none')
  const report = async (reason: ReportReason) => {
    setStage('sending')
    setStage(await api(`/home/speech/${line.id}/report`, { body: { reason, note: '' } }).then(() => 'sent' as const, () => 'failed' as const))
  }
  return (
    <li>
      <p>
        <strong>{line.name}</strong> {line.text}
        {!line.mine && stage === 'none' && (
          <button type="button" aria-label={TOGETHER.reportOf(line.name)} onClick={() => setStage('why')}>
            {TOGETHER.report}
          </button>
        )}
      </p>
      {(stage === 'why' || stage === 'sending') && (
        <div className={styles.why} role="group" aria-label={TOGETHER.why}>
          {REPORT_REASONS.map((reason) => (
            <button key={reason} type="button" className={`${ui.secondary} ${ui.small}`} disabled={stage === 'sending'} onClick={() => void report(reason)}>
              {REPORTING.reasons[reason]}
            </button>
          ))}
        </div>
      )}
      {(stage === 'sent' || stage === 'failed') && <p role="status">{stage === 'sent' ? TOGETHER.reported : TOGETHER.unreported}</p>}
    </li>
  )
}
