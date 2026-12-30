import { expect, test, type Page } from '@playwright/test'
import { expand, screen } from './screen'

/* What a visitor of the public demo meets. Every other test begins after the welcome. */
test.use({ storageState: { cookies: [], origins: [] } })

const explore = async (page: Page) => { await page.goto('/'); await page.getByRole('button', { name: 'Explore the demo' }).click() }
const dialog = (page: Page) => page.getByRole('dialog')
const reset = async (page: Page) => { await page.getByRole('button', { name: 'Demo mode' }).click(); await dialog(page).getByRole('button', { name: 'Reset demo' }).click() }
const addBook = async (page: Page, title: string) => {
  await screen(page, 'Reading')
  await page.getByRole('button', { name: 'Add book' }).click()
  await dialog(page).getByLabel('Title').fill(title)
  await dialog(page).getByRole('button', { name: 'Save' }).click()
  await expect(dialog(page)).toHaveCount(0)
}

test('welcomes once, says that the data is fictional, and remembers the visitor', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('img', { name: 'Cadence' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Life in sync' })).toBeVisible()
  await expect(page.getByText('Fictional data')).toBeVisible()
  await page.getByRole('button', { name: 'Explore the demo' }).click()
  await expect(page.getByText('Daily Checklist')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Daily Checklist')).toBeVisible()
})

test('the introduction opens each part of life, and is easy to come back to', async ({ page }) => {
  await page.goto('/')
  const parts = page.getByRole('region', { name: 'What to explore' })
  for (const [part, title] of [['Planning', /^[A-Z]/], ['Goals', 'Goals'], ['Money', 'Money'], ['Food', 'Food'], ['Movement', 'Movement'], ['Reading', 'Reading']] as const) {
    await parts.getByRole('button', { name: part }).click()
    await expect(parts).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
    await page.getByRole('button', { name: 'Demo mode' }).click()
    await dialog(page).getByRole('button', { name: 'Back to the introduction' }).click()
    await expect(parts).toBeVisible()
  }
  await page.reload() // it is where the visitor left it
  await expect(parts).toBeVisible()
  await page.getByRole('button', { name: 'Explore the demo' }).click()
  await screen(page, 'More')
  await expect(page.getByText('Your changes stay in this browser for a week')).toBeVisible()
  await page.getByRole('button', { name: 'Introduction' }).click()
  await expect(parts).toBeVisible()
})

test('the drawing of the introduction moves once, and stands still for who asks for less motion', async ({ page }) => {
  const moves = () => page.locator('.lane b').first().evaluate((e) => getComputedStyle(e).animationName)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  expect(await moves()).toBe('none')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  expect(await moves()).toBe('in-step')
})

test('is signed in the introduction and in More: it opens once, waits for nobody and leads to Nini', async ({ page, context }) => {
  await context.route('https://nini-digital-studio.netlify.app/**', (route) => route.fulfill({ contentType: 'text/html', body: 'Nini' }))
  const credit = page.getByRole('link', { name: 'made by nini' })
  const moves = () => credit.evaluate((e) => e.getAnimations({ subtree: true }).filter((a) => 'animationName' in a).length)
  const leads = async () => {
    await expect(credit).toHaveCount(1)
    await expect(credit).toHaveAttribute('rel', 'noopener noreferrer')
    const [nini] = await Promise.all([context.waitForEvent('page'), credit.click()])
    await expect(nini).toHaveURL('https://nini-digital-studio.netlify.app/')
    await nini.close()
  }
  await page.goto('/')
  expect(await moves()).toBe(0) // Reduce Motion is on
  await leads()

  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.reload()
  expect(await credit.evaluate((e) => Math.max(...e.getAnimations({ subtree: true }).map((a) => Number(a.effect!.getComputedTiming().endTime))))).toBeLessThanOrEqual(2000)
  await page.getByRole('button', { name: 'Explore the demo' }).click({ timeout: 1000 })
  for (const name of ['Home', 'Calendar', 'Goals', 'Money', 'Food', 'Movement', 'Reading', 'Routines', 'Data']) {
    await screen(page, name)
    await expect(credit, name).toHaveCount(0)
  }
  await screen(page, 'More')
  expect(await moves()).toBe(0)
  await leads()
  await page.getByRole('button', { name: 'Introduction' }).click()
  await expect(page.getByRole('button', { name: 'Explore the demo' })).toBeVisible()
  expect(await moves()).toBe(0) // it has already opened
})

test('two visitors never see each other, and a reset brings the first example back', async ({ page, browser, baseURL }) => {
  const other = await (await browser.newContext({ baseURL, viewport: page.viewportSize() })).newPage()
  await Promise.all([explore(page), explore(other)])
  await addBook(page, 'A book of the first visitor')
  await screen(other, 'Reading')
  await expect(other.getByText('Un verano en la pista nueve').first()).toBeVisible()
  await other.reload()
  await screen(other, 'Reading')
  await expect(other.getByText('Un verano en la pista nueve').first()).toBeVisible()
  await expect(other.getByText('A book of the first visitor')).toHaveCount(0)

  await page.reload()
  await screen(page, 'Reading')
  await expect(page.getByText('A book of the first visitor').first()).toBeVisible()
  await reset(page)
  await expect(page.getByText('Daily Checklist')).toBeVisible()
  await screen(page, 'Reading')
  await expect(page.getByText('Un verano en la pista nueve').first()).toBeVisible()
  await expect(page.getByText('A book of the first visitor')).toHaveCount(0)
  await other.context().close()
})

test('food is written down by hand, and nothing offers a microphone that cannot work here', async ({ page }) => {
  await explore(page)
  await screen(page, 'Food')
  await page.getByRole('button', { name: 'Log food' }).click()
  await expect(dialog(page)).toBeVisible()
  await expect(page.getByRole('button', { name: /dictate/i })).toHaveCount(0)
  await dialog(page).getByLabel('What', { exact: true }).fill('Toast with tomato')
  await dialog(page).getByRole('button', { name: 'Save' }).click()
  await expect(dialog(page)).toHaveCount(0)
  await page.reload()
  await screen(page, 'Food')
  await expect(page.getByText('Toast with tomato').first()).toBeVisible()
})

test('starts again by itself after a week, when its days are over', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-05T10:00:00Z'))
  await explore(page)
  await addBook(page, 'An old change')
  await page.clock.setFixedTime(new Date('2027-01-11T10:00:00Z'))
  await page.reload()
  await screen(page, 'Reading')
  await expect(page.getByText('An old change').first()).toBeVisible()
  await page.clock.setFixedTime(new Date('2027-01-13T10:00:00Z'))
  await page.reload()
  await screen(page, 'Reading')
  await expect(page.getByText('Un verano en la pista nueve').first()).toBeVisible()
  await expect(page.getByText('An old change')).toHaveCount(0)
})

test('talks to no other address, whatever is opened and changed', async ({ page, baseURL }) => {
  const [asked, wrong]: [string[], string[]] = [[], []]
  page.on('request', (r) => { if (!/^(data|blob):/.test(r.url())) asked.push(`${r.method()} ${new URL(r.url()).origin}`) })
  page.on('websocket', (s) => asked.push(`socket ${s.url()}`))
  page.on('pageerror', (e) => wrong.push(e.message))
  await explore(page)
  await screen(page, 'Today')
  const row = page.getByRole('listitem', { name: 'Climbing with Sam' })
  await expand(row)
  await row.getByRole('button', { name: 'Done', exact: true }).click()
  for (const name of ['Home', 'Calendar', 'Goals', 'Money', 'Food', 'Movement', 'Reading', 'Routines', 'Data', 'More']) {
    await screen(page, name)
    await expect(page.getByRole('main')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name).toBe(true)
  }
  // Even code that tried would be stopped by the browser itself.
  expect(await page.evaluate(() => fetch('https://example.com').then(() => 'reached', () => 'refused'))).toBe('refused')
  expect([...new Set(asked)]).toEqual([`GET ${baseURL}`])
  expect(wrong).toEqual([])
})
