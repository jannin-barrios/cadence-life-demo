import { expect, test } from '@playwright/test'
import { screen } from './screen'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('every screen opens, starts at its top and fits the width', async ({ page }) => {
  for (const name of ['Calendar', 'Money', 'Food', 'Routines', 'Goals', 'Data', 'Home', 'Today']) {
    await page.evaluate(() => window.scrollTo(0, 9999))
    await screen(page, name)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await page.evaluate(() => scrollY)).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})

test('today opens from Home, even after looking at another day', async ({ page }) => {
  await screen(page, 'Today')
  await page.getByRole('button', { name: 'Next week' }).click()
  await expect(page.getByRole('heading', { name: 'Today' })).toHaveCount(0)
  await screen(page, 'Today')
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
})

test('a day opened from the calendar goes back to the calendar', async ({ page }) => {
  await screen(page, 'Calendar')
  await page.locator('.day-name-in-week[aria-current]').click()
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  await page.locator('.banner').getByRole('button', { name: 'Calendar' }).click()
  await expect(page.locator('.week-grid')).toBeVisible()
})

test('the last activity can scroll clear of the add button', async ({ page }) => {
  await screen(page, 'Today')
  await expect(page.getByRole('heading', { name: 'Weekly goals' })).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  const last = await page.locator('main').evaluate((main) => main.lastElementChild!.getBoundingClientRect().bottom)
  const button = await page.locator('.quick-add').evaluate((b) => b.getBoundingClientRect().top)
  expect(last).toBeLessThanOrEqual(button)
})
