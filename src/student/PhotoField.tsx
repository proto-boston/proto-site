import type { Student } from '../../shared/home'
import { FieldIssue } from '../components/Form'
import { DROP, PROFILE } from '../content/studentHome'
import { isOut, useAct } from './data'
import { Problem } from './parts'
import { removePhoto, uploadPhoto } from './photo'
import { PictureDrop } from './PictureDrop'
import styles from './student.module.css'

/** Your headshot. It saves by itself, at once. Others keep seeing one, so once you're published it's swapped, not taken down. */
export function PhotoField({ me }: { me: Student }) {
  const { act, busy, error } = useAct()
  return (
    <FieldIssue name="photo">
      {(issue, issueId) => (
        <div className={styles.photo}>
          <p className={styles.legend}>{PROFILE.photo}</p>
          <PictureDrop name="photo" label={DROP.headshot} src={me.photo} shape="square" busy={busy === 'upload'} issue={me.photo ? undefined : issue} issueId={issueId} onFile={(file) => void act('upload', () => uploadPhoto(file))} />
          {me.photo && !isOut(me) && (
            <button type="button" className={styles.quiet} disabled={busy !== null} onClick={() => void act('remove', removePhoto)}>
              {DROP.remove}
            </button>
          )}
          {me.photoHidden && <p className={styles.waiting}>{PROFILE.photoHidden}</p>}
          {issue && !me.photo && (
            <p id={issueId} className={styles.error}>
              {issue}
            </p>
          )}
          <Problem>{error}</Problem>
        </div>
      )}
    </FieldIssue>
  )
}
