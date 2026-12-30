import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Award, DevpostHackathon } from '../../shared/home'
import { LIMITS } from '../../shared/match'
import { accoladeOf } from '../components/accolade'
import { Field, Form } from '../components/Form'
import select from '../components/Select.module.css'
import ui from '../components/ui.module.css'
import { ACCOLADES } from '../content/studentHome'
import { api } from '../lib/api'
import { useAct } from './data'
import { Problem } from './parts'
import look from './projects.module.css'
import { Sheet } from './Sheet'
import styles from './student.module.css'
import { usePlace } from './usePlace'

/** How many a card shows before the button for the rest. */
const FIRST = 6

/** The seal's edge: a circle that ripples sixteen times on its way round. */
const EDGE = `M${Array.from({ length: 192 }, (_, step) => {
  const turn = (step / 192) * 2 * Math.PI
  const out = 45.5 + 2.5 * Math.cos(turn * 16)
  return `${(50 + out * Math.cos(turn)).toFixed(1)} ${(50 + out * Math.sin(turn)).toFixed(1)}`
}).join('L')}Z`

const PLACES = [
  { place: '1', named: /\b(1st|first|grand prize|overall winner)\b/i },
  { place: '2', named: /\b(2nd|second)\b/i },
  { place: '3', named: /\b(3rd|third)\b/i },
]

/** A win's badge: the hackathon's own icon in a seal, in the colour of the place if it was one. A trophy stands in for a missing icon. */
function Seal({ award }: { award: Award }) {
  const [gone, setGone] = useState(false)
  return (
    <span className={look.seal} data-place={PLACES.find(({ named }) => named.test(award.prize))?.place} aria-hidden="true">
      <svg viewBox="0 0 100 100">
        <path d={EDGE} />
        <circle cx="50" cy="50" r="38" />
        {(!award.icon || gone) && <path className={look.trophy} d="M37 32h26v12a13 13 0 0 1-26 0zM37 36h-7c0 9 3 13 8 13M63 36h7c0 9-3 13-8 13M50 57v8M41 69h18" />}
      </svg>
      {award.icon && !gone && <img src={award.icon} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setGone(true)} />}
    </span>
  )
}

function Words({ award }: { award: Award }) {
  const { prize, rank, hackathon } = accoladeOf({ placement: award.prize, track: '', event: award.hackathon })
  return (
    <span className={look.words}>
      <span className={look.title}>{[rank, prize].filter(Boolean).join(', ')}</span>
      <span className={look.where}>{hackathon}</span>
    </span>
  )
}

/** The prizes someone's won, newest first. One that can be checked opens the project or the win. */
export function AwardList({ awards }: { awards: readonly Award[] }) {
  const [all, setAll] = useState(false)
  return (
    <>
      <ul className={look.awards} role="list">
        {(all ? awards : awards.slice(0, FIRST)).map((award) => (
          <li key={award.id}>
            {award.link ? (
              <a className={look.award} href={award.link} target="_blank" rel="noopener noreferrer">
                <Seal award={award} />
                <Words award={award} />
                <span className={ui.srOnly}> (opens in a new tab)</span>
              </a>
            ) : (
              <div className={look.award}>
                <Seal award={award} />
                <Words award={award} />
              </div>
            )}
          </li>
        ))}
      </ul>
      {!all && awards.length > FIRST && (
        <button type="button" className={`${ui.secondary} ${look.rest}`} onClick={() => setAll(true)}>
          {ACCOLADES.all(awards.length)}
        </button>
      )}
    </>
  )
}

/** Yours, on the form: each to take off, and a button for one Devpost didn't bring. */
export function AwardsField({ awards, onAdd }: { awards: readonly Award[]; onAdd: () => void }) {
  const { act, busy, error } = useAct()
  return (
    <div className={look.field}>
      {awards.length > 0 && (
        <ul className={look.awards} role="list">
          {awards.map((award) => (
            <li key={award.id}>
              <div className={look.award}>
                <Seal award={award} />
                <Words award={award} />
              </div>
              <div className={look.change}>
                <button type="button" className={styles.quiet} disabled={busy !== null} onClick={() => void act('remove', () => api(`/home/awards/${award.id}`, { method: 'DELETE' }))}>
                  {ACCOLADES.remove}
                  <span className={ui.srOnly}>
                    {' '}
                    {award.prize}, {award.hackathon}
                  </span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className={look.add}>
        <button type="button" className={ui.secondary} onClick={onAdd}>
          {ACCOLADES.add}
        </button>
      </div>
      <Problem>{error}</Problem>
    </div>
  )
}

/** How long to wait for them to stop typing before asking, in ms. */
const SETTLE = 350

/**
 * Where it was won: type, and Devpost's hackathons by that name come up with their icons. One that isn't
 * on Devpost is typed whole. After the WAI-ARIA editable combobox. `id` and the aria props come from its <Field>.
 */
function HackathonField(field: { name: string; id?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) {
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [value, setValue] = useState('')
  const [found, setFound] = useState<DevpostHackathon[]>([])
  const [active, setActive] = useState(-1)
  /** What was picked last, so picking one doesn't look it up again. */
  const picked = useRef('')
  const place = usePlace(input, list, { width: 0, least: 200, most: 300 })
  const open = found.length > 0

  useEffect(() => {
    const name = value.trim()
    if (name.length < 3 || name === picked.current) return
    const stop = new AbortController()
    const wait = setTimeout(() => {
      api<{ hackathons: DevpostHackathon[] }>(`/home/hackathon-search?q=${encodeURIComponent(name)}`, { signal: stop.signal })
        .then(({ hackathons }) => {
          if (stop.signal.aborted) return
          setFound(hackathons)
          setActive(-1)
        })
        // The icon is a nicety: without the list they just type the name.
        .catch(() => {})
    }, SETTLE)
    return () => {
      clearTimeout(wait)
      stop.abort()
    }
  }, [value])

  useLayoutEffect(() => {
    const menu = list.current
    if (!menu || menu.matches(':popover-open') === open) return
    if (open) place()
    menu.togglePopover(open)
  }, [open, place])

  const pick = ({ name }: DevpostHackathon) => {
    picked.current = name
    setValue(name)
    setFound([])
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) return
    const { key } = event
    if (key === 'ArrowDown' || key === 'ArrowUp') setActive((now) => (now + (key === 'ArrowDown' ? 1 : now < 0 ? 0 : -1) + found.length) % found.length)
    else if (key === 'Enter' && active >= 0) pick(found[active])
    else if (key === 'Escape') setFound([])
    else return
    event.preventDefault()
  }

  return (
    <span className={select.root}>
      <input
        {...field}
        ref={input}
        className={styles.box}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        maxLength={100}
        value={value}
        onChange={(event) => {
          setValue(event.target.value)
          if (event.target.value.trim().length < 3) setFound([])
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setFound([])}
      />
      <div ref={list} id={listId} popover="manual" role="listbox" aria-label={ACCOLADES.found} className={`${select.list} ${styles.menu} ${look.found}`} onMouseDown={(event) => event.preventDefault()}>
        {found.map((hackathon, index) => (
          <div key={hackathon.url} id={`${listId}-${index}`} role="option" className={select.option} aria-selected={index === active} data-active={index === active ? '' : undefined} onClick={() => pick(hackathon)}>
            <span>
              {hackathon.icon ? <img src={hackathon.icon} alt="" referrerPolicy="no-referrer" /> : <i />}
              {hackathon.name}
            </span>
          </div>
        ))}
      </div>
    </span>
  )
}

/** A win Devpost didn't bring. Saved by itself, like a project. */
export function AwardDialog({ onClose }: { onClose: () => void }) {
  const { act } = useAct()
  return (
    <Sheet labelledBy="award-title" className={look.dialog} onClose={onClose}>
      <h2 id="award-title" className={ui.name}>
        {ACCOLADES.adding}
      </h2>
      <Form
        className={styles.form}
        submitLabel={ACCOLADES.save}
        pendingLabel={ACCOLADES.saving}
        onSubmit={async ({ hackathon, prize, project }) => {
          await api('/home/awards', { method: 'POST', body: { hackathon, prize, project } })
          await act('load', () => Promise.resolve())
          onClose()
        }}
      >
        <Field label={ACCOLADES.hackathon} wide>
          <HackathonField name="hackathon" />
        </Field>
        <Field label={ACCOLADES.prize} wide>
          <input className={styles.box} name="prize" maxLength={80} />
        </Field>
        <Field label={ACCOLADES.project} wide>
          <input className={styles.box} name="project" maxLength={LIMITS.title} />
        </Field>
      </Form>
    </Sheet>
  )
}
