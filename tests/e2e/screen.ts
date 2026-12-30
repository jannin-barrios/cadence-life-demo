import type { Locator, Page } from '@playwright/test'

/** Opens a screen the way a person would: from the bar, or through More when it is not there. */
export async function screen(page: Page, name: string) {
  if (name === 'Today') { // the day's own screen: from Home on a computer, from the calendar on a phone
    await screen(page, 'Home')
    const fromHome = page.getByRole('button', { name: 'See all of today' })
    await page.getByRole('button', { name: /( day|Set mode)$/ }).waitFor()
    if (await fromHome.isVisible()) return fromHome.click()
    await screen(page, 'Calendar')
    await page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name: 'Day' }).click()
    const back = page.getByRole('button', { name: 'Back to today' })
    if (await back.isVisible()) await back.click()
    return
  }
  const bar = page.getByRole('navigation', { name: 'Screens' })
  const tab = bar.getByRole('button', { name, exact: true })
  if (await tab.isVisible()) return tab.click()
  await bar.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('main').getByRole('button', { name }).click()
}

/** Opens a row of the day, which shows the actions besides Done. What comes next already shows them. */
export async function expand(row: Locator) {
  await row.waitFor()
  const closed = row.locator('button.title[aria-expanded=false]')
  if (await closed.count()) await closed.click()
}

/** A tap in the same place right after another one is taken as the same gesture, so a test waits as long as a person needs to tap again. */
export const secondTap = (page: Page) => page.waitForTimeout(400)

/** The demo as on a first visit, on the day of the page's clock. The visitor stays past the welcome. */
export async function startAgain(page: Page) {
  await page.evaluate(() => { for (const key of Object.keys(localStorage)) if (key.startsWith('life-os-demo')) localStorage.removeItem(key) })
  await page.reload()
}
