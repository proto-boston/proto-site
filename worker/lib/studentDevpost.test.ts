// npm test: a student's Devpost, their wins and their links (lib/studentDevpost.ts, lib/linkPage.ts),
// against the real schema. Nothing here asks Devpost: the pages are made up, in its shape.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Award, Project } from '../../shared/home.ts'
import { MAX_PROJECTS } from '../../shared/match.ts'
import { NoSuchPage } from './importers/devpostProject.ts'
import { aboutPage, nameInLink } from './linkPage.ts'
import { addOwnAward, connectDevpost, devpostProfile, disconnectDevpost, feature, type Reader, removeAward, sameHackathon, takeProtoWins } from './studentDevpost.ts'
import { PROFILE_SQL, profileOf, type ProfileRow } from './studentProfile.ts'
import { testDb } from './testDb.ts'

const ICON = 'https://d112y698adiu2z.cloudfront.net/photos/production/challenge_thumbnails/1/datas/medium_square.png'
const COVER = 'https://d112y698adiu2z.cloudfront.net/photos/production/software_photos/1/datas/medium.png'
const ANA = 'https://devpost.com/ana'
const says = (pattern: RegExp) => (error: Error) => pattern.test(error.message)
const at = (slug: string) => `https://devpost.com/software/${slug}`

const profilePage = (...slugs: string[]) => slugs.map((slug) => `<a class="block-wrapper-link" href="${at(slug)}">x</a>`).join('')
const projectPage = (title: string, prizes: string[], team = ANA) => `
  <h1 id="app-title">${title}</h1>
  <div id="gallery"><a data-lightbox href="${COVER}"><img src="${COVER}"></a></div>
  <div id="submissions"><div class="software-list-content"><p><a href="https://onehacks-2025.devpost.com/">OneHacks 2025</a></p>
    <ul>${prizes.map((prize) => `<li><span class="winner label">Winner</span> ${prize}</li>`).join('')}</ul></div></div>
  <section id="app-team"><a class="user-profile-link" href="${team}">Someone</a></section>
  <time class="timeago" datetime="2025-10-05T10:00:00-04:00">x</time>`

/** Devpost, with these pages and one hackathon. A page that's missing isn't there; `shut` turns everyone away. */
function devpost(pages: Record<string, string>, shut = false) {
  const asked = { pages: 0, hackathons: 0 }
  const reader: Reader = {
    pause: 0,
    page: async (url) => {
      asked.pages++
      if (shut) throw new Error('Devpost answered 403.')
      if (!(url in pages)) throw new NoSuchPage('none')
      return pages[url]
    },
    hackathons: async () => {
      asked.hackathons++
      return [
        { name: 'OneHacks 2024', url: 'https://onehacks-2024.devpost.com/', icon: '', day: '2024-10-06' },
        { name: 'OneHacks 2025', url: 'https://onehacks-2025.devpost.com/', icon: ICON, day: '2025-10-05' },
      ]
    },
  }
  return { reader, asked, pages }
}

function students() {
  const db = testDb()
  for (const id of [1, 2]) db.exec(`INSERT INTO students (id, email, google_sub, name) VALUES (${id}, 's${id}@bu.edu', 'g${id}', 's${id}')`)
  const me = async (id = 1) => profileOf((await db.d1.prepare(`SELECT ${PROFILE_SQL} FROM students s WHERE s.id = ?`).bind(id).first<ProfileRow>())!)
  const wins = async () => (await me()).awards.map(({ hackathon, prize, icon }: Award) => [hackathon, prize, icon])
  const titles = async () => (await me()).projects.map(({ title }: Project) => title)
  const protoWin = (team: string) =>
    db.exec(`INSERT INTO wins (id, project, blurb, event, date, placement, team, published, placeholder) VALUES (77, 'Lamp', '', 'OneHacks 2025', '2025-10-05', 'Best Hardware', '${team}', 1, 0)`)
  return { ...db, me, wins, titles, protoWin }
}

test('a Devpost profile is taken however it’s typed, and nothing else is', () => {
  for (const typed of ['https://devpost.com/ana', 'http://www.devpost.com/ana/', 'devpost.com/ana', '@ana', ' ana ']) assert.equal(devpostProfile(typed), ANA)
  for (const typed of ['', 'https://evil.example/ana', 'https://devpost.com/software/lamp', 'devpost.com/settings', 'a b']) assert.equal(devpostProfile(typed), null)
})

test('connecting fills their projects and wins, winners first, each win with its hackathon’s icon', async () => {
  const db = students()
  const { reader, asked } = devpost({ [ANA]: profilePage('one', 'two'), [at('one')]: projectPage('One', []), [at('two')]: projectPage('Two', ['Best Hardware', 'Best Rookie']) })
  assert.equal(await connectDevpost(db.d1, 1, 'devpost.com/ana', reader), true)
  assert.deepEqual(await db.titles(), ['Two', 'One'])
  assert.deepEqual(await db.wins(), [['OneHacks 2025', 'Best Hardware', ICON], ['OneHacks 2025', 'Best Rookie', ICON]])
  const { projects, awards, devpost: link } = await db.me()
  assert.deepEqual([projects[0].picture, projects[0].link, awards[0].link, awards[0].day, link], [COVER, at('two'), at('two'), '2025-10-05', ANA])
  // One hackathon is looked up once, however many prizes were won there.
  assert.equal(asked.hackathons, 1)
})

test('someone else’s project on the page brings no prize', async () => {
  const db = students()
  const { reader } = devpost({ [ANA]: profilePage('one'), [at('one')]: projectPage('One', ['Best Hardware'], 'https://devpost.com/ben') })
  await connectDevpost(db.d1, 1, ANA, reader)
  assert.deepEqual(await db.wins(), [])
})

test('reading it again keeps what they took off, drops what’s gone, and doesn’t refeature', async () => {
  const db = students()
  const site = devpost({ [ANA]: profilePage('one'), [at('one')]: projectPage('One', ['Best Hardware', 'Best Rookie']) })
  await connectDevpost(db.d1, 1, ANA, site.reader)
  await removeAward(db.d1, 1, (await db.me()).awards[0].id)
  db.exec('DELETE FROM student_projects')
  await connectDevpost(db.d1, 1, ANA, site.reader)
  assert.deepEqual((await db.wins()).map(([, prize]) => prize), ['Best Rookie'])
  assert.deepEqual(await db.titles(), [])
  site.pages[at('one')] = projectPage('One', [])
  await connectDevpost(db.d1, 1, ANA, site.reader)
  assert.deepEqual(await db.wins(), [])
})

test('when Devpost turns us away the profile stays, wins on this site still count, and what was read stays', async () => {
  const db = students()
  db.protoWin('[{"name":"Ana","href":"https://www.devpost.com/Ana/","bu":true}]')
  const shut = devpost({}, true)
  assert.equal(await connectDevpost(db.d1, 1, ANA, shut.reader), false)
  assert.equal((await db.me()).devpost, ANA)
  assert.deepEqual(await db.wins(), [['OneHacks 2025', 'Best Hardware', ICON]])
  assert.equal((await db.me()).awards[0].link, '/wins/77')
  // One request that's refused is enough to stop.
  assert.equal(shut.asked.pages, 1)
  const open = devpost({ [ANA]: profilePage('one'), [at('one')]: projectPage('One', ['Best Rookie']) })
  await connectDevpost(db.d1, 1, ANA, open.reader)
  await connectDevpost(db.d1, 1, ANA, shut.reader)
  assert.equal((await db.wins()).length, 2)
})

test('a win the board adds, changes or takes down follows, and one that’s known isn’t looked up again', async () => {
  const db = students()
  const { reader, asked } = devpost({}, true)
  await connectDevpost(db.d1, 1, ANA, reader)
  db.protoWin(`[{"name":"Ana","href":"${ANA}"}]`)
  for (let visit = 0; visit < 3; visit++) await takeProtoWins(db.d1, 1, ANA, reader.hackathons)
  assert.equal(asked.hackathons, 1)
  assert.equal((await db.wins()).length, 1)
  db.exec(`UPDATE wins SET placement = 'Best Lamp'`)
  await takeProtoWins(db.d1, 1, ANA, reader.hackathons)
  assert.deepEqual((await db.wins()).map(([, prize]) => prize), ['Best Lamp'])
  db.exec('UPDATE wins SET published = 0')
  await takeProtoWins(db.d1, 1, ANA, reader.hackathons)
  assert.deepEqual(await db.wins(), [])
  // Someone whose name only starts the same isn't them.
  db.exec(`UPDATE wins SET published = 1, team = '[{"name":"Anabel","href":"${ANA}bel"}]'`)
  await takeProtoWins(db.d1, 1, ANA, reader.hackathons)
  assert.deepEqual(await db.wins(), [])
})

test('one profile, one student; and a profile that isn’t there isn’t kept', async () => {
  const db = students()
  await connectDevpost(db.d1, 1, ANA, devpost({}, true).reader)
  await assert.rejects(connectDevpost(db.d1, 2, 'https://devpost.com/ANA', devpost({}, true).reader), says(/Someone else/))
  await assert.rejects(connectDevpost(db.d1, 2, 'nobody', devpost({}).reader), says(/no profile/))
  assert.equal((await db.me(2)).devpost, '')
  await assert.rejects(connectDevpost(db.d1, 2, 'https://evil.example/x', devpost({}).reader), says(/Not a Devpost/))
})

test('they feature up to five, and disconnecting keeps those and drops the wins it brought', async () => {
  const db = students()
  const slugs = ['a', 'b', 'c', 'd', 'e', 'f']
  const pages = Object.fromEntries(slugs.map((slug) => [at(slug), projectPage(slug.toUpperCase(), slug === 'f' ? ['Best Rookie'] : [])]))
  await connectDevpost(db.d1, 1, ANA, devpost({ [ANA]: profilePage(...slugs), ...pages }).reader)
  assert.equal((await db.titles()).length, MAX_PROJECTS)
  assert.equal((await db.titles())[0], 'F')
  assert.equal(await feature(db.d1, 1, at('e')), false)
  assert.equal(await feature(db.d1, 1, at('a')), true)
  assert.equal((await db.titles()).length, MAX_PROJECTS)
  await addOwnAward(db.d1, 1, { hackathon: 'Tiny Hacks', prize: 'Best Hat', project: '' }, async () => [])
  await disconnectDevpost(db.d1, 1)
  assert.equal((await db.titles()).length, MAX_PROJECTS)
  assert.deepEqual((await db.wins()).map(([, prize]) => prize), ['Best Hat'])
})

test('a win they type gets the hackathon’s own name and icon, once, and only they can take it off', async () => {
  const db = students()
  const { reader } = devpost({})
  await addOwnAward(db.d1, 1, { hackathon: 'onehacks 2025', prize: 'Best Hat', project: '' }, reader.hackathons)
  assert.deepEqual(await db.wins(), [['OneHacks 2025', 'Best Hat', ICON]])
  await assert.rejects(addOwnAward(db.d1, 1, { hackathon: 'OneHacks 2025', prize: 'Best Hat', project: '' }, reader.hackathons), says(/there already/))
  const [{ id }] = (await db.me()).awards
  await assert.rejects(removeAward(db.d1, 2, id), says(/Not found/))
  await removeAward(db.d1, 1, id)
  assert.deepEqual(await db.wins(), [])
  // A name that's used every year is only one of them with a year to go by.
  const choices = await reader.hackathons('')
  assert.equal(sameHackathon(choices, { name: 'OneHacks' }), undefined)
  assert.equal(sameHackathon(choices, { name: 'OneHacks', day: '2025-10-04' })?.icon, ICON)
})

test('a link’s name comes from the address where it’s there, or else from the page', () => {
  assert.equal(nameInLink('https://github.com/ana/bus-map'), 'Bus Map')
  assert.equal(nameInLink('https://devpost.com/software/pixx-ar'), 'Pixx Ar')
  assert.equal(nameInLink('https://devpost.com/software/lamp-a1b2c3'), 'Lamp')
  assert.equal(nameInLink('https://lamp.example/'), '')
  assert.deepEqual(aboutPage('<title>x</title><meta property="og:title" content="Lamp &amp; Co"><meta property="og:image" content="/a.png">', 'https://lamp.example/b/'), { title: 'Lamp & Co', picture: 'https://lamp.example/a.png' })
  assert.deepEqual(aboutPage('<title> Lamp </title>', 'https://lamp.example/'), { title: 'Lamp', picture: '' })
})
