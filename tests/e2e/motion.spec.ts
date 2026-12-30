import { expect, test } from '@playwright/test'
import { screen } from './screen'

test('with Reduce Motion, nothing moves', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Quick Add' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})

test.describe('with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })

  test('a closed sheet slides away and returns the focus', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Quick Add' }).click()
    await page.keyboard.press('Escape')
    await expect(page.locator('dialog')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Quick Add' })).toBeFocused()
  })

  test('checking in keeps your place on the page and saves every tap', async ({ page }) => {
    const problems: string[] = []
    page.on('pageerror', (error) => problems.push(error.message))
    await page.goto('/')
    await screen(page, 'Today')
    const done = page.getByRole('button', { name: 'Done', exact: true })
    const completed = page.locator('.card.completed')
    await expect(completed.first()).toBeVisible()
    const [open, before] = [await done.count(), await completed.count()]
    // Straight to the buttons, faster than the animation takes.
    await done.first().evaluate((button: HTMLElement) => button.click())
    await expect(completed).toHaveCount(before + 1)
    await done.first().evaluate((button: HTMLElement) => button.click())
    await expect(done).toHaveCount(open - 2)
    await expect(completed).toHaveCount(before + 2)
    expect(await page.evaluate(() => scrollY)).toBe(0)
    expect(problems).toEqual([])
  })
})
