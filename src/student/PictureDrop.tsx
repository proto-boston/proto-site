import { useId, useState, type DragEvent } from 'react'
import ui from '../components/ui.module.css'
import { DROP } from '../content/studentHome'
import { PHOTO_ACCEPT } from './photo'
import look from './setup.module.css'

/** Three snapshots in a pile: a face in shades, a view, a face with a smile. */
const Pile = () => (
  <svg viewBox="0 0 168 84" width="168" height="84" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <g className={look.snap} transform="rotate(-10 42 42)">
      <rect x="17" y="17" width="50" height="50" rx="4" />
      <circle cx="42" cy="40" r="13" />
      <path d="M30 36h24M33 36c0 7 8 7 8.5 0M42.5 36c.5 7 8.5 7 8.5 0M37 47c3 2.5 7 2.5 10 0" />
    </g>
    <g className={look.snap} transform="rotate(9 126 46)">
      <rect x="101" y="21" width="50" height="50" rx="4" />
      <circle cx="126" cy="46" r="13" />
      <path d="M121 42v.1M131 42v.1M119.5 49c3.5 4.5 9.5 4.5 13 0" />
    </g>
    <g className={look.view}>
      <rect x="58" y="16" width="54" height="54" rx="4" />
      <path d="M58 60l15-19 11 12 8-9 20 20M97 30.5v.1" />
    </g>
  </svg>
)

/**
 * A place for one picture: press it to choose a file, or drop one on it. A real file input under the
 * look, so it's a field like any other. What's picked goes to `onFile` at once.
 */
export function PictureDrop({ name, label, src, shape, busy, issue, issueId, onFile }: { name: string; label: string; src: string | null; shape: 'square' | 'wide'; busy: boolean; issue?: string; issueId?: string; onFile: (file: File) => void }) {
  const [over, setOver] = useState(false)
  const kinds = useId()
  const drag = (on: boolean) => (event: DragEvent) => {
    event.preventDefault()
    setOver(on)
  }
  return (
    <label
      className={look.drop}
      data-shape={shape}
      data-full={src ? '' : undefined}
      data-over={over || undefined}
      data-wrong={issue ? '' : undefined}
      onDragEnter={drag(true)}
      onDragOver={drag(true)}
      onDragLeave={drag(false)}
      onDrop={(event) => {
        drag(false)(event)
        const file = event.dataTransfer.files[0]
        if (file && !busy) onFile(file)
      }}
    >
      <input
        className={ui.srOnly}
        type="file"
        name={name}
        accept={PHOTO_ACCEPT}
        disabled={busy}
        aria-invalid={issue ? true : undefined}
        aria-describedby={[kinds, issue && issueId].filter(Boolean).join(' ')}
        onChange={(event) => {
          const file = event.target.files?.[0]
          // So choosing the same file again counts as a change.
          event.target.value = ''
          if (file) onFile(file)
        }}
      />
      {src ? <img src={src} alt="" /> : <Pile />}
      <span className={look.dropText}>
        <span>
          {busy ? DROP.sending : src ? DROP.change : label}
          {src && !busy && <span className={ui.srOnly}>: {label}</span>}
        </span>
        <span id={kinds} className={src ? ui.srOnly : ui.small}>
          {DROP.kinds}
        </span>
      </span>
    </label>
  )
}
