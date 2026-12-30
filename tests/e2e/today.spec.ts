import { expect, test, type Page } from '@playwright/test'
import { expand, screen } from './screen'

const card = (page: Page, title: string) => page.getByRole('listitem', { name: title })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await screen(page, 'Today')
})

test('plan, complete, log the real duration, and find it after a reload', async ({ page }) => {
  await page.getByRole('button', { name: 'Add activity' }).click()
  await page.getByLabel('What').fill('Test sketching')
  await page.getByText('learning', { exact: true }).last().click()
  await page.getByLabel('Start (optional)').fill('21:00')
  await page.getByLabel('Planned minutes').fill('30')
  await page.getByRole('button', { name: 'Save' }).click()

  await card(page, 'Test sketching').getByRole('button', { name: 'Done', exact: true }).click()
  await card(page, 'Test sketching').getByRole('button', { name: 'Other time' }).click()
  await page.getByLabel('Minutes it took').fill('50')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(card(page, 'Test sketching')).toContainText('took 50 min')

  await page.reload()
  await screen(page, 'Today')
  await expect(card(page, 'Test sketching')).toContainText('planned 30 min')
  await expect(card(page, 'Test sketching')).toContainText('took 50 min')
})

test('move to tomorrow keeps a trace today', async ({ page }) => {
  await expand(card(page, 'Climbing with Sam'))
  await card(page, 'Climbing with Sam').getByRole('button', { name: 'Reschedule' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Reschedule' }).click()
  await expect(card(page, 'Climbing with Sam')).toContainText('Rescheduled to')
})

test('skip, undo, and delete with confirmation', async ({ page }) => {
  const budget = card(page, 'Check the picnic budget')
  await expand(budget)
  await budget.getByRole('button', { name: 'Skip' }).click()
  await expect(budget).toContainText('Skipped')
  await expand(budget)
  await budget.getByRole('button', { name: 'Undo' }).click()
  await expect(budget.getByRole('button', { name: 'Done', exact: true })).toBeVisible()

  await expand(budget)
  await budget.getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Delete for good?' }).click()
  await expect(budget).toHaveCount(0)
})

test('log something unplanned', async ({ page }) => {
  await page.getByRole('button', { name: 'Add activity' }).click()
  await page.getByText('It happened').click()
  await page.getByLabel('What').fill('Test long phone call')
  await page.getByLabel('Minutes it took').fill('20')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(card(page, 'Test long phone call')).toContainText('unplanned')
  await expect(card(page, 'Test long phone call')).toContainText('took 20 min')
})

test('nothing is wider than the screen, and the page contacts no other server', async ({ page, baseURL }) => {
  const outside: string[] = []
  page.on('request', (r) => { if (!r.url().startsWith(baseURL!) && !r.url().startsWith('data:')) outside.push(r.url()) })
  await page.reload()
  await screen(page, 'Today')
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(outside).toEqual([])
})

test('an iPhone does not zoom in on the fields', async ({ page }) => {
  // Safari zooms in, and stays zoomed, when a field's text is smaller than 16px.
  await page.getByRole('button', { name: 'Add activity' }).click()
  const sizes = await page
    .locator('dialog :is(input:not([type=radio]), select, textarea)')
    .evaluateAll((fields) => fields.map((field) => parseFloat(getComputedStyle(field).fontSize)))
  expect(sizes.length).toBeGreaterThan(4)
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16)
})
