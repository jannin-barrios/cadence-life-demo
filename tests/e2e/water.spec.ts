import { expect, test, type Page } from '@playwright/test'
import { screen } from './screen'

const DAY = '2027-01-13' // a Wednesday
const card = (page: Page) => page.getByRole('region', { name: "Today's Water" })
const list = (page: Page) => page.getByRole('region', { name: 'Daily Checklist' })
const row = (page: Page) => list(page).locator('.check-groups').getByRole('listitem', { name: 'Water', exact: true })
const add = (page: Page, ml: number) => card(page).getByRole('button', { name: `Add ${ml} ml of water` }).click()
const read = (page: Page, name: string) => page.evaluate((k) => localStorage.getItem(`life-os-demo:${k}:v1`), name)

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${DAY}T10:00:00+01:00`))
  await page.goto('/')
  await expect(row(page)).toContainText('0.75 L of 2 L')
})

test('one tap adds a glass, the target completes the checklist, and the calendar does not change', async ({ page }) => {
  const parts = ['activities', 'routines', 'goals', 'annualGoals']
  const before = await Promise.all(parts.map((name) => read(page, name)))
  await expect(card(page)).toHaveCount(1)
  const box = (await card(page).boundingBox())!
  expect(box.y).toBeLessThan((await list(page).boundingBox())!.y) // just above the list
  for (const button of await card(page).getByRole('button').all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await add(page, 500)
  await add(page, 250)
  await expect(card(page)).toContainText('1.5 L')
  await expect(card(page).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1500')
  await add(page, 500)
  await expect(card(page)).toContainText('Target reached')
  await expect(row(page)).toHaveCount(0)
  await page.reload() // it stays in this browser
  await expect(card(page)).toContainText('2 L')
  await expect(row(page)).toHaveCount(0)
  expect(await Promise.all(parts.map((name) => read(page, name)))).toEqual(before)
  await screen(page, 'Calendar')
  await expect(page.getByRole('main')).not.toContainText(/of 2 L|Today’s Water|Refill/)
})

test('a slip is undone, and the amount and the target are corrected in one place', async ({ page }) => {
  await add(page, 500)
  await page.locator('.time-note').getByRole('button', { name: 'Undo' }).click()
  await expect(card(page)).toContainText('0.75 L')
  await row(page).getByRole('button', { name: 'Log: Water' }).click() // the line opens the same form
  await page.getByLabel('Amount, ml').fill('1000')
  await page.getByLabel('Daily target, ml').fill('1000')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(card(page)).toContainText('Target reached')
  await card(page).getByRole('button', { name: /^Correct/ }).click()
  await page.getByLabel('Daily target, ml').fill('2500')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(row(page)).toContainText('1 L of 2.5 L') // open again
})
