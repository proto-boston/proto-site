import { useState } from 'react'
import { useRevalidator } from 'react-router'
import { REPORT_REASONS, type ReportReason } from '../../../shared/match'
import { DRAWING_INKS } from '../../../shared/protoverseInks'
import type { StudentReport, VerseReport } from '../../../shared/reports'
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
// Reported Protoverse posts and replies are listed with them: remove one, keep it, or stop whoever
// wrote it from posting. Something said out loud there is gone by then, so it's only read and marked done.

const reasonOf = (reason: ReportReason) => (REPORT_REASONS.includes(reason) ? REPORT_COPY[reason] : reason)

/** A drawing as it was posted: 48 squares across, 32 down. */
function Drawing({ squares, by }: { squares: string; by: string }) {
  return (
    <svg className={styles.drawing} viewBox="0 0 48 32" shapeRendering="crispEdges" role="img" aria-label={`${by}’s drawing`}>
      <rect width="48" height="32" fill={DRAWING_INKS[0]} />
      {Array.from(squares, (ink, i) => ink !== '0' && <rect key={i} x={i % 48} y={Math.floor(i / 48)} width="1" height="1" fill={DRAWING_INKS[Number(ink)]} />)}
    </svg>
  )
}

export function Component() {
  const { data, error, loading, reload } = useApi<{ items: StudentReport[]; posts: VerseReport[] }>('/admin/student-reports')
  const toast = useToast()
  const locked = useGated()('community')
  const { revalidate } = useRevalidator()
  const [taking, setTaking] = useState<StudentReport['student'] | null>(null)
  const [muting, setMuting] = useState<VerseReport['author'] | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const items = data?.items ?? []
  const posts = data?.posts ?? []

  const change = async (path: string, body: object, said: string) => {
    setBusy(true)
    setFailure('')
    try {
      await api(`/admin/${path}`, { method: 'PATCH', body })
      toast(said)
      setTaking(null)
      setMuting(null)
      // One change can show on several reports, and in the sidebar's count.
      reload()
      void revalidate()
    } catch (caught) {
      const { message } = toApiError(caught)
      if (taking || muting) setFailure(message)
      else toast({ text: message, tone: 'error' })
    } finally {
      setBusy(false)
    }
  }
  const off = { ...locked, disabled: busy || locked.disabled }

  return (
    <div className={shared.page}>
      <PageHeader title="Student reports" count={data ? items.filter((item) => !item.closedBy).length + posts.filter((post) => !post.closedBy).length : undefined} lede="Cards students have reported in the directory, and posts, replies and speech bubbles reported in the Protoverse. The person a report is about is never told who sent it, so don’t tell them either." />
      <p className={shared.error} role="alert" hidden={!error}>
        {error?.message}
      </p>
      {!data && loading ? (
        <div className={shared.panel} aria-hidden="true">
          <span className={ui.skeleton} style={{ width: 220, marginBottom: 14 }} />
          <span className={ui.skeleton} style={{ width: 320 }} />
        </div>
      ) : data && items.length + posts.length === 0 ? (
        <div className={`${shared.panel} ${shared.empty}`}>
          <h2>No reports</h2>
          <p>When a student reports someone’s card, post, reply or speech bubble, it shows up here.</p>
        </div>
      ) : (
        <ul className={styles.list}>
          {posts.map(({ what, id, text, drawing, author, hidden, removed, deleted, closedBy, reports }) => {
            const path = `student-${{ post: 'posts', reply: 'replies', speech: 'speech' }[what]}/${id}`
            return (
              <li key={`${what} ${id}`} className={shared.panel} data-done={closedBy ? '' : undefined}>
                <div>
                  <h2>
                    {author.name}’s {what === 'speech' ? 'speech bubble' : what}
                    {removed ? <span className={styles.state}>Removed</span> : hidden && <span className={styles.state}>Hidden</span>}
                    {author.muted && <span className={styles.state}>Stopped from posting</span>}
                  </h2>
                  <p className={styles.facts}>
                    <span>{author.email}</span>
                    {deleted && <span>Deleted by its author</span>}
                    {closedBy && <span>Marked done by {closedBy}</span>}
                  </p>
                  {text && <p className={styles.body}>{text}</p>}
                  {drawing && <Drawing squares={drawing} by={author.name} />}
                  {reports.map((report) => (
                    <div key={report.id}>
                      <p className={styles.reason}>{reasonOf(report.reason)}</p>
                      <p className={styles.facts}>
                        <span>{formatIsoDay(report.day)}</span>
                        <span>{report.reporter ? `Reported by ${report.reporter.name} (${report.reporter.email})` : 'Reported by someone who has left'}</span>
                      </p>
                      {report.note && <p className={styles.body}>{report.note}</p>}
                    </div>
                  ))}
                </div>
                <div className={styles.actions}>
                  {(!closedBy || removed) && (
                    <button type="button" className={`${ui.ghost} ${ui.small}`} {...off} onClick={() => void change(path, { removed: false }, removed ? 'Put back' : what === 'speech' ? 'Report marked done' : 'Kept')}>
                      {removed ? 'Put it back' : what === 'speech' ? 'Mark done' : 'Keep'}
                    </button>
                  )}
                  {!removed && what !== 'speech' && (
                    <button type="button" className={`${ui.dangerGhost} ${ui.small}`} {...off} onClick={() => void change(path, { removed: true }, 'Removed')}>
                      Remove
                    </button>
                  )}
                  {author.muted ? (
                    <button type="button" className={`${ui.ghost} ${ui.small}`} {...off} onClick={() => void change(`student-posting/${author.id}`, { muted: false }, `${author.name} can post again`)}>
                      Let them post
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={`${ui.dangerGhost} ${ui.small}`}
                      {...off}
                      onClick={() => {
                        setFailure('')
                        setMuting(author)
                      }}
                    >
                      Stop them posting
                    </button>
                  )}
                </div>
              </li>
            )
          })}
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
                  <p className={styles.reason}>{reasonOf(reason)}</p>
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
      <ConfirmDialog
        open={muting !== null}
        title={muting ? `Stop ${muting.name} posting?` : 'Stop them posting?'}
        confirmLabel="Stop them posting"
        danger
        busy={busy}
        error={failure}
        onConfirm={() => void (muting && change(`student-posting/${muting.id}`, { muted: true }, `${muting.name} can’t post now`))}
        onCancel={() => setMuting(null)}
      >
        <p>They can’t post, reply or speak in the Protoverse. What they’ve already posted stays unless you remove it. You can let them post again here.</p>
      </ConfirmDialog>
    </div>
  )
}
