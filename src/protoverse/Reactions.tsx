import { useEffect } from 'react'
import { PROTOVERSE } from '../content/protoverse'
import type { Doing } from './crowd'
import styles from './protoverse.module.css'

const ALL = Object.entries(PROTOVERSE.reactions) as [Doing, string][]

/** What your own person can do for the people around them, by button or by number key. */
export function Reactions({ onReact }: { onReact: (doing: Doing) => void }) {
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || (event.target instanceof HTMLElement && event.target.closest('input, textarea, select'))) return
      const one = ALL[Number(event.key) - 1]
      if (one) onReact(one[0])
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  })
  return (
    <div className={styles.reactions} role="group" aria-label={PROTOVERSE.react}>
      {ALL.map(([doing, label], at) => (
        <button key={doing} type="button" onClick={() => onReact(doing)}>
          <kbd>{at + 1}</kbd>
          {label}
        </button>
      ))}
    </div>
  )
}
