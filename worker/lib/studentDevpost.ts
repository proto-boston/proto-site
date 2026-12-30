// A student's Devpost: the profile they connect, the projects it offers for their card, and the prizes
// they won. Devpost's one open API lists hackathons, so that's where every badge's icon and date come
// from. It has none for people, so a profile's pages are read (lib/importers/devpostProject.ts): once as
// it's connected, and again only when they ask. Nothing here runs on a schedule. Devpost can turn a reader
// away; then the profile stays connected, they add projects and wins themselves, and wins already on
// this site still count, since those are ours.

import type { AwardInput, DevpostHackathon } from '../../shared/home.ts'
import { MAX_AWARDS, MAX_PROJECTS } from '../../shared/match.ts'
import { allowedPicture } from '../../shared/pictures.ts'
import { ApiError } from './http.ts'
import { politeFetch, sleep } from './importers/common.ts'
import { normalize } from './importers/devpost.ts'
import { devpostTarget, fetchDevpostPage, NoSuchPage, parseProfilePage, parseProjectPage, profileKey } from './importers/devpostProject.ts'

const NOW = `datetime('now')`
/** The newest this many of a profile's projects are read, one request each. */
const MOST = 20
const PAUSE_MS = 300

const picture = (src: string | null | undefined) => (src && allowedPicture(src) ? src : '')

/** The profile's address, however it was typed: a link, a name, or an @name. Null when it isn't one. */
export function devpostProfile(typed: string): string | null {
  const text = typed.trim().replace(/^@/, '')
  const target = devpostTarget(/^https?:\/\//i.test(text) ? text.replace(/^http:/i, 'https:') : /^(www\.)?devpost\.com\//i.test(text) ? `https://${text}` : `https://devpost.com/${text}`)
  return target?.kind === 'profile' ? target.url : null
}

/** Hackathons on Devpost by name, best match first, with the icon each has there. Its listing is open to anyone. */
export async function findHackathons(name: string): Promise<DevpostHackathon[]> {
  const response = await politeFetch(`https://devpost.com/api/hackathons?search=${encodeURIComponent(name)}`, 'application/json')
  if (!response.ok) throw new Error(`Devpost answered ${response.status}.`)
  const { hackathons } = (await response.json()) as { hackathons?: unknown }
  if (!Array.isArray(hackathons)) return []
  return hackathons
    .map((entry) => normalize(entry))
    .filter((event) => event !== null)
    // Many go by one name every year, so the year goes with it.
    .map(({ name, url, image, ends }) => ({ name: /20\d\d/.test(name) ? name : `${name} ${ends.slice(0, 4)}`, url, icon: picture(image), day: ends }))
}

const site = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return ''
  }
}
const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '')

/** The one of these that is this hackathon: by its site on Devpost, or by name, with the year of `day` if the name hasn't one. */
export const sameHackathon = (choices: readonly DevpostHackathon[], { name, url = '', day = '' }: { name: string; url?: string; day?: string }) =>
  choices.find((choice) => url && site(choice.url) === site(url)) ?? choices.find((choice) => [plain(name), plain(name + day.slice(0, 4))].includes(plain(choice.name)))

interface Found {
  projects: { url: string; title: string; cover: string }[]
  awards: { hackathon: string; prize: string; icon: string; project: string; link: string; day: string }[]
}

/** How Devpost is asked. Tests bring their own. */
export interface Reader {
  page: (url: string) => Promise<string>
  hackathons: (name: string) => Promise<DevpostHackathon[]>
  pause: number
}
const live: Reader = { page: fetchDevpostPage, hackathons: findHackathons, pause: PAUSE_MS }

/** A profile's projects and every prize on them. Throws when Devpost won't answer, so half of it is never taken for all. */
async function readProfile(profile: string, { page, hackathons, pause }: Reader): Promise<Found> {
  const { projects: urls } = parseProfilePage(await page(profile))
  const found: Found = { projects: [], awards: [] }
  const icons = new Map<string, string>()
  for (const url of urls.slice(0, MOST)) {
    await sleep(pause)
    let project
    try {
      project = parseProjectPage(await page(url), url)
    } catch (error) {
      if (error instanceof NoSuchPage) continue
      throw error
    }
    if (!project.title) continue
    found.projects.push({ url, title: project.title, cover: picture(project.thumbnail) || picture(project.images[0]) })
    // Their prizes only if they're on its team, whatever else the profile's page links to.
    if (!project.team.some(({ href }) => profileKey(href) === profileKey(profile))) continue
    for (const { hackathon, url: at, prizes } of project.submissions) {
      if (prizes.length === 0) continue
      if (!icons.has(hackathon)) {
        // An icon is only for looks: without one the badge has a trophy.
        const choices = await hackathons(hackathon).catch(() => [])
        icons.set(hackathon, sameHackathon(choices, { name: hackathon, url: at })?.icon ?? '')
      }
      for (const prize of prizes) found.awards.push({ hackathon, prize, icon: icons.get(hackathon) ?? '', project: project.title, link: url, day: project.submitted })
    }
  }
  return found
}

/** One prize, or what's changed about it. A row that's already right isn't written. */
const addAward = (db: D1Database, studentId: number, source: 'devpost' | 'proto', { hackathon, prize, icon, project, link, day }: Found['awards'][number]) =>
  db
    .prepare(
      `INSERT INTO student_awards (student_id, source, hackathon, prize, icon, project, link, day) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (student_id, source, link, hackathon, prize) DO UPDATE SET icon = CASE WHEN excluded.icon <> '' THEN excluded.icon ELSE icon END, project = excluded.project, day = excluded.day
       WHERE project <> excluded.project OR day <> excluded.day OR excluded.icon NOT IN ('', icon)`,
    )
    .bind(studentId, source, hackathon, prize, icon, project, link, day)

/** Drop the ones of a source that aren't among these any more. */
const dropOthers = (db: D1Database, studentId: number, source: 'devpost' | 'proto', kept: Pick<Found['awards'][number], 'link' | 'hackathon' | 'prize'>[]) =>
  db
    .prepare(`DELETE FROM student_awards WHERE student_id = ? AND source = ? AND link || char(10) || hackathon || char(10) || prize NOT IN (SELECT value FROM json_each(?))`)
    .bind(studentId, source, JSON.stringify(kept.map(({ link, hackathon, prize }) => [link, hackathon, prize].join('\n'))))

/**
 * Wins on this site whose team links this profile. The board checked these, so they count even while
 * Devpost is shut. Only a win that's new here asks for its icon, so this is cheap enough for every visit.
 */
export async function takeProtoWins(db: D1Database, studentId: number, profile: string, hackathons: Reader['hackathons'] = findHackathons): Promise<void> {
  const [wins, had] = await Promise.all([
    db
      .prepare(`SELECT id, project, event, date, placement, team FROM wins WHERE published = 1 AND placeholder = 0 AND json_valid(team) AND instr(lower(team), ?) > 0`)
      .bind(profile.replace('https://', '').toLowerCase())
      .all<{ id: number; project: string; event: string; date: string | null; placement: string; team: string }>(),
    db.prepare(`SELECT link, hackathon, prize FROM student_awards WHERE student_id = ? AND source = 'proto'`).bind(studentId).all<{ link: string; hackathon: string; prize: string }>(),
  ])
  const awards: Found['awards'] = []
  for (const win of wins.results) {
    if (!(JSON.parse(win.team) as { href?: string | null }[]).some((person) => person?.href && profileKey(person.href) === profileKey(profile))) continue
    const link = `/wins/${win.id}`
    const known = had.results.some((award) => award.link === link && award.hackathon === win.event && award.prize === win.placement)
    const icon = known ? '' : (sameHackathon(await hackathons(win.event).catch(() => []), { name: win.event, day: win.date ?? '' })?.icon ?? '')
    awards.push({ hackathon: win.event, prize: win.placement, icon, project: win.project, link, day: win.date ?? '' })
  }
  if (awards.length || had.results.length) await db.batch([...awards.map((award) => addAward(db, studentId, 'proto', award)), dropOthers(db, studentId, 'proto', awards)])
}

/** Whether Devpost could be read. When it couldn't, what was read last time stays. */
export async function readDevpost(db: D1Database, studentId: number, profile: string, reader: Reader = live): Promise<boolean> {
  await takeProtoWins(db, studentId, profile, reader.hackathons)
  let found: Found
  try {
    found = await readProfile(profile, reader)
  } catch (error) {
    if (error instanceof NoSuchPage) throw error
    console.warn('devpost: could not read a profile:', error instanceof Error ? error.message : error)
    return false
  }
  const first = await db.prepare('SELECT devpost_read_at IS NULL AS first FROM students WHERE id = ?').bind(studentId).first<{ first: number }>()
  await db.batch([
    db.prepare('DELETE FROM student_devpost_projects WHERE student_id = ?').bind(studentId),
    ...found.projects.map(({ url, title, cover }, position) =>
      db.prepare('INSERT INTO student_devpost_projects (student_id, url, title, cover, position) VALUES (?, ?, ?, ?, ?)').bind(studentId, url, title, cover, position),
    ),
    ...found.projects.map(({ url, cover }) => db.prepare('UPDATE student_projects SET cover = ? WHERE student_id = ? AND link = ?').bind(cover, studentId, url)),
    ...found.awards.map((award) => addAward(db, studentId, 'devpost', award)),
    // One Devpost no longer shows goes.
    dropOthers(db, studentId, 'devpost', found.awards),
    db.prepare(`UPDATE students SET devpost_read_at = ${NOW} WHERE id = ?`).bind(studentId),
  ])
  // The first time, their card fills itself: the ones that won, then the newest, into whatever places are free.
  if (first?.first) {
    const won = new Set(found.awards.map(({ link }) => link))
    for (const { url } of found.projects.toSorted((a, b) => Number(won.has(b.url)) - Number(won.has(a.url)))) {
      if (!(await feature(db, studentId, url))) break
    }
  }
  return true
}

/** Put one of their Devpost projects on their card. False when there's no place left. */
export async function feature(db: D1Database, studentId: number, url: string): Promise<boolean> {
  const { meta } = await db
    .prepare(
      `INSERT INTO student_projects (student_id, title, link, cover)
       SELECT d.student_id, d.title, d.url, d.cover FROM student_devpost_projects d WHERE d.student_id = ?1 AND d.url = ?2
         AND NOT EXISTS (SELECT 1 FROM student_projects p WHERE p.student_id = ?1 AND p.link = ?2)
         AND (SELECT COUNT(*) FROM student_projects p WHERE p.student_id = ?1) < ${MAX_PROJECTS}`,
    )
    .bind(studentId, url)
    .run()
  if (meta.changes) return true
  // Already there is as good as put there.
  return (await db.prepare('SELECT 1 FROM student_projects WHERE student_id = ? AND link = ?').bind(studentId, url).first()) !== null
}

/** Take their Devpost off: its projects to pick from and its wins go. What they've featured is theirs to keep. */
export async function disconnectDevpost(db: D1Database, studentId: number): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM student_devpost_projects WHERE student_id = ?').bind(studentId),
    db.prepare(`DELETE FROM student_awards WHERE student_id = ? AND source <> 'self'`).bind(studentId),
    db.prepare(`UPDATE students SET devpost = '', devpost_read_at = NULL WHERE id = ?`).bind(studentId),
  ])
}

/** Connect a profile, or read the one they have again. */
export async function connectDevpost(db: D1Database, studentId: number, typed: string, reader?: Reader): Promise<boolean> {
  const profile = devpostProfile(typed)
  if (!profile) throw new ApiError(400, 'Not a Devpost profile. It looks like devpost.com/yourname.', { devpost: 'It looks like devpost.com/yourname' })
  const now = await db.prepare('SELECT devpost FROM students WHERE id = ?').bind(studentId).first<{ devpost: string }>()
  const taken = await db.prepare('SELECT 1 FROM students WHERE lower(devpost) = lower(?) AND id <> ?').bind(profile, studentId).first()
  if (taken) throw new ApiError(409, 'Someone else has connected that Devpost. If it’s yours, write to hello@proto.boston.', { devpost: 'Someone else has connected this one' })
  if (now && now.devpost !== profile) {
    if (now.devpost) await disconnectDevpost(db, studentId)
    await db.prepare('UPDATE students SET devpost = ? WHERE id = ?').bind(profile, studentId).run()
  }
  try {
    return await readDevpost(db, studentId, profile, reader)
  } catch (error) {
    if (!(error instanceof NoSuchPage)) throw error
    await disconnectDevpost(db, studentId)
    throw new ApiError(400, 'Devpost has no profile at that address.', { devpost: 'Devpost has no profile here' })
  }
}

/** A win they typed. Its icon and day come from Devpost's own listing, never from the page. */
export async function addOwnAward(db: D1Database, studentId: number, { hackathon, prize, project }: AwardInput, hackathons: Reader['hackathons'] = findHackathons): Promise<void> {
  const known = sameHackathon(await hackathons(hackathon).catch(() => []), { name: hackathon })
  const { meta } = await db
    .prepare(
      `INSERT INTO student_awards (student_id, source, hackathon, prize, project, icon, day)
       SELECT ?1, 'self', ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM student_awards WHERE student_id = ?1 AND source = 'self') < ${MAX_AWARDS}
       ON CONFLICT DO NOTHING`,
    )
    .bind(studentId, known?.name ?? hackathon, prize, project, known?.icon ?? '', known?.day ?? '')
    .run()
  if (!meta.changes) throw new ApiError(409, `That one’s there already, or you’ve added ${MAX_AWARDS}, which is the most.`)
}

/** Take a win off their card: one they typed goes, and one that was read is only put away. */
export async function removeAward(db: D1Database, studentId: number, id: number): Promise<void> {
  const gone = await db.prepare(`DELETE FROM student_awards WHERE id = ? AND student_id = ? AND source = 'self'`).bind(id, studentId).run()
  if (gone.meta.changes) return
  const away = await db.prepare('UPDATE student_awards SET removed = 1 WHERE id = ? AND student_id = ?').bind(id, studentId).run()
  if (!away.meta.changes) throw new ApiError(404, 'Not found.')
}
