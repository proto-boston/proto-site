import { as, dialog, expect, test } from './people.ts'

// A win from draft to the site, on the portal's own Wins pages: checked, agreed to, approved twice.

test('a win is verified and stays a draft, then goes out once everyone has said yes', async ({ browser }) => {
  const [admin, ana, plain] = [await as(browser, 'admin'), await as(browser, 'ana'), await as(browser, 'plain')]
  await admin.goto('/admin/wins/new')
  await expect(admin.getByRole('switch', { name: /^Published/ })).not.toBeChecked()
  await admin.getByLabel('Project', { exact: true }).fill('Lamp Post')
  await admin.getByLabel('Hackathon or competition').fill('HackMIT')
  await admin.getByLabel('Placement').fill('1st overall')
  await admin.getByRole('button', { name: 'Create win' }).click()
  await expect(admin).toHaveURL(/\/admin\/wins\/\d+/)
  const url = new URL(admin.url()).pathname

  await ana.goto(url)
  const checks = ana.getByRole('region', { name: 'Checks' })
  await checks.getByRole('button', { name: 'Verify' }).click()
  await dialog(ana, 'Verify this win').getByLabel('How do you know?').fill('On the results page')
  await dialog(ana, 'Verify this win').getByRole('button', { name: 'Verify' }).click()
  await expect(checks.getByText('Ana Reyes', { exact: false }).first()).toBeVisible()

  // The small check, for anyone in the portal: by mouse, and by keyboard.
  await plain.goto('/admin/wins')
  const mark = plain.getByRole('row', { name: /Lamp Post/ }).getByRole('img', { name: /Verified by Ana Reyes.*Not published/ })
  await expect(mark).toBeVisible()
  const shown = () => mark.evaluate((element) => getComputedStyle(element, '::after').display)
  expect(await shown()).toBe('none')
  await mark.hover()
  expect(await shown()).toBe('block')
  await plain.mouse.move(0, 0)
  await plain.getByRole('link', { name: 'Lamp Post' }).focus()
  await plain.keyboard.press('Tab')
  await expect(mark).toBeFocused()
  expect(await shown()).toBe('block')

  // Too soon.
  await admin.reload()
  await admin.getByRole('switch', { name: /^Published/ }).check()
  await admin.getByRole('button', { name: 'Save changes' }).click()
  await expect(admin.getByRole('alert').filter({ hasText: 'consent' })).toBeVisible()
  await admin.getByRole('button', { name: 'Discard' }).click()

  await checks.getByRole('button', { name: 'Record' }).click()
  const consent = dialog(ana, 'Record consent')
  await consent.getByLabel('Who?').fill('Sam Ito')
  await consent.getByLabel('How did they say so?').fill('Email on Monday')
  await consent.getByRole('button', { name: 'Save' }).click()
  await expect(checks.getByRole('listitem').filter({ hasText: 'Sam Ito' })).toContainText('Email on Monday')
  await checks.getByRole('button', { name: 'Approve as a scout' }).click()
  await expect(checks.getByText('Approved', { exact: true })).toHaveCount(1)
  await expect(checks.getByRole('button', { name: 'Give final approval' })).toHaveCount(0)

  await admin.reload()
  await admin.getByRole('button', { name: 'Give final approval' }).click()
  await expect(admin.getByText('Everything’s in.', { exact: false })).toBeVisible()
  await admin.getByRole('switch', { name: /^Published/ }).check()
  await admin.getByRole('button', { name: 'Save changes' }).click()
  await expect(admin.getByText('It’s on the site.', { exact: false })).toBeVisible()
  const items = (await (await admin.request.get('/api/content/wins')).json()).items as { project: string }[]
  expect(items.some((win) => win.project === 'Lamp Post')).toBe(true)
})
