import { expect, test, type Page } from '@playwright/test'
import { screen } from './screen'

/** An invented weekend at the coast, seen from the Wednesday before. In the demo, Saturday is a free day with things to do. */
const WEDNESDAY = '2027-01-06T10:00:00+01:00'
const closed = (page: Page) => expect(page.getByRole('dialog')).toHaveCount(0)
const goTo = (page: Page, date: RegExp) => page.getByRole('navigation', { name: 'Choose a day' }).getByRole('button', { name: date }).click()
const openWeek = (page: Page) => screen(page, 'Calendar')

async function addRoutine(page: Page, title: string, day: string, more: (page: Page) => Promise<void>) {
  await screen(page, 'Routines')
  await page.getByRole('button', { name: 'Add routine' }).click()
  await page.getByLabel('What', { exact: true }).fill(title)
  await page.getByRole('checkbox', { name: day }).check({ force: true })
  await more(page)
  await page.getByRole('button', { name: 'Save' }).click()
  await closed(page)
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(WEDNESDAY))
  await page.goto('/')
})

test('a day in parts keeps its plans, says what is not confirmed, and suggests nothing until it is', async ({ page }) => {
  await addRoutine(page, 'Test stretch', 'Sun', async () => {
    await page.getByRole('group', { name: 'Usual windows' }).getByRole('button', { name: 'Evening' }).click()
    await page.getByLabel('Minutes it takes').fill('20')
  })
  await screen(page, 'Today')
  await goTo(page, / 10 January/)
  await page.locator('button.mode').click()
  const dialog = page.getByRole('dialog', { name: 'What kind of day is it?' })
  await dialog.getByRole('radio', { name: 'vacation' }).check({ force: true })
  await dialog.getByText('A trip, or a day in parts').click()
  await dialog.getByLabel('Name (optional)').fill('Coast weekend')
  await dialog.getByRole('button', { name: 'Add a part of the day' }).click()
  await dialog.getByRole('group', { name: 'Part 1' }).getByLabel('To', { exact: true }).fill('14:00')
  await dialog.getByRole('button', { name: 'Continue' }).click()
  const confirm = page.getByRole('dialog', { name: 'What changes' }).getByRole('button', { name: 'Confirm' })
  await confirm.or(page.getByText('Journey, until 14:00, not confirmed')).first().waitFor()
  if (await confirm.isVisible()) await confirm.click()
  await closed(page)

  await expect(page.locator('button.mode')).toHaveText('vacation + travel day')
  await expect(page.getByRole('note')).toContainText('Coast weekend')
  await expect(page.getByRole('note')).toContainText('Journey, until 14:00, not confirmed')
  const stretch = page.getByRole('main').getByRole('listitem', { name: 'Test stretch', exact: true })
  await expect(stretch).toContainText('the travel hours of this day are not confirmed')

  await openWeek(page)
  await expect(page.locator('.day-label')).toHaveText('Coast weekend')
  const waiting = page.getByRole('region', { name: 'Without a place' }).getByRole('listitem', { name: 'Test stretch, Sun 10 Jan' })
  await waiting.getByRole('button', { name: 'Choose another time' }).click()
  await expect(page.getByRole('dialog').getByRole('group', { name: 'Free moments' })).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  await closed(page)
  await waiting.getByRole('button', { name: 'Leave it' }).click()
  await expect(waiting).toHaveCount(0)

  await screen(page, 'Today')
  await goTo(page, / 10 January/)
  await page.getByRole('button', { name: 'Confirm times' }).click()
  await dialog.getByLabel('These times are confirmed').check({ force: true })
  await dialog.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('dialog', { name: 'What changes' })).toContainText('goes to 18:00 on Sun 10 Jan')
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click()
  await closed(page)
  await expect(page.getByRole('note')).toContainText('Journey, until 14:00')
  await expect(page.getByRole('note').first()).not.toContainText('not confirmed')
  await expect(stretch).toContainText('Suggested time')
})

test('two parts at the same time are refused', async ({ page }) => {
  await screen(page, 'Today')
  await page.locator('button.mode').click()
  const dialog = page.getByRole('dialog', { name: 'What kind of day is it?' })
  await dialog.getByText('A trip, or a day in parts').click()
  for (const from of ['08:00', '10:00']) {
    await dialog.getByRole('button', { name: 'Add a part of the day' }).click()
    await dialog.getByLabel('From', { exact: true }).last().fill(from)
  }
  await dialog.getByRole('button', { name: 'Continue' }).click()
  await expect(dialog).toContainText('Two parts of the day are at the same time.')
})

test('a plan for the second Friday of the month is only there, and is not measured', async ({ page }) => {
  await addRoutine(page, 'Test board games', 'Fri', async () => {
    await page.getByRole('radio', { name: 'personal', exact: true }).check({ force: true })
    await page.getByLabel('Repeats').selectOption('month-2')
    await page.getByRole('radio', { name: 'Fixed time' }).check({ force: true })
    await page.getByLabel('Starts at').fill('19:30')
    await page.getByLabel('Minutes it takes').fill('150')
    await page.getByText('More about it').click()
    await page.getByLabel('How firm is it').selectOption('confirmed')
  })
  const card = page.locator('.routine', { hasText: 'Test board games' })
  await expect(card).toContainText('Second Fri of the month')
  await expect(card).toContainText('does not count how often you go')
  await openWeek(page)
  const evening = page.getByRole('group', { name: 'Friday', exact: true }).getByRole('button', { name: /^Test board games/ })
  await expect(evening).toHaveCount(1) // 8 January
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByRole('group', { name: 'Friday', exact: true })).toBeVisible()
  await expect(evening).toHaveCount(0)
})

test('the times of a week can become the times of every week', async ({ page }) => {
  await addRoutine(page, 'Test reading', 'Thu', async () => {
    await page.getByRole('group', { name: 'Usual windows' }).getByRole('button', { name: 'Evening' }).click()
    await page.getByLabel('Minutes it takes').fill('30')
  })
  await openWeek(page)
  await page.getByText(/^\d+ suggested times?$/).click()
  await page.getByRole('button', { name: 'Use these times every week' }).click()
  await expect(page.getByRole('button', { name: /^Test reading, \d\d:\d\d, planned$/ })).toHaveCount(1)
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Test reading, \d\d:\d\d, planned$/ })).toHaveCount(1)
})
