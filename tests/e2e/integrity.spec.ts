import { expect, test, type Page } from '@playwright/test'
import { screen, secondTap } from './screen'

/** Each test here first failed on the version before the fix. They protect facts: money, food and sessions that already happened. */
const MONDAY = '2027-01-04T10:00:00+01:00'
const saved = (page: Page) => expect(page.getByRole('dialog')).toHaveCount(0)
const pick = (page: Page, name: string) => page.getByRole('radio', { name, exact: true }).check({ force: true })
const part = (page: Page, name: string) => page.getByRole('group', { name: 'Part of Food' }).getByRole('button', { name, exact: true }).click()
const cents = (text: string) => Number(text.replace(/\D/g, ''))

async function start(page: Page, at = MONDAY) {
  await page.clock.setFixedTime(new Date(at))
  await page.goto('/')
}

test('the split of spending adds up to what was spent, without the meal card', async ({ page }) => {
  await start(page)
  await screen(page, 'Money')
  await page.getByRole('button', { name: 'Add money' }).click()
  await page.getByLabel('Amount').fill('12,00')
  await pick(page, 'groceries')
  await pick(page, 'Meal card')
  await pick(page, 'After')
  await page.getByRole('button', { name: 'Add expense' }).click()
  await saved(page)
  await screen(page, 'Home')
  const tile = page.getByRole('region', { name: 'Money this month' })
  await expect(tile.getByRole('row', { name: /^Groceries/ })).toContainText('€12.00 more with the meal card')
  // Savings are put aside, so they are not in what was spent.
  const parts = await tile.locator('tbody tr').filter({ hasNotText: 'Put aside' }).locator('td:nth-child(3)').allInnerTexts()
  expect(parts.length).toBeGreaterThan(3)
  const spent = tile.locator('dl > div', { hasText: 'Spent' }).locator('dd').or(tile.locator('.figure', { hasText: /spent$/ }))
  expect(parts.map(cents).reduce((a, b) => a + b, 0)).toBe(cents(await spent.first().innerText()))
})

test('an expense that becomes pesos no longer pays a bill in euros', async ({ page }) => {
  await start(page)
  await screen(page, 'Money')
  const bill = page.getByRole('listitem', { name: 'Phone plan' })
  await expect(bill).toContainText('Due today')
  await bill.getByRole('button', { name: 'Mark as paid' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Mark as paid' }).click()
  await saved(page)
  await expect(bill).not.toContainText('Due today')
  await page.getByRole('button', { name: /Phone plan.*scheduled/ }).click()
  await page.getByLabel('Currency').selectOption('COP')
  await page.getByLabel('Amount').fill('55000')
  await page.getByRole('button', { name: 'Save' }).click()
  await saved(page)
  await expect(bill).toContainText('Due today')
})

test('editing a recipe does not change what a meal already used', async ({ page }) => {
  await start(page)
  await screen(page, 'Food')
  await page.clock.setFixedTime(new Date('2027-01-04T13:00:00+01:00')) // eaten after the shopping
  await page.getByRole('button', { name: /^Ate Chickpea/ }).click()
  await part(page, 'Shop')
  const atHome = page.getByRole('region', { name: 'At home' })
  const feta = atHome.getByRole('listitem').filter({ hasText: 'Feta' })
  await atHome.getByText('In the cupboard and the freezer').click()
  const before = await feta.innerText()
  await part(page, 'Recipes')
  await page.getByRole('button', { name: /^Chickpea/ }).first().click()
  await page.getByRole('button', { name: 'Edit' }).click()
  const ingredients = page.getByLabel(/^Ingredients for all/)
  await ingredients.fill((await ingredients.inputValue()).replace(/^\d+ g feta/im, '390 g feta'))
  await expect(ingredients).toHaveValue(/390 g feta/i)
  await page.getByRole('button', { name: 'Save' }).click()
  await saved(page)
  await part(page, 'Shop')
  await atHome.getByText('In the cupboard and the freezer').click()
  expect(await feta.innerText()).toBe(before)
})

for (const how of ['unlinked', 'deleted'] as const) test(`a goal keeps the sessions of a routine that is ${how}`, async ({ page }) => {
  await start(page)
  await screen(page, 'Routines')
  const goal = page.locator('.goal-board').getByRole('listitem', { name: 'Swim 60 times' })
  const swim = page.locator('.routine', { hasText: 'Morning swim' })
  await swim.getByRole('button', { name: 'Done' }).first().click()
  const progress = async () => { await screen(page, 'Goals'); return goal.getByText(/\d+ of \d+/).first().innerText() }
  await expect(swim.getByRole('button', { name: 'Took 40 min' })).toBeVisible()
  const before = await progress()
  await screen(page, 'Routines')
  await swim.getByRole('button', { name: 'Edit Morning swim' }).click()
  if (how === 'unlinked') {
    await page.getByRole('group', { name: 'Helps with' }).getByRole('checkbox', { name: 'Swim 60 times' }).uncheck({ force: true })
    await page.getByRole('button', { name: 'Save' }).click()
  } else {
    await page.getByRole('button', { name: 'Archive', exact: true }).click()
    await page.getByRole('button', { name: 'Archive from today?' }).click()
    await saved(page)
    await page.getByText('Archived routines (1)').click()
    const old = page.locator('.stopped').getByRole('listitem', { name: 'Morning swim' })
    await old.getByRole('button', { name: 'Delete' }).click()
    await old.getByRole('button', { name: /^Delete\?/ }).click()
    await expect(old).toHaveCount(0)
  }
  await saved(page)
  expect(await progress()).toBe(before)
  await goal.getByRole('button').click()
  await expect(page.locator('.goal-panel')).toContainText('No routine is linked')
})

test('shopping that cannot be saved whole is not saved at all, and a second try saves it once', async ({ page }) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if ((window as unknown as { breaks?: boolean }).breaks && key.includes(':transactions:')) throw new Error('The storage is full.')
      write.call(this, key, value)
    }
  })
  await start(page)
  await screen(page, 'Food')
  await part(page, 'Shop')
  await page.getByLabel('Something else to buy').fill('Test soap')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await secondTap(page)
  await page.getByRole('button', { name: 'Take Test soap' }).click()
  const basket = page.getByRole('region', { name: 'Basket' })
  await basket.getByRole('button', { name: 'Finish shopping' }).click()
  await page.getByLabel('Shop (optional)').fill('Test shop')
  await page.getByLabel('Amount').fill('5')
  await pick(page, 'After')
  await page.evaluate(() => { (window as unknown as { breaks: boolean }).breaks = true })
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('alert').first()).toBeVisible()
  const stored = (name: string) => page.evaluate((list) => Object.entries(localStorage).find(([key]) => key.includes(`:${list}:`))![1], name)
  expect(await stored('shoppingTrips')).not.toContain('Test shop')
  await page.evaluate(() => { (window as unknown as { breaks: boolean }).breaks = false })
  await page.getByRole('button', { name: 'Save' }).click()
  await saved(page)
  expect((await stored('shoppingTrips')).split('Test shop')).toHaveLength(2)
  expect((await stored('transactions')).split('Test shop')).toHaveLength(2)
})

test('two open windows: the older one does not overwrite the newer record, and catches up', async ({ page, context }) => {
  await start(page)
  await screen(page, 'Money')
  const other = await context.newPage()
  await start(other)
  await screen(other, 'Money')

  // Both open the same expense. The other window saves first.
  const entry = (p: Page) => p.getByRole('button', { name: /Pottery clay/ })
  await entry(page).click()
  await entry(other).click()
  await other.getByLabel('Amount').fill('17')
  await other.getByRole('button', { name: 'Save' }).click()
  await saved(other)
  await page.getByLabel('What (optional)').fill('Pottery clay and glaze')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('changed somewhere else')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(entry(page)).toContainText('€17.00')
  await expect(entry(page)).not.toContainText('glaze')

  // Coming back to a window shows what changed meanwhile, without touching anything.
  await entry(page).click()
  await page.getByLabel('Amount').fill('18')
  await page.getByRole('button', { name: 'Save' }).click()
  await saved(page)
  await expect(entry(other)).toContainText('€17.00')
  await other.clock.setFixedTime(new Date('2027-01-04T10:05:00+01:00'))
  await other.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(entry(other)).toContainText('€18.00')
})
