import { expect, test, type Page } from '@playwright/test'
import { screen } from './screen'

/** Invented money: a salary, a rent that is not paid yet, and an empty budget. */
const income = (id: number, date: string, amount: number) => ({ id: `${id}0000000-0000-4000-8000-000000000000`, kind: 'income', amount, currency: 'EUR', category: 'salary', description: 'Job', date, recordedAt: `${date}T10:00:00Z` })
const rent = { id: '90000000-0000-4000-8000-000000000000', name: 'Flat', kind: 'expense', amount: 70000, currency: 'EUR', category: 'housing', fundsNextMonth: false, paidFrom: '', frequency: 'monthly', firstDue: '2027-01-28', endsOn: null, pausedOn: null, skippedDates: [], remindDays: null }
async function open(page: Page, now = '2027-01-20T10:00:00Z') {
  await page.clock.install({ time: new Date(now) })
  await page.addInitScript((data) => {
    if (sessionStorage.getItem('ready')) return
    sessionStorage.setItem('ready', 'yes')
    for (const [name, value] of Object.entries(data)) localStorage.setItem(`life-os-demo:${name}:v1`, JSON.stringify(value))
  }, { transactions: [income(1, '2027-01-02', 200000)], scheduledPayments: [rent], pockets: [], pocketMoves: [], budgetCategories: [], budgetMoves: [] })
  await page.goto('/')
  await budget(page)
}
async function budget(page: Page) {
  await screen(page, 'Money')
  await page.getByRole('group', { name: 'Money view' }).getByRole('button', { name: 'Budget' }).click()
}
const row = (page: Page, name: string) => page.getByRole('listitem', { name, exact: true })
async function give(page: Page, name: string, amount: string) {
  await page.getByRole('button', { name: `Open ${name}`, exact: true }).click()
  await page.getByLabel('Amount, EUR').fill(amount)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
const stored = (page: Page, name: string) => page.evaluate((n) => (JSON.parse(localStorage.getItem(`life-os-demo:${n}:v1`)!) as unknown[]).length, name)
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

test('plan a month: categories, promised payments, moving money and undoing it', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Start with usual categories' }).click()
  await expect(page.getByText('€1,300.00 without a purpose')).toBeVisible() // the rent you planned has its amount already
  await expect(row(page, 'Housing / Rent')).toContainText('€700.00 budgeted, €0.00 spent, €700.00 to pay')
  for (const name of ['Subscriptions', 'Transport', 'Emergency fund', 'Travel savings', 'Other']) await expect(row(page, name).first()).toContainText('No amount yet')
  await give(page, 'Housing / Rent', '750')
  await give(page, 'Groceries / Food', '200')
  await expect(row(page, 'Housing / Rent')).toContainText('€50.00 left')
  await expect(row(page, 'Housing / Rent')).toContainText('€700.00 to pay')
  await expect(page.getByText('€1,050.00 without a purpose')).toBeVisible()
  await expect(page.locator('.figure')).toHaveText('€1,300.00')
  expect(await fits(page)).toBe(true)

  await page.getByRole('button', { name: 'Move money' }).click()
  await page.getByLabel('From').selectOption({ label: 'Groceries / Food, €200.00' })
  await page.getByLabel('To').selectOption({ label: 'Dance / Classes, €0.00' })
  await page.getByLabel('Amount, EUR').fill('250')
  await page.getByRole('button', { name: 'Move', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('has only €200.00')
  await page.getByLabel('Amount, EUR').fill('60')
  await expect(page.getByRole('dialog')).toContainText('Groceries / Food: €200.00 becomes €140.00')
  await page.getByRole('button', { name: 'Move', exact: true }).click()
  await expect(row(page, 'Dance / Classes')).toContainText('€60.00 left')
  await expect(page.getByText('€1,050.00 without a purpose')).toBeVisible()
  await expect(page.locator('.figure')).toHaveText('€1,300.00')
  expect(await stored(page, 'transactions')).toBe(1) // no money was invented for it
  await page.getByText('Changes in January').click()
  await page.getByRole('button', { name: 'Undo From Groceries / Food to Dance / Classes' }).click()
  await expect(row(page, 'Groceries / Food')).toContainText('€200.00 left')
})

test('an expense from a category, split in two, counts once in each part', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Start with usual categories' }).click()
  await give(page, 'Groceries / Food', '200')
  await give(page, 'Personal care', '40')
  await page.getByRole('button', { name: 'Add an expense in Groceries / Food' }).click()
  await page.getByLabel('Amount').fill('50')
  await page.getByRole('button', { name: 'Split it' }).click()
  await page.getByLabel('Part 2').selectOption('personal care')
  await page.getByLabel('Its amount').fill('15')
  await expect(page.getByRole('dialog')).toContainText('Groceries gets €35.00')
  await page.getByRole('button', { name: 'Add expense' }).click()
  await expect(row(page, 'Groceries / Food')).toContainText('€165.00 left')
  await expect(row(page, 'Personal care')).toContainText('€25.00 left')
  await expect(page.locator('.figure')).toHaveText('€1,250.00')
  expect(await stored(page, 'transactions')).toBe(2)

  await page.getByRole('group', { name: 'Money view' }).getByRole('button', { name: 'Month' }).click()
  await page.getByRole('button', { name: /Groceries.*€50.00/i }).click()
  await page.getByRole('button', { name: 'Do not split' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await budget(page)
  await expect(row(page, 'Groceries / Food')).toContainText('€150.00 left')
  await expect(row(page, 'Personal care')).toContainText('€40.00 left')
})

test('savings are put aside and not spent, and a month is closed once with your own rules', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Start with usual categories' }).click()
  await page.getByRole('button', { name: 'Add category' }).click()
  await page.getByRole('radio', { name: 'Savings' }).check({ force: true })
  await page.getByRole('textbox', { name: 'Name' }).fill('Rainy days')
  await page.getByLabel('Pocket').selectOption('new')
  await page.getByLabel('Amount').fill('100')
  await page.getByRole('button', { name: 'Save' }).click()
  await give(page, 'Dance / Classes', '80')
  await page.getByRole('listitem', { name: 'Rainy days' }).getByRole('button', { name: 'Put aside' }).click()
  await page.getByLabel('Amount, EUR').fill('60')
  await page.getByRole('dialog').getByRole('button', { name: 'Put aside' }).click()
  await expect(page.getByRole('listitem', { name: 'Rainy days' }).first()).toContainText('€40.00 to go')
  await expect(page.locator('.figure')).toHaveText('€1,240.00')
  expect(await stored(page, 'transactions')).toBe(1)

  await page.clock.setFixedTime(new Date('2027-02-01T10:00:00Z'))
  await page.evaluate(() => localStorage.setItem('life-os-demo:since', String(Date.now()))) // the demo starts again after a week, and this is about the next month
  await page.reload()
  await budget(page)
  await expect(page.getByText('January left €1,940.00')).toBeVisible() // the rent is late now, so it waits in February
  await expect(row(page, 'Dance / Classes')).toContainText('No amount yet')
  await page.getByRole('button', { name: 'Close January' }).click()
  await expect(page.getByLabel('Dance / Classes keeps')).toHaveValue('80.00')
  await page.getByLabel('Dance / Classes keeps').fill('30')
  await expect(page.getByRole('dialog')).toContainText('€1,910.00 starts February without a purpose')
  await page.getByRole('dialog').getByRole('button', { name: 'Close January' }).click()
  await expect(row(page, 'Dance / Classes')).toContainText('€30.00 left')
  await expect(page.getByText('January left €')).toHaveCount(0)
  await page.reload()
  await budget(page)
  await expect(page.getByRole('button', { name: 'Close January' })).toHaveCount(0)
  await expect(page.locator('.figure')).toHaveText('€540.00') // 1,940 minus January's and February's rent
  await page.getByText('Changes in February').click()
  await page.getByRole('button', { name: 'Open January again' }).click()
  await page.getByRole('button', { name: 'Take back what it brought?' }).click()
  await expect(row(page, 'Dance / Classes')).toContainText('No amount yet')
  await page.getByRole('button', { name: 'Close January' }).click()
  await page.getByLabel('Dance / Classes keeps').fill('30')
  await page.getByRole('dialog').getByRole('button', { name: 'Close January' }).click()
  await expect(row(page, 'Dance / Classes')).toContainText('€30.00 left')
  await page.getByRole('button', { name: 'Previous', exact: true }).click()
  await expect(row(page, 'Dance / Classes')).toContainText('€80.00 budgeted')
})

test('money that is expected gives nothing away: a budget made before it arrives says that it waits', async ({ page }) => {
  await open(page, '2027-01-20T10:00:00Z')
  await page.evaluate((job) => { localStorage.setItem('life-os-demo:transactions:v1', '[]'); const k = 'life-os-demo:scheduledPayments:v1'; localStorage.setItem(k, JSON.stringify([...JSON.parse(localStorage.getItem(k)!), job])) },
    { ...rent, id: 'a0000000-0000-4000-8000-000000000000', name: 'Job', kind: 'income', amount: 90000, category: 'salary', firstDue: '2027-01-25' })
  await page.reload()
  await budget(page)
  await page.getByRole('button', { name: 'Start with usual categories' }).click()
  await expect(page.getByText('€700.00 waits for money that has not arrived')).toBeVisible()
  await expect(page.getByText('Your expected income covers it, once it arrives.')).toBeVisible()
  await expect(page.getByText('To pay once your income arrives')).toBeVisible()
  expect(await stored(page, 'transactions')).toBe(0)
  expect(await stored(page, 'pocketMoves')).toBe(0) // a pocket with a name has no money
  expect(await stored(page, 'pockets')).toBe(2)
  await page.reload()
  await budget(page)
  await expect(page.getByRole('button', { name: 'Start with usual categories' })).toHaveCount(0)
})
