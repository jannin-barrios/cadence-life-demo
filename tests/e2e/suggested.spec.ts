import { expect, test, type Page } from '@playwright/test'
import { screen } from './screen'

/** A Wednesday. In the demo, Italian practice is flexible on Tuesday and Friday, and Friday is a school day without classes. */
const WEDNESDAY = '2027-01-06T10:00:00+01:00'
const card = (page: Page, title: string) => page.getByRole('main').getByRole('listitem', { name: title, exact: true })
const goTo = (page: Page, date: RegExp) => page.getByRole('navigation', { name: 'Choose a day' }).getByRole('button', { name: date }).click()
const closed = (page: Page) => expect(page.getByRole('dialog')).toHaveCount(0)

/** A routine for every day, so that today has one too. */
async function addFlexible(page: Page, title: string, usual: string, minutes: string) {
  await screen(page, 'Routines')
  await page.getByRole('button', { name: 'Add routine' }).click()
  await page.getByLabel('What', { exact: true }).fill(title)
  await page.getByRole('button', { name: 'Every day', exact: true }).click()
  await page.getByRole('group', { name: 'Usual windows' }).getByRole('button', { name: usual }).click()
  await page.getByLabel('Minutes it takes').fill(minutes)
  await page.getByRole('button', { name: 'Save' }).click()
  await closed(page)
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(WEDNESDAY))
  await page.goto('/')
})

test('a suggested time is not confirmed until you accept it, and then stays in its place', async ({ page }) => {
  await addFlexible(page, 'Test stretch', 'Evening', '20')
  await screen(page, 'Today')
  const stretch = card(page, 'Test stretch')
  await expect(stretch).toContainText('Suggested time')
  await stretch.getByRole('button', { name: /^Accept / }).click()
  await expect(stretch.getByRole('button', { name: /^Accept / })).toHaveCount(0)
  await expect(stretch).not.toContainText('Suggested time')
  await page.reload()
  await screen(page, 'Today')
  await expect(stretch).not.toContainText('Suggested time')
  await expect(page.getByRole('heading', { name: 'Evening' })).toBeVisible()
})

test('change a suggested time for another free one, or dismiss it', async ({ page }) => {
  await addFlexible(page, 'Test stretch', 'All day', '20')
  await screen(page, 'Today')
  const stretch = card(page, 'Test stretch')
  await stretch.getByRole('button', { name: 'Change' }).click()
  const dialog = page.getByRole('dialog', { name: 'Choose a time' })
  await expect(dialog.getByLabel('New date')).toHaveValue('2027-01-06')
  await dialog.getByRole('group', { name: 'Free moments' }).getByRole('radio', { name: /^Today/ }).last().check({ force: true })
  const chosen = await dialog.getByLabel('Start (optional)').inputValue()
  await dialog.getByRole('button', { name: 'Use this time' }).click()
  await closed(page)
  await expect(stretch).toContainText(chosen)
  await expect(stretch).not.toContainText('Suggested time')

  await screen(page, 'Calendar')
  await page.getByText(/^\d+ suggested times?$/).click()
  const thursday = page.getByRole('listitem', { name: 'Test stretch, Thu 7 Jan' })
  await thursday.getByRole('button', { name: 'Dismiss' }).click()
  await expect(thursday).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Dates and reminders' }).getByRole('button', { name: /^Test stretch, Thu 7, no time, planned/ })).toHaveCount(1)
})

test('accept a whole week at once, and nothing overlaps', async ({ page }) => {
  await addFlexible(page, 'Test one', 'Evening', '30')
  await addFlexible(page, 'Test two', 'Evening', '30')
  await screen(page, 'Calendar')
  await page.getByText(/^\d+ suggested times$/).click()
  await page.getByRole('button', { name: /^Accept all/ }).click()
  await expect(page.getByText(/suggested times?$/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Test (one|two), \d\d:\d\d, planned$/ }).first()).toBeVisible()
  const starts = await page.getByRole('group', { name: 'Thursday' }).getByRole('button', { name: /^Test/ }).evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')!.split(', ')[1]))
  expect(new Set(starts).size).toBe(2)
})

test('a school day without classes gets no suggestion, and says why', async ({ page }) => {
  await screen(page, 'Today')
  await goTo(page, / 8 January/)
  await expect(card(page, 'Italian practice')).toContainText('the school hours of this day are unknown')
  await expect(page.getByRole('button', { name: /^Accept / })).toHaveCount(0)
})

test('routines without a duration or a window say what is missing, and nothing is filled in for you', async ({ page }) => {
  await screen(page, 'Routines')
  await page.getByText('1 routine has no time to suggest').click()
  await expect(page.locator('.without-time')).toContainText('Missing: time window')
  await page.getByRole('button', { name: 'Set up Farmers market' }).click()
  await expect(page.getByLabel('Begins between')).toHaveValue('')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(1) // the window is needed
  await page.getByRole('group', { name: 'Usual windows' }).getByRole('button', { name: 'Morning' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await closed(page)
  await expect(page.locator('.without-time')).toHaveCount(0)
  await expect(page.locator('.routine', { hasText: 'Farmers market' })).toContainText('Sat between 07:00 and 11:00')
})

test('a place of yours keeps the way there and back free', async ({ page }) => {
  await screen(page, 'More')
  await page.getByRole('button', { name: /usual week/i }).click()
  await page.getByRole('button', { name: 'Add a place' }).click()
  const place = page.getByRole('group', { name: 'Place 2' })
  await place.getByLabel('Place', { exact: true }).fill('Test hall')
  await place.getByLabel('Minutes, each way').fill('30')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Confirm' }).click()
  await closed(page)
  await screen(page, 'Routines')
  await page.getByRole('button', { name: 'Add routine' }).click()
  await page.getByLabel('What', { exact: true }).fill('Test company')
  await page.getByRole('checkbox', { name: 'Sat' }).check({ force: true })
  await page.getByRole('radio', { name: 'Fixed time' }).check({ force: true })
  await page.getByLabel('Starts at').fill('17:00')
  await page.getByLabel('Minutes it takes').fill('90')
  await page.getByLabel('Where (optional)').selectOption({ label: 'Test hall, 30 min each way' })
  await page.getByRole('button', { name: 'Save' }).click()
  await closed(page)
  await expect(page.locator('.routine', { hasText: 'Test company' })).toContainText('Test hall, 30 min away')
  await screen(page, 'Calendar')
  await expect(page.getByRole('group', { name: 'Saturday' }).locator('.hours-block.travel')).toHaveCount(2)
})
