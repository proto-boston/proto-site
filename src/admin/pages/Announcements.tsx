import { useState } from 'react'
import type { AnnouncementAudience, AnnouncementInput, AnnouncementList, PostedAnnouncement } from '../../../shared/announcements'
import { api } from '../../lib/api'
import ui from '../admin.module.css'
import { ContentField } from '../components/ContentField'
import { Field } from '../components/Field'
import { FormDialog } from '../components/FormDialog'
import { PageHeader } from '../components/PageHeader'
import { useGated } from '../lib/access'
import { useToast } from '../lib/toast'
import styles from './Announcements.module.css'
import { ConfirmDialog } from './people/ConfirmDialog'
import { formatIsoDay, plural } from './people/format'
import shared from './people/people.module.css'
import { toApiError, useApi } from './people/useApi'

// Announcements: news from the board to students. Each is a banner on the student home until they
// read it, and stays in their mail. Emailing one as well asks first, with how many people that is.

const EMPTY: AnnouncementInput = { title: '', body: '', picture: '', link: '', hackathonId: null, ends: '' }

const describe = (item: PostedAnnouncement) =>
  [
    formatIsoDay(item.day),
    item.hackathon ? `Students going to ${item.hackathon}` : 'Every student',
    `Read by ${item.reads} of ${item.students}`,
    item.emailed !== null && `Emailed to ${plural(item.emailed, 'person', 'people')}`,
    item.ends && `Banner until ${formatIsoDay(item.ends)}`,
  ].filter((part) => part !== false && part !== '')

/** The one being written: a new one, or one that's posted. */
type Draft = AnnouncementInput & { id: number | null; email: boolean }

export function Component() {
  const { data, error, loading, setData } = useApi<AnnouncementList>('/admin/announcements')
  const toast = useToast()
  const locked = useGated()('community')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState<PostedAnnouncement | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<{ message: string; issues: Record<string, string> }>({ message: '', issues: {} })
  const reach = useApi<AnnouncementAudience>(draft ? `/admin/announcements/audience?hackathon=${draft.hackathonId ?? 0}` : null).data
  const items = data?.items ?? []

  /** What was wrong with a field goes once it's changed. */
  const change = (part: Partial<Draft>) => {
    setDraft((now) => now && { ...now, ...part })
    setFailure(({ issues }) => ({ message: '', issues: Object.fromEntries(Object.entries(issues).filter(([key]) => !(key in part))) }))
  }
  const open = (next: Draft | null) => {
    setDraft(next)
    setConfirming(false)
    setFailure({ message: '', issues: {} })
  }
  /** One change at a time; what went wrong stays with the dialog that's open. */
  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    setFailure({ message: '', issues: {} })
    try {
      await work()
    } catch (caught) {
      const { message, issues } = toApiError(caught)
      setConfirming(false)
      setFailure({ message, issues: issues ?? {} })
    } finally {
      setBusy(false)
    }
  }

  const save = () =>
    run(async () => {
      if (!draft) return
      const { id, email, hackathonId, ...words } = draft
      if (id !== null) {
        const { item } = await api<{ item: PostedAnnouncement }>(`/admin/announcements/${id}`, { method: 'PUT', body: words })
        setData((now) => now && { ...now, items: now.items.map((one) => (one.id === id ? item : one)) })
        toast('Announcement saved')
      } else {
        const { item, failed } = await api<{ item: PostedAnnouncement; failed: number }>('/admin/announcements', { body: { ...words, hackathonId, email } })
        setData((now) => now && { ...now, items: [item, ...now.items] })
        toast(failed ? { text: `Posted, but ${plural(failed, 'email')} didn’t go out`, tone: 'error' } : 'Announcement posted')
      }
      open(null)
    })

  const remove = () =>
    run(async () => {
      if (!deleting) return
      await api(`/admin/announcements/${deleting.id}`, { method: 'DELETE' })
      setData((now) => now && { ...now, items: now.items.filter(({ id }) => id !== deleting.id) })
      toast('Announcement deleted')
      setDeleting(null)
    })

  return (
    <div className={shared.page}>
      <PageHeader
        title="Announcements"
        count={data ? items.length : undefined}
        lede="News for students on the student home. The newest is a banner on their Home until they read it, and all of them stay in their inbox."
        actions={
          <button type="button" className={ui.primary} {...locked} onClick={() => open({ ...EMPTY, id: null, email: false })}>
            New announcement
          </button>
        }
      />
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
          <h2>Nothing announced yet</h2>
          <p>Write one when applications open, a room changes or a deadline is close.</p>
        </div>
      ) : (
        <ul className={styles.list}>
          {items.map((item) => (
            <li key={item.id} className={shared.panel}>
              {item.picture && <img src={item.picture} alt="" />}
              <div>
                <h2>{item.title}</h2>
                <p className={styles.facts}>
                  {describe(item).map((fact) => (
                    <span key={String(fact)}>{fact}</span>
                  ))}
                </p>
                <p className={styles.body}>{item.body}</p>
                {item.link && (
                  <a className={ui.link} href={item.link} target="_blank" rel="noopener noreferrer">
                    {item.link}
                  </a>
                )}
              </div>
              <div className={styles.actions}>
                <button type="button" className={`${ui.ghost} ${ui.small}`} {...locked} onClick={() => open({ ...item, email: false })}>
                  Edit<span className={ui.srOnly}> {item.title}</span>
                </button>
                <button
                  type="button"
                  className={`${ui.dangerGhost} ${ui.small}`}
                  {...locked}
                  onClick={() => {
                    setFailure({ message: '', issues: {} })
                    setDeleting(item)
                  }}
                >
                  Delete<span className={ui.srOnly}> {item.title}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <FormDialog
        open={draft !== null && !confirming}
        title={draft?.id ? 'Edit announcement' : 'New announcement'}
        submitLabel={draft?.id ? 'Save' : 'Post'}
        busy={busy}
        error={failure.message}
        gated={locked}
        onSubmit={() => (draft?.email ? setConfirming(true) : void save())}
        onClose={() => open(null)}
      >
        {draft && (
          <>
            <Field label="Title" error={failure.issues.title}>
              {(control) => <input {...control} className={ui.input} maxLength={100} value={draft.title} onChange={(event) => change({ title: event.target.value })} />}
            </Field>
            <Field label="Text" hint="The inbox shows how it starts. Read More opens all of it." error={failure.issues.body}>
              {(control) => <textarea {...control} className={ui.input} rows={5} maxLength={2000} value={draft.body} onChange={(event) => change({ body: event.target.value })} />}
            </Field>
            {draft.id === null && (
              <Field label="Who it’s for" hint={reach && plural(reach.students, 'student')} error={failure.issues.hackathonId}>
                {(control) => (
                  <select {...control} className={ui.input} value={draft.hackathonId ?? ''} onChange={(event) => change({ hackathonId: Number(event.target.value) || null })}>
                    <option value="">Every student</option>
                    {data?.hackathons.map(({ id, name }) => (
                      <option key={id} value={id}>
                        Students going to {name}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            )}
            <ContentField
              field={{ key: 'picture', column: 'picture', label: 'Picture (optional)', type: 'image', hint: 'Upload one, or paste its address.' }}
              value={draft.picture}
              issues={failure.issues}
              onChange={(picture) => change({ picture: String(picture) })}
            />
            <Field label="Link (optional)" hint="A button at the end of the text." error={failure.issues.link}>
              {(control) => <input {...control} className={ui.input} inputMode="url" placeholder="https://… or /hackathons" value={draft.link} onChange={(event) => change({ link: event.target.value })} />}
            </Field>
            <Field label="Last day as a banner (optional)" hint="It stays in their inbox after that." error={failure.issues.ends}>
              {(control) => <input {...control} className={ui.input} type="date" value={draft.ends} onChange={(event) => change({ ends: event.target.value })} />}
            </Field>
            {draft.id === null && (
              <ContentField
                field={{ key: 'email', column: 'email', label: 'Also email it', type: 'boolean', hint: reach ? `Goes to ${plural(reach.emails, 'person', 'people')}, leaving out anyone who unsubscribed.` : '' }}
                value={draft.email}
                issues={failure.issues}
                onChange={(email) => change({ email: Boolean(email) })}
              />
            )}
          </>
        )}
      </FormDialog>

      <ConfirmDialog
        open={confirming}
        title={reach ? `Post this and email ${plural(reach.emails, 'person', 'people')}?` : 'Post this and email it?'}
        confirmLabel="Post and Email"
        busy={busy}
        onConfirm={() => void save()}
        onCancel={() => setConfirming(false)}
      >
        <p>An email can’t be taken back. You can still edit or delete the announcement on the site.</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? `Delete “${deleting.title}”?` : 'Delete it?'}
        confirmLabel="Delete announcement"
        danger
        busy={busy}
        error={failure.message}
        onConfirm={() => void remove()}
        onCancel={() => setDeleting(null)}
      >
        <p>It goes from every student’s home and inbox at once.</p>
      </ConfirmDialog>
    </div>
  )
}
