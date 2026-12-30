import { expect, test, type Page } from '@playwright/test'
import { screen } from './screen'

const show = (page: Page, view: string) => page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name: view }).click()
const event = (page: Page, name: RegExp) => page.locator('.week-grid').getByRole('button', { name })
const fitsTheScreen = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await screen(page, 'Calendar')
})

test('what you complete in the week is done in the month and in the day', async ({ page }) => {
  await event(page, /^Climbing with Sam, 18:45, planned/).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toContainText('Goal: two easy routes')
  await sheet.getByRole('button', { name: 'Done', exact: true }).click()
  await sheet.getByRole('button', { name: 'Took 45 min' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(event(page, /^Climbing with Sam, 18:45, completed/)).toBeVisible()

  await show(page, 'Month')
  const day = page.getByRole('region', { name: 'Chosen day' })
  await expect(day.getByRole('button', { name: /Climbing with Sam/ })).toContainText('Completed')
  await show(page, 'Day')
  await expect(page.getByRole('listitem', { name: 'Climbing with Sam' })).toContainText('took 45 min')
  await show(page, 'Week')
  await expect(event(page, /^Climbing with Sam, 18:45, completed/)).toBeVisible()
})

test('edit and reschedule from the week', async ({ page }) => {
  await event(page, /^Climbing with Sam/).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByLabel('Start (optional)').fill('20:00')
  await page.getByRole('button', { name: 'Save' }).click()
  await event(page, /^Climbing with Sam, 20:00/).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Reschedule' }).click()
  const date = page.getByLabel('New date')
  const next = await date.evaluate((field: HTMLInputElement) => {
    const day = new Date(`${field.value}T12:00:00Z`)
    day.setUTCDate(day.getUTCDate() + 6) // a week after today
    return day.toISOString().slice(0, 10)
  })
  await date.fill(next)
  await page.getByRole('dialog').getByRole('button', { name: 'Reschedule' }).click()
  await expect(event(page, /^Climbing with Sam/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(event(page, /^Climbing with Sam, 20:00, planned/)).toHaveCount(1)
  await page.getByRole('button', { name: 'This week' }).click()
  await expect(event(page, /^Climbing with Sam/)).toHaveCount(0)
})

test('the month tells planned, done and skipped apart', async ({ page }) => {
  await event(page, /^Climbing with Sam/).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Skip' }).click()
  await expect(event(page, /^Climbing with Sam, 18:45, skipped/)).toBeVisible()
  await show(page, 'Month')
  const day = page.getByRole('region', { name: 'Chosen day' })
  for (const [title, state] of [['Climbing with Sam', 'Skipped'], ['Breakfast and pack lunch', 'Completed'], ['Check the picnic budget', 'Planned']] as const) {
    await expect(day.getByRole('button', { name: new RegExp(title) })).toContainText(state)
  }
  expect(await fitsTheScreen(page)).toBe(true)
})

test('the week keeps its days and hours in sight and fits the screen', async ({ page }) => {
  await expect(page.locator('.week-grid')).toBeVisible()
  expect(await fitsTheScreen(page)).toBe(true)
  // Some days have more to say above it, so it starts below the screen.
  await page.locator('.week-grid').evaluate((grid) => { grid.scrollIntoView(); grid.scrollTo(9999, 9999) })
  await expect(page.locator('.day-name-in-week').last()).toBeInViewport()
  await expect(page.locator('.corner')).toBeInViewport()
})
