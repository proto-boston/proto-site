import { useState } from 'react'
import { useRevalidator } from 'react-router'
import { REPORT_REASONS } from '../../../shared/match'
import type { StudentReport } from '../../../shared/reports'
import { REPORT_COPY } from '../../content/studentHome'
import { api } from '../../lib/api'
import ui from '../admin.module.css'
import { PageHeader } from '../components/PageHeader'
import { useGated } from '../lib/access'
import { useToast } from '../lib/toast'
import styles from './Announcements.module.css'
import { ConfirmDialog } from './people/ConfirmDialog'
import { formatIsoDay } from './people/format'
import shared from './people/people.module.css'
import { toApiError, useApi } from './people/useApi'

// Cards students have reported. The board reads what was said and what's on the card, then hides a
// picture, takes the whole profile down, or leaves it, and marks the report done. All of it can be undone.

export function Component() {
  const { data, error, loading, reload } = useApi<{ items: StudentReport[] }>('/admin/student-reports')
  const toast = useToast()
  const locked = useGated()('community')
  const { revalidate } = useRevalidator()
  const [taking, setTaking] = useState<StudentReport['student'] | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const items = data?.items ?? []

  const change = async (path: string, body: object, said: string) => {
    setBusy(true)
    setFailure('')
    try {
      await api(`/admin/${path}`, { method: 'PATCH', body })
      toast(said)
      setTaking(null)
      // One change can show on several reports, and in the sidebar's count.
      reload()
      void revalidate()
    } catch (caught) {
      const { message } = toApiError(caught)
      if (taking) setFailure(message)
      else toast({ text: message, tone: 'error' })
    } finally {
      setBusy(false)
    }
  }
  const off = { ...locked, disabled: busy || locked.disabled }

  return (
    <div className={shared.page}>
      <PageHeader title="Student reports" count={data ? items.filter((item) => !item.closedBy).length : undefined} lede="Cards students have reported in the directory. The person a report is about is never told who sent it, so don’t tell them either." />
      <p className={shared.error} role="alert" hidden={!error}>
        {error?.message}
      </p>
      {!data && loading ? (
        <div className={shared.panel} aria-hidden="true">
          <span className={ui.skeleton} style={{ width: 220, marginBottom: 14 }} />
          <span className={ui.skeleton} style={{ width: 320 }} />
        </div>
      ) : data && items.length === 0 ? (
        <div className={`${shared.panel} ${shared.empty}`}>
          <h2>No reports</h2>
          <p>When a student reports someone’s card, it shows up here.</p>
        </div>
      ) : (
        <ul className={styles.list}>
          {items.map(({ id, reason, note, day, reporter, closedBy, student }) => {
            const { photo } = student
            const words = [
              ['Pronouns', student.pronouns],
              ['About', student.bio],
              ['Skills', student.skills.join(', ')],
              ['Hopes', student.hopes],
              ['Looking for', student.wants],
              ['Discord', student.discord],
              ['Instagram', student.instagram],
              ['X', student.x],
              ['LinkedIn', student.linkedin],
              ['GitHub', student.github],
              ['Devpost', student.devpost],
              ['Wins', student.awards.join('\n')],
            ].filter(([, text]) => text)
            return (
              <li key={id} className={shared.panel} data-done={closedBy ? '' : undefined}>
                <div>
                  <h2>
                    {student.name}
                    {student.down && <span className={styles.state}>Taken down</span>}
                  </h2>
                  <p className={styles.facts}>
                    <span>{student.email}</span>
                    <span>{formatIsoDay(day)}</span>
                    <span>{reporter ? `Reported by ${reporter.name} (${reporter.email})` : 'Reported by someone who has left'}</span>
                    {closedBy && <span>Marked done by {closedBy}</span>}
                  </p>
                  <p className={styles.reason}>{REPORT_REASONS.includes(reason) ? REPORT_COPY[reason] : reason}</p>
                  {note && <p className={styles.body}>{note}</p>}
                  <details className={styles.card}>
                    <summary>What’s on the card</summary>
                    <ul className={styles.pictures}>
                      {photo && (
                        <li>
                          <img src={photo.picture} alt={`${student.name}’s headshot`} data-hidden={photo.hidden || undefined} loading="lazy" />
                          <p>Headshot</p>
                          <button type="button" className={`${ui.ghost} ${ui.small}`} {...off} onClick={() => void change(`student-profiles/${student.id}`, { photoHidden: !photo.hidden }, photo.hidden ? 'Headshot shown again' : 'Headshot hidden')}>
                            {photo.hidden ? 'Show it again' : 'Hide'}
                          </button>
                        </li>
                      )}
                      {student.projects.map((project) => (
                        <li key={project.id}>
                          {project.picture && <img src={project.picture} alt={`Picture of ${project.title}`} data-hidden={project.hidden || undefined} loading="lazy" referrerPolicy="no-referrer" />}
                          <p>
                            {project.title}
                            {project.link && <span>{project.link}</span>}
                          </p>
                          <button type="button" className={`${ui.ghost} ${ui.small}`} {...off} onClick={() => void change(`student-projects/${project.id}`, { hidden: !project.hidden }, project.hidden ? 'Project shown again' : 'Project hidden')}>
                            {project.hidden ? 'Show it again' : 'Hide'}
                          </button>
                        </li>
                      ))}
                    </ul>
                    <dl>
                      {words.map(([label, text]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{text}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                </div>
                <div className={styles.actions}>
                  <button type="button" className={`${ui.ghost} ${ui.small}`} {...off} onClick={() => void change(`student-reports/${id}`, { closed: !closedBy }, closedBy ? 'Report opened again' : 'Report marked done')}>
                    {closedBy ? 'Open again' : 'Mark done'}
                  </button>
                  {student.down ? (
                    <button type="button" className={`${ui.ghost} ${ui.small}`} {...off} onClick={() => void change(`student-profiles/${student.id}`, { down: false }, `${student.name}’s profile is back up`)}>
                      Put profile back up
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={`${ui.dangerGhost} ${ui.small}`}
                      {...off}
                      onClick={() => {
                        setFailure('')
                        setTaking(student)
                      }}
                    >
                      Take profile down
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <ConfirmDialog
        open={taking !== null}
        title={taking ? `Take ${taking.name}’s profile down?` : 'Take it down?'}
        confirmLabel="Take profile down"
        danger
        busy={busy}
        error={failure}
        onConfirm={() => void (taking && change(`student-profiles/${taking.id}`, { down: true }, `${taking.name}’s profile is down`))}
        onCancel={() => setTaking(null)}
      >
        <p>It leaves every directory at once, and their open invites are withdrawn. They’ll see that Proto took it down and how to write to us. You can put it back up here.</p>
      </ConfirmDialog>
    </div>
  )
}
