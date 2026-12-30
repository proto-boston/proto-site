import { as, day, dialog, expect, made, test } from './people.ts'

// Scouting in a real browser on a real local D1: check-in, content, the team view and campus.
// Who may do what is covered case by case in worker/routes/scouting/*.test.ts; here it's that the
// screens work and agree. Each test starts from a fresh database and makes what it needs.

test('check-in: a form’s answers import, and a walk-in gets matched', async ({ browser }) => {
  const page = await as(browser, 'community')
  await page.goto('/admin/scouting/directory')
  await page.getByLabel('Event', { exact: true }).selectOption({ label: await page.getByRole('option', { name: /Spring Build Night 2/ }).innerText() })
  await page.getByRole('button', { name: 'Event check-in' }).click()
  const sheet = dialog(page, 'Spring Build Night 2')
  await sheet.getByRole('button', { name: 'Open check-in' }).click()
  await sheet.getByRole('button', { name: 'Form and helpers' }).click()
  await dialog(page, 'Form and helpers').getByLabel('Google Form link').fill('https://forms.gle/example')
  await dialog(page, 'Form and helpers').getByRole('button', { name: 'Save' }).click()
  await expect(sheet.getByRole('img', { name: /QR code/ })).toBeVisible()

  const [year, month, date] = day(-1).split('-').map(Number)
  await sheet.getByRole('button', { name: 'Import' }).click()
  const load = dialog(page, 'Import')
  await load.getByLabel('The CSV file').setInputFiles({ name: 'answers.csv', mimeType: 'text/csv', buffer: Buffer.from(`Timestamp,Full name,Email address\n${month}/${date}/${year} 18:04:12,Sam Ito,sam@example.com\n`) })
  await load.getByRole('button', { name: 'Preview' }).click()
  await expect(load.getByText('What this would do')).toBeVisible()
  await load.getByRole('button', { name: 'Import' }).click()
  await expect(load.getByText('Imported')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sheet.getByText('Not matched to a person').first()).toBeVisible()
  await sheet.getByRole('button', { name: 'Add to People' }).click()
  await expect(sheet.getByRole('button', { name: 'Match' })).toHaveCount(0)
})

test('content is reviewed by someone else and published by a publisher', async ({ browser }) => {
  const [ana, reviewer, publisher] = [await as(browser, 'ana'), await as(browser, 'reviewer'), await as(browser, 'publisher')]
  await ana.goto('/admin/scouting/content')
  await ana.getByRole('button', { name: 'Link Trov artifact' }).click()
  const form = dialog(ana, 'Link Trov artifact')
  await form.getByLabel('Title').fill('Build Night recap')
  await form.getByLabel('Trov ticket or artifact').fill('58')
  await form.getByRole('button', { name: 'Submit for review' }).click()
  await expect(dialog(ana, 'Build Night recap').getByRole('link', { name: 'Trov #58' })).toHaveAttribute('href', /trov\.dev/)
  await expect(dialog(ana, 'Build Night recap').getByRole('button', { name: 'Approve' })).toHaveCount(0)

  await reviewer.goto('/admin/scouting/content')
  await reviewer.getByRole('button', { name: 'Build Night recap' }).click()
  await dialog(reviewer, 'Build Night recap').getByRole('button', { name: 'Approve' }).click()
  await dialog(reviewer, 'Approve this version').getByRole('button', { name: 'Approve' }).click()
  await expect(dialog(reviewer, 'Build Night recap').getByRole('button', { name: 'Mark published' })).toHaveCount(0)

  await publisher.goto('/admin/scouting/content')
  await publisher.getByRole('button', { name: 'Build Night recap' }).click()
  await dialog(publisher, 'Build Night recap').getByRole('button', { name: 'Mark published' }).click()
  await dialog(publisher, 'Mark as published').getByRole('button', { name: 'Mark published' }).click()
  await expect(dialog(publisher, 'Build Night recap').getByText('Published', { exact: true }).first()).toBeVisible()
})

test('the Head runs the team view: targets, announcements, settings and a report', async ({ browser }) => {
  const page = await as(browser, 'head')
  await made(await as(browser, 'ana'), 'POST', '/people', { name: 'Leo Martins', tracks: ['prospect'] })
  await page.goto('/admin/scouting?view=team')
  await page.getByRole('button', { name: 'Edit targets' }).click()
  await dialog(page, /^Targets for/).getByLabel('Builders discovered').fill('30')
  await dialog(page, /^Targets for/).getByRole('button', { name: 'Save targets' }).click()
  await expect(page.getByText(/\/ 30/)).toBeVisible()
  await page.getByRole('button', { name: 'Post announcement' }).click()
  await dialog(page, 'Post announcement').getByLabel('Title').fill('Spring scouting priorities')
  await dialog(page, 'Post announcement').getByLabel('Message').fill('Meaningful conversations first.')
  await dialog(page, 'Post announcement').getByRole('button', { name: 'Post' }).click()
  await expect(page.getByRole('heading', { name: 'Spring scouting priorities' })).toBeVisible()
  await page.getByRole('button', { name: 'Reports', exact: true }).click()
  await page.getByRole('button', { name: 'Delivery settings' }).first().click()
  const schedule = dialog(page, 'Weekly digest')
  await schedule.getByLabel('Add someone by portal email').fill('board@example.com')
  await schedule.getByLabel('Add someone by portal email').press('Enter')
  await schedule.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText(/Mondays.*2 on the list/)).toBeVisible()
  await page.getByRole('button', { name: 'Preview' }).first().click()
  const report = dialog(page, /^Scouting digest/)
  await report.getByRole('button', { name: 'Board’s edition' }).click()
  await expect(report).not.toContainText('Leo Martins')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(dialog(page, 'Scouting settings').getByText('A president or admin changes these.')).toBeVisible()
})

test('campus: an organization and a collaboration', async ({ browser }) => {
  const page = await as(browser, 'ana')
  await page.goto('/admin/scouting')
  await page.getByRole('button', { name: 'Add record' }).click()
  const add = dialog(page, 'Add record')
  await add.getByRole('button', { name: 'Campus organization' }).click()
  await add.getByLabel('Organization', { exact: true }).selectOption({ label: 'Student Robotics Society' })
  await add.getByRole('button', { name: 'Add', exact: true }).click()
  const record = dialog(page, 'Student Robotics Society')
  await record.getByRole('button', { name: 'Add person' }).click()
  const person = dialog(page, 'Add a person')
  await person.getByRole('combobox').fill('Maya')
  await person.getByRole('option', { name: /Maya Brooks/ }).click()
  await person.getByLabel('Their part').fill('President')
  await person.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(record.getByText('President')).toBeVisible()
})

test('turning a phone can’t leave the page wider than its screen', async ({ browser }) => {
  const page = await as(browser, 'head', { viewport: { width: 375, height: 740 } })
  await page.goto('/admin/scouting/directory?list=engagement')
  await expect(page.getByRole('button', { name: 'Engagement & opportunities' })).toBeVisible()
  // The highlight behind the picked tab, still where a wide screen had it.
  const over = await page.getByRole('group', { name: 'Directory' }).evaluate((group) => {
    const highlight = [...group.children].find((child) => child.tagName === 'SPAN') as HTMLElement
    highlight.style.transform = 'translate(600px, 0)'
    return document.documentElement.scrollWidth - innerWidth
  })
  expect(over).toBe(0)
})

test('the dashboard’s Closed bar opens the archive, where closed records are', async ({ browser }) => {
  const page = await as(browser, 'head')
  const { item } = await made(page, 'POST', '/people', { name: 'Priya Raman', tracks: ['builder'] })
  await made(page, 'PATCH', `/tracks/${item.builder!.id}`, { version: 1, state: 'closed', closeReason: 'completed' })
  await page.goto('/admin/scouting?view=team')
  await page.getByRole('region', { name: 'Builder outreach' }).getByRole('link', { name: 'Closed' }).click()
  await expect(page.getByRole('row', { name: /Priya Raman/ })).toContainText('Closed')
})

// A phone, a tablet, the narrowest the sidebar allows, a small laptop and a big one.
const WIDTHS = [375, 834, 900, 1024, 1440]
for (const [part, paths] of [
  ['the dashboard, content and scouts', ['', '?view=team', '/content?scope=team', '/scouts', '/scouts?scout=ana@example.com']],
  ['the directory and a record', ['/directory', '/directory?list=prospects', '/directory?list=campus', '/directory?list=engagement', '/directory?list=opportunities', '/directory?archived=1', '/directory?person=']],
] as const) {
  test(`${part} fit every screen, with nothing cut off`, async ({ browser }) => {
    const page = await as(browser, 'head')
    // Long enough to find a column that only just fits.
    const { item } = await made(page, 'POST', '/people', { name: 'Alexandria Montgomery-Whitfield', tracks: ['builder', 'prospect'], headline: 'Open-source networking project for campus labs', project: 'x', nextStep: 'Review the founder referral with everyone', nextDue: day(4) })
    await made(page, 'PATCH', `/tracks/${item.prospect!.id}`, { version: 1, stage: 'opportunity_identified' })
    await made(page, 'POST', '/opportunities', { trackId: item.prospect!.id, type: 'technical_collaborator', title: 'Technical collaborator introduction' })
    await made(page, 'POST', '/campus', { kind: 'collaboration', title: 'Accessibility and hardware', project: 'Explore a hardware collaboration' })
    await made(page, 'POST', '/requests', { type: 'review', title: 'Review the founder opportunity', to: 'ana@example.com', dueOn: day(3), record: { kind: 'track', id: item.builder!.id } })
    const { items } = (await (await page.request.get('/api/admin/scouting/events')).json()) as { items: { id: number; title: string }[] }
    await made(page, 'POST', '/engagement', { eventId: items.find((event) => event.title.endsWith('2'))!.id, contactId: item.id, status: 'attended', evidence: 'At the door' })
    for (const path of paths) {
      await page.goto(`/admin/scouting${path}${path.endsWith('person=') ? item.id : ''}`)
      await page.waitForLoadState('networkidle')
      await expect(page.getByText('Loading…')).toHaveCount(0)
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 })
        const over = await page.evaluate(() => {
          const wide = (element: Element) => element.scrollWidth - element.clientWidth
          // The page itself, and everything that would scroll sideways inside it.
          return [document.documentElement, ...document.querySelectorAll('main *, dialog[open], dialog[open] *')].filter((element) => wide(element) > 1 && element.clientWidth > 0 && /auto|scroll/.test(getComputedStyle(element).overflowX) && !element.matches('input, textarea, select')).map((element) => `${element.tagName} ${element.textContent?.slice(0, 40)} by ${wide(element)}`)
            .concat(document.documentElement.scrollWidth > innerWidth ? ['the page'] : [])
        })
        expect(over, `${path || '/'} at ${width}`).toEqual([])
      }
    }
  })
}
