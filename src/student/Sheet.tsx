import { useEffect, useRef, type ReactNode, type SyntheticEvent } from 'react'
import { IconButton } from '../components/IconButton'
import { CloseIcon } from '../components/icons'
import { PERSON } from '../content/studentHome'
import styles from './student.module.css'

/** A dialog that's open for as long as it's on the page. A press outside it closes it, as Escape does. */
export function Sheet({ labelledBy, className, onClose, children }: { labelledBy: string; className?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])
  // One can open over another, and React hands a close to both.
  const own = (event: SyntheticEvent) => event.target === event.currentTarget
  return (
    <dialog ref={ref} className={`${styles.dialog} ${className ?? ''}`} aria-labelledby={labelledBy} data-lenis-prevent data-fog-ignore onClose={(event) => own(event) && onClose()} onClick={(event) => own(event) && ref.current?.close()}>
      <IconButton className={styles.close} label={PERSON.close} onClick={() => ref.current?.close()}>
        <CloseIcon />
      </IconButton>
      {children}
    </dialog>
  )
}
