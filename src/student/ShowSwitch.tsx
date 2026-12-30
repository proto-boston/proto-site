import { useId, useState } from 'react'
import { VISITORS } from '../content/protoverseYou'
import { api } from '../lib/api'
import look from './showSwitch.module.css'

/** Whether the Protoverse shows you to people who haven't signed in. It saves as it's flipped. */
export function ShowSwitch({ shown, label = VISITORS.label, onSaved }: { shown: boolean; label?: string; onSaved?: () => void }) {
  const [on, setOn] = useState(shown)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const id = useId()

  const flip = async (next: boolean) => {
    setOn(next)
    setFailed(false)
    setSaving(true)
    try {
      await api('/home/public', { method: 'PUT', body: { public: next } })
      onSaved?.()
    } catch {
      setOn(!next)
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={look.row}>
      <label htmlFor={id}>{label}</label>
      <input id={id} type="checkbox" role="switch" checked={on} disabled={saving} aria-describedby={`${id}-text`} onChange={(event) => void flip(event.target.checked)} />
      <p id={`${id}-text`}>{VISITORS.text}</p>
      {failed && (
        <p role="alert" className={look.failed}>
          {VISITORS.failed}
        </p>
      )}
    </div>
  )
}
