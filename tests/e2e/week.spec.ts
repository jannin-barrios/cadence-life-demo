import { expect, test, type Page } from '@playwright/test'
import { screen } from './screen'

const card = (page: Page, title: string) => page.getByRole('listitem', { name: title, exact: true })
/** The same routine also has a line in the week and a card in the day, so its own card is found by its class. */
const routine = (page: Page, title: string) => page.locator('.routine', { hasText: title })

/** Adds a routine for every day of the week, so the test works whatever today is. */
async function addDailyRoutine(page: Page, title: string) {
  await screen(page, 'Routines')
  await page.getByRole('button', { name: 'Add routine' }).click()
  await page.getByLabel('What', { exact: true }).fill(title)
  for (const day of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) await page.getByRole('checkbox', { name: day }).check({ force: true })
  await page.getByRole('radio', { name: 'Any time' }).check({ force: true })
  await page.getByLabel('Minutes it takes').fill('20')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(routine(page, title)).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('a routine appears on its days, and completing one day leaves the others open', async ({ page }) => {
  await addDailyRoutine(page, 'Test stretching')
  await screen(page, 'Today')
  await card(page, 'Test stretching').getByRole('button', { name: 'Done', exact: true }).click()
  await expect(card(page, 'Test stretching')).toContainText('Completed')
  await page.reload()
  await screen(page, 'Today')
  await expect(card(page, 'Test stretching')).toHaveCount(1)
  await expect(card(page, 'Test stretching')).toContainText('Completed')

  await page.getByRole('button', { name: 'Next week' }).click()
  await expect(card(page, 'Test stretching').getByRole('button', { name: 'Done', exact: true })).toBeVisible()
})

test('changing a routine keeps what was recorded, and ending it stops future days', async ({ page }) => {
  await addDailyRoutine(page, 'Test stretching')
  await screen(page, 'Today')
  await card(page, 'Test stretching').getByRole('button', { name: 'Done', exact: true }).click()
  await expect(card(page, 'Test stretching')).toContainText('Completed')

  await screen(page, 'Routines')
  await page.getByRole('button', { name: 'Edit Test stretching' }).click()
  await page.getByLabel('What', { exact: true }).fill('Test yoga')
  await page.getByRole('button', { name: 'Save' }).click()
  await screen(page, 'Today')
  await expect(card(page, 'Test stretching')).toContainText('Completed')
  await expect(card(page, 'Test yoga')).toHaveCount(0)
  await page.getByRole('button', { name: 'Next week' }).click()
  await expect(card(page, 'Test yoga')).toHaveCount(1)

  await screen(page, 'Routines')
  await page.getByRole('button', { name: 'Edit Test yoga' }).click()
  await page.getByRole('button', { name: 'Archive', exact: true }).click()
  await page.getByRole('button', { name: 'Archive from today?' }).click()
  await expect(routine(page, 'Test yoga')).toHaveCount(0)
  await screen(page, 'Today')
  await expect(page.getByRole('navigation', { name: 'Choose a day' })).toBeVisible()
  await expect(card(page, 'Test yoga')).toHaveCount(0)
})

test('vacation hides routines that do not belong to it', async ({ page }) => {
  await addDailyRoutine(page, 'Test commute')
  await page.getByRole('button', { name: 'Edit Test commute' }).click()
  await page.getByText('More about it').click()
  await page.getByRole('checkbox', { name: 'vacation' }).uncheck({ force: true })
  await page.getByRole('button', { name: 'Save' }).click()
  await screen(page, 'Today')
  await expect(card(page, 'Test commute')).toHaveCount(1)
  await page.getByRole('button', { name: 'work day' }).click()
  await page.getByRole('radio', { name: 'vacation' }).check({ force: true })
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('dialog', { name: 'What changes' }).getByRole('listitem', { name: 'Test commute' })).toBeVisible() // it says so before anything is saved
  await page.getByRole('button', { name: 'Confirm' }).click()
  await expect(page.getByRole('button', { name: 'vacation day' })).toBeVisible()
  await expect(card(page, 'Test commute')).toHaveCount(0)
})

test('the month shows a day, opens it and fits the screen', async ({ page }) => {
  await screen(page, 'Calendar')
  await page.getByRole('button', { name: 'Month', exact: true }).click()
  await expect(page.locator('.month[aria-busy=false]')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.locator('.cell:not(.outside)').first().click()
  await page.getByRole('button', { name: 'Open day' }).click()
  await expect(page.getByText(/^1 \w+ \d{4}/)).toBeVisible()
})

test('an exported file brings everything back after a reset', async ({ page }) => {
  await addDailyRoutine(page, 'Test stretching')
  await screen(page, 'Data')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export everything' }).click()
  const path = await (await download).path()

  await screen(page, 'More')
  await page.getByRole('button', { name: 'Reset demo' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Reset demo' }).click()
  await screen(page, 'Routines')
  await expect(routine(page, 'Pottery class')).toBeVisible()
  await expect(routine(page, 'Test stretching')).toHaveCount(0)
  await screen(page, 'Data')
  await page.getByLabel('Backup file').setInputFiles(path)
  await page.getByRole('button', { name: 'Restore' }).click()
  await expect(page.getByRole('status')).toContainText('Restored')
  await screen(page, 'Routines')
  await expect(routine(page, 'Test stretching')).toHaveCount(1)
})
