import { useId, useRef } from 'react'
import type { Student } from '../../shared/home'
import ui from '../components/ui.module.css'
import { PROFILE } from '../content/studentHome'
import { useAct } from './data'
import { Avatar, Problem, Tick } from './parts'
import { PHOTO_ACCEPT, removePhoto, uploadPhoto } from './photo'
import styles from './student.module.css'

/** Your photo, with a button to put one up or take it down. Each saves by itself, at once. */
export function PhotoField({ me, shown, onShow }: { me: Student; shown: boolean; onShow: (shown: boolean) => void }) {
  const { act, busy, error } = useAct()
  const picker = useRef<HTMLInputElement>(null)
  const labelId = useId()
  const send = async (file: File | undefined) => {
    if (file && (await act('upload', () => uploadPhoto(file)))) onShow(true)
    // So choosing the same file again counts as a change.
    if (picker.current) picker.current.value = ''
  }
  return (
    <div className={styles.photo} role="group" aria-labelledby={labelId}>
      <p id={labelId} className={styles.legend}>
        {PROFILE.photo}
      </p>
      <div className={styles.photoRow}>
        <Avatar name={me.name} photo={shown ? me.avatarUrl : null} />
        <div>
          <div className={styles.buttons}>
            <button type="button" className={ui.secondary} disabled={busy !== null} onClick={() => picker.current?.click()}>
              {busy === 'upload' ? PROFILE.photoSending : me.uploadedPhoto ? PROFILE.photoChange : PROFILE.photoUpload}
            </button>
            {me.uploadedPhoto && (
              <button type="button" className={styles.quiet} disabled={busy !== null} onClick={() => void act('remove', removePhoto)}>
                {PROFILE.photoRemove}
              </button>
            )}
          </div>
          {me.avatarUrl && <Tick label={PROFILE.photoShow} on={shown} onChange={onShow} />}
        </div>
        <input ref={picker} type="file" hidden accept={PHOTO_ACCEPT} aria-labelledby={labelId} onChange={(event) => void send(event.target.files?.[0])} />
      </div>
      <Problem>{error}</Problem>
    </div>
  )
}
