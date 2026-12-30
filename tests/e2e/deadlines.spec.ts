import { expect, test, type Page } from '@playwright/test'
import { screen } from './screen'

const item = (page: Page, title: string) => page.getByRole('listitem', { name: title, exact: true })
const dialog = (page: Page) => page.locator('dialog[open]').last()
const shift = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
const today = (page: Page) => page.evaluate(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date()))

async function openTrip(page: Page) {
  await screen(page, 'Goals')
  await page.getByRole('button', { name: /A trip to Lisbon/ }).first().click()
}
/** The target of the milestone as it is stored, and how many activities there are. */
const stored = (page: Page) => page.evaluate(() => {
  const goals = JSON.parse(localStorage.getItem('life-os-demo:annualGoals:v1')!) as { title: string; milestones: { title: string; targetOn: string; doneOn: string | null; isOfficial: boolean }[] }[]
  return { ...goals.find((g) => g.title === 'A trip to Lisbon')!.milestones.find((m) => m.title === 'Book it')!, activities: JSON.parse(localStorage.getItem('life-os-demo:activities:v1')!).length as number }
})

test('the day of a milestone is one flag in the calendar, and a change on either side shows on the other', async ({ page }) => {
  await page.goto('/')
  const now = await today(page)
  await openTrip(page)
  await page.locator('.goal-panel').getByRole('listitem', { name: 'Book it' }).getByRole('button').click()
  await dialog(page).getByLabel('Target date').fill(now)
  await dialog(page).getByRole('button', { name: 'Save the date' }).click()
  await expect(dialog(page)).toContainText('the calendar shows it on that day')
  for (const left of [1, 0]) { await page.keyboard.press('Escape'); await expect(page.locator('dialog[open]')).toHaveCount(left) }
  const before = await stored(page)
  expect(before).toMatchObject({ targetOn: now, doneOn: null, isOfficial: false })

  await screen(page, 'Calendar')
  const flag = page.locator('.week-top').getByRole('button', { name: /^Milestone: Book it, A trip to Lisbon, your own target/ })
  await expect(flag).toHaveCount(1)
  await flag.click()
  await expect(dialog(page)).toContainText('Milestone of A trip to Lisbon')
  await dialog(page).getByRole('radio', { name: 'Another day' }).check({ force: true })
  await dialog(page).getByRole('button', { name: 'One week later' }).click()
  await dialog(page).getByLabel(/official date/).check()
  await dialog(page).getByRole('button', { name: 'Save the date' }).click()
  await expect(flag).toHaveCount(0)
  expect(await stored(page)).toEqual({ ...before, targetOn: shift(now, 7), isOfficial: true })
  await page.getByRole('button', { name: 'Next', exact: false }).first().click()
  await expect(page.locator('.week-top').getByRole('button', { name: /^Milestone: Book it, A trip to Lisbon, official deadline/ })).toHaveCount(1)

  await page.reload()
  await openTrip(page)
  await expect(page.locator('.goal-panel').getByRole('listitem', { name: 'Book it' })).toContainText('Official deadline:')
})

test('a day that passed stays open and moves easily, and reaching it keeps the planned day', async ({ page }) => {
  await page.goto('/')
  const now = await today(page)
  await page.evaluate((day) => {
    const key = 'life-os-demo:annualGoals:v1'
    const goals = JSON.parse(localStorage.getItem(key)!) as { milestones: { title: string; targetOn: string }[] }[]
    for (const g of goals) for (const m of g.milestones) if (m.title === 'Book it') m.targetOn = day
    localStorage.setItem(key, JSON.stringify(goals))
  }, shift(now, -3))
  await page.reload()
  await screen(page, 'Today')
  await expect(item(page, 'Book it')).toContainText('still open since')
  await item(page, 'Book it').getByRole('button').first().click()
  await expect(dialog(page)).toContainText('has passed, and it is still open')
  await dialog(page).getByRole('radio', { name: 'Another day' }).check({ force: true })
  await dialog(page).getByRole('button', { name: 'One week later' }).click()
  await expect(dialog(page).getByLabel('Target date')).toHaveValue(shift(now, 7))
  await dialog(page).getByLabel('Target date').fill(now)
  await dialog(page).getByRole('button', { name: 'Save the date' }).click()
  await expect(item(page, 'Book it')).toContainText('Your own target')
  await item(page, 'Book it').getByRole('button').first().click()
  await dialog(page).getByRole('radio', { name: 'Done', exact: true }).check({ force: true })
  await dialog(page).getByRole('button', { name: 'Mark as done' }).click()
  await expect(item(page, 'Book it')).toContainText('Reached on')
  expect(await stored(page)).toMatchObject({ targetOn: now, doneOn: now })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await item(page, 'Book it').getByRole('button').first().click()
  await dialog(page).getByRole('button', { name: 'Open the goal' }).click()
  await expect(page.locator('.goal-panel')).toContainText('1 of 3 milestones')
})

test('the form of a milestone offers parts of a budget, months and reading, and keeps them', async ({ page }) => {
  await page.goto('/')
  await openTrip(page)
  const add = async (title: string, kind: string, fill: () => Promise<unknown>) => {
    await page.locator('.goal-panel').getByRole('button', { name: 'Add milestone' }).click()
    await dialog(page).getByLabel('What', { exact: true }).fill(title)
    await dialog(page).getByLabel('How it is checked').selectOption({ label: kind })
    await fill()
    await dialog(page).getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.locator('dialog[open]')).toHaveCount(1)
  }
  await add('A quarter of it', 'Money put aside', async () => { await dialog(page).getByLabel('Pocket').selectOption({ label: 'Lisbon' }); await dialog(page).getByLabel('How much').selectOption('25') })
  await add('Read often', 'Reading sessions', () => dialog(page).getByLabel(/^Reading sessions in/).fill('500'))
  await add('Swim each month', 'A steady rhythm, by month', async () => { await dialog(page).getByLabel('Sessions a month').fill('40'); await dialog(page).getByLabel('In how many months').fill('2'); await dialog(page).getByRole('checkbox', { name: 'Swimming' }).check({ force: true }) })
  const panel = page.locator('.goal-panel')
  await expect(panel.getByRole('listitem', { name: 'A quarter of it' })).toContainText('from your records') // it already has more than that
  await expect(panel.getByRole('listitem', { name: 'Read often' })).toContainText('of 500 reading sessions')
  await expect(panel.getByRole('listitem', { name: 'Swim each month' })).toContainText('0 of 2 months with 40 or more')
  await panel.getByRole('listitem', { name: 'Swim each month' }).getByRole('button').click()
  await expect(dialog(page)).toContainText('2 months with 40 or more completed sessions of swimming')
})

test('work logged for a weekly goal can say what you finished', async ({ page }) => {
  await page.goto('/')
  await screen(page, 'Today')
  await page.locator('.goal', { hasText: 'Bakery website' }).getByRole('button', { name: 'Log time' }).click()
  await page.getByLabel('Minutes it took').fill('50')
  await page.getByRole('button', { name: 'Save' }).click()
  const card = page.locator('.card.completed', { hasText: 'Bakery website' })
  await card.getByRole('button', { name: 'Add project' }).click()
  await dialog(page).getByLabel('What you finished').fill('The opening hours page')
  await dialog(page).getByRole('button', { name: 'Save' }).click()
  await expect(card).toContainText('The opening hours page')
})

test('a milestone that was not done stays open in its goal, stops asking, and keeps the day you had planned', async ({ page }) => {
  await page.goto('/')
  const day = shift(await today(page), -2)
  await page.evaluate((day) => {
    const key = 'life-os-demo:annualGoals:v1'
    const goals = JSON.parse(localStorage.getItem(key)!) as { milestones: { title: string; targetOn: string }[] }[]
    for (const g of goals) for (const m of g.milestones) if (m.title === 'Book it') m.targetOn = day
    localStorage.setItem(key, JSON.stringify(goals))
  }, day)
  await page.reload()
  await screen(page, 'Today')
  await item(page, 'Book it').getByRole('button').first().click()
  await dialog(page).getByRole('radio', { name: 'Not done' }).check({ force: true })
  await dialog(page).getByRole('button', { name: 'Leave it open' }).click()
  await expect(item(page, 'Book it')).toHaveCount(0)
  expect(await stored(page)).toMatchObject({ targetOn: day, doneOn: null, history: [{ what: 'notDone', on: day }] })
  await openTrip(page)
  await expect(page.locator('.goal-panel').getByRole('listitem', { name: 'Book it' })).toContainText('Choose another day when you want')
})
