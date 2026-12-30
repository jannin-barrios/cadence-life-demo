import { expect, test, type Page } from '@playwright/test'
import { screen } from './screen'

/** Kinds of day depend on the weekday, so these tests choose it: Wednesday, a day of work with a paid class in the evening. */
const WEDNESDAY = '2027-01-06T10:00:00+01:00'

const card = (page: Page, title: string) => page.getByRole('main').getByRole('listitem', { name: title, exact: true })
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name })
const pick = (page: Page, name: string | RegExp) => page.getByRole('dialog').getByRole('radio', { name }).check({ force: true })
const press = (page: Page, name: string) => page.getByRole('dialog').getByRole('button', { name, exact: true }).click()
const closed = (page: Page) => expect(page.getByRole('dialog')).toHaveCount(0)
const goTo = (page: Page, date: RegExp) => page.getByRole('navigation', { name: 'Choose a day' }).getByRole('button', { name: date }).click()

async function openMode(page: Page) {
  await page.locator('button.mode').click()
  await expect(dialog(page, 'What kind of day is it?')).toBeVisible()
}
async function add(page: Page, button: string, title: string, start: string, minutes: string, firm?: string) {
  await page.getByRole('button', { name: button }).click()
  await page.getByLabel('What', { exact: true }).fill(title)
  await page.getByLabel(/^Start/).fill(start)
  await page.getByLabel(/^(Planned minutes|Minutes it lasts)$/).fill(minutes)
  if (firm) await page.getByLabel('How firm is it').selectOption(firm)
  await press(page, 'Save')
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(WEDNESDAY))
  await page.goto('/')
  await screen(page, 'Today')
})

test('vacation asks about a paid class before it leaves the day, and keeps it when you say so', async ({ page }) => {
  await openMode(page)
  await pick(page, 'vacation')
  await press(page, 'Continue')
  const pottery = dialog(page, 'What changes').getByRole('listitem', { name: 'Pottery class' })
  await expect(pottery).toContainText('Paid')
  await expect(pottery.getByRole('radio', { name: 'Keep it' })).toBeChecked()
  await press(page, 'Back') // nothing is saved yet
  await expect(dialog(page, 'What kind of day is it?').getByRole('radio', { name: 'vacation' })).toBeChecked()
  await press(page, 'Continue')
  await press(page, 'Confirm')
  await closed(page)
  await expect(page.locator('button.mode')).toHaveText('vacation day')
  await expect(card(page, 'Pottery class')).toHaveCount(1)
  await page.reload()
  await screen(page, 'Today')
  await expect(card(page, 'Pottery class')).toHaveCount(1)
})

test('a sick day sets exercise aside and says so, and goes back to usual when you are well', async ({ page }) => {
  const swim = 'Beginner salsa' // on Friday
  await goTo(page, / 8 January/)
  await expect(card(page, swim)).toHaveCount(1)
  await openMode(page)
  await pick(page, 'sick')
  await press(page, 'Continue')
  const salsa = dialog(page, 'What changes').getByRole('listitem', { name: swim })
  await expect(salsa).toContainText('Exercise can wait while you are sick')
  await expect(salsa.getByRole('radio', { name: 'Skip this one' })).toBeChecked()
  await press(page, 'Confirm')
  await closed(page)
  await expect(page.locator('button.mode')).toHaveText('sick day')
  await expect(page.getByRole('note')).toContainText('A day to rest')
  await expect(card(page, swim)).toContainText('Excused')
  await page.getByRole('note').getByRole('button', { name: 'Change' }).click()
  await pick(page, /As usual/)
  await press(page, 'Continue')
  if (await page.getByRole('dialog', { name: 'What changes' }).isVisible()) await press(page, 'Confirm')
  await closed(page)
  await expect(page.locator('button.mode')).toHaveText('school day')
})

test('a class can move to a free moment, or be skipped, from the same question', async ({ page }) => {
  await openMode(page)
  await pick(page, 'vacation')
  await press(page, 'Continue')
  const pottery = dialog(page, 'What changes').getByRole('listitem', { name: 'Pottery class' })
  await pottery.getByRole('radio', { name: 'Reschedule it' }).check({ force: true })
  await expect(pottery.getByText('Free moments')).toBeVisible()
  await pottery.getByRole('radio', { name: 'Skip this one' }).check({ force: true })
  await press(page, 'Confirm')
  await closed(page)
  await expect(card(page, 'Pottery class')).toContainText('Excused')
})

test('school takes its hours from the classes, and is unknown without them', async ({ page }) => {
  await goTo(page, / 8 January/) // Friday, a usual school day
  await expect(page.locator('button.mode')).toHaveText('school day')
  await expect(page.getByRole('note')).toContainText('School hours unknown')
  await add(page, 'Add class', 'Design', '09:00', '90')
  await closed(page)
  await add(page, 'Add class', 'History', '14:00', '60')
  await closed(page)
  // 30 minutes to get there and 15 around each class, from the demo settings. The meal is from 12:30.
  await expect(page.getByRole('note')).toContainText('07:00 to 08:30')
  await expect(page.getByRole('note')).toContainText('10:45 to 12:30')
  await expect(page.getByRole('note')).toContainText('15:30')
  // Any moment from 19:00 is fine for this routine, so it goes after the salsa class.
  await expect(card(page, 'Italian practice')).toContainText('20:15')
})

test('a class with new hours shows what it runs into, and moves nothing by itself', async ({ page }) => {
  await goTo(page, / 8 January/)
  await add(page, 'Add class', 'Design', '09:00', '60')
  await closed(page)
  await add(page, 'Add activity', 'Dentist', '11:00', '30', 'confirmed')
  await closed(page)
  await card(page, 'Design').getByRole('button', { name: 'Design' }).first().click()
  await card(page, 'Design').getByRole('button', { name: 'Edit' }).click()
  await page.getByLabel('Starts at').fill('10:45')
  await press(page, 'Save')
  const dentist = dialog(page, 'What changes').getByRole('listitem', { name: 'Dentist' })
  await expect(dentist).toContainText('At the same time as Design, 10:45 to 11:45')
  await expect(dentist.getByRole('radio', { name: 'Keep it' })).toBeChecked()
  await press(page, 'Confirm')
  await closed(page)
  await expect(card(page, 'Dentist')).toContainText('11:00')
  await expect(card(page, 'Dentist')).toContainText('At the same time as Design')
})

test('the week shows the kind of each day and the hours it takes', async ({ page }) => {
  await screen(page, 'Calendar')
  await expect(page.getByRole('button', { name: 'Open Friday 8 January, school day, hours unknown' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Open Thursday 7 January, school day', exact: true })).toBeVisible() // it has classes
  await expect(page.locator('.hours-block.work')).toHaveCount(1) // the usual week starts today
})

test('the usual week changes days to come, and shows what changes first', async ({ page }) => {
  await openMode(page)
  await press(page, 'Your usual week and hours')
  await page.getByRole('dialog').getByLabel('Saturday').selectOption('vacation')
  await page.getByLabel('Work ends').fill('15:00')
  await press(page, 'Continue')
  await expect(dialog(page, 'What changes')).toContainText('Farmers market')
  await press(page, 'Confirm')
  await closed(page)
  await goTo(page, / 9 January/)
  await expect(page.locator('button.mode')).toHaveText('vacation day')
  await expect(card(page, 'Farmers market')).toContainText('optional')
})

test('changing a day that is over keeps its numbers until you ask', async ({ page }) => {
  await goTo(page, / 4 January/) // Monday, with a swim
  await openMode(page)
  await pick(page, 'vacation')
  await press(page, 'Continue')
  await expect(dialog(page, 'What changes')).toContainText('What you recorded never changes')
  await press(page, 'Confirm')
  await closed(page)
  await expect(page.locator('button.mode')).toHaveText('vacation day')
  await expect(card(page, 'Morning swim')).toHaveCount(1)
})

test('a routine has a shorter version on vacation, and the forms fit the screen', async ({ page }) => {
  await page.getByRole('button', { name: 'Next week' }).click()
  await goTo(page, / 14 January/)
  await expect(card(page, 'Morning swim')).toContainText('40 min')
  await openMode(page)
  await pick(page, 'vacation')
  await press(page, 'Continue')
  await expect(dialog(page, 'What changes')).toContainText('goes to 09:30 and lasts 20 min')
  expect(await page.evaluate(() => { const box = document.querySelector('dialog .sheet-fields')!; return box.scrollWidth <= box.clientWidth && document.documentElement.scrollWidth <= innerWidth })).toBe(true)
  await press(page, 'Confirm')
  await closed(page)
  await expect(card(page, 'Morning swim')).toContainText('20 min')
})
