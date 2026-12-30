import { expect, test, type Page } from '@playwright/test'
import { screen, secondTap } from './screen'

const DAY = '2027-01-13' // a Wednesday
const key = (name: string) => `life-os-demo:${name}:v1`
type Row = Record<string, unknown>
/** What is stored, without the mark of how many times each record was saved. */
const read = (page: Page, name: string) => page.evaluate((k) => (JSON.parse(localStorage.getItem(k)!) as Record<string, unknown>[]).map(({ stamp: _, ...rest }) => rest), key(name)) as Promise<Row[]>
async function write(page: Page, name: string, change: (rows: Row[]) => Row[]) {
  await page.evaluate(([k, rows]) => localStorage.setItem(k as string, JSON.stringify(rows)), [key(name), change(await read(page, name))] as const)
}
const list = (page: Page) => page.getByRole('region', { name: 'Daily Checklist' })
const row = (page: Page, title: string) => list(page).locator('.check-groups').getByRole('listitem', { name: title, exact: true })
const answer = (page: Page, verb: string, title: string) => row(page, title).getByRole('button', { name: `${verb}: ${title}` })
/** The other answers of a line. */
async function other(page: Page, title: string, label: string) {
  await row(page, title).getByRole('button').first().click()
  await row(page, title).getByRole('button', { name: label, exact: true }).click()
}
const settled = (page: Page, title: string) => list(page).locator('.check-folds').getByRole('listitem', { name: title, exact: true })
async function showSettled(page: Page) {
  const fold = list(page).getByText(/^Show completed/)
  if (!(await fold.evaluate((s) => s.closest('details')!.open))) await fold.click()
}
const dialog = (page: Page) => page.locator('dialog[open]').last()
const undo = (page: Page) => page.locator('.time-note').getByRole('button', { name: 'Undo' }).click()

async function start(page: Page, time = '21:10') {
  await page.clock.setFixedTime(new Date(`${DAY}T${time}:00+01:00`))
  await page.goto('/')
  await expect(list(page)).toContainText('to check')
}
async function again(page: Page) {
  await page.reload()
  await expect(list(page).getByRole('heading', { name: 'Food and spending' })).toBeVisible()
}

test('a breakfast written down in Food leaves the list on Home, and a planned meal does not', async ({ page }) => {
  await start(page)
  await write(page, 'foodLog', (rows) => rows.filter((e) => e.date !== DAY))
  await again(page)
  await expect(row(page, 'Breakfast')).toContainText('Planned: Banana and oat pancakes')
  await screen(page, 'Food')
  await page.getByRole('button', { name: 'Ate Banana and oat pancakes' }).click()
  await screen(page, 'Home')
  await expect(row(page, 'Lunch')).toContainText('Planned')
  await expect(row(page, 'Breakfast')).toHaveCount(0)
  await showSettled(page)
  await expect(settled(page, 'Breakfast')).toContainText('Banana and oat pancakes')
})

test('a meal is eaten with one tap and once, and can be taken back or said not to be eaten', async ({ page }) => {
  await start(page)
  const before = (await read(page, 'foodLog')).length
  await answer(page, 'Ate it', 'Lunch').click()
  await expect(row(page, 'Lunch')).toHaveCount(0)
  await expect.poll(async () => (await read(page, 'foodLog')).length).toBe(before + 1)
  await undo(page)
  await expect(row(page, 'Lunch')).toContainText('Planned')
  expect(await read(page, 'foodLog')).toHaveLength(before)
  await other(page, 'Lunch', 'Not eaten')
  await expect(row(page, 'Lunch')).toHaveCount(0)
  await again(page)
  await expect(row(page, 'Lunch')).toHaveCount(0)
  expect(await read(page, 'foodLog')).toHaveLength(before) // no food and no calories were invented
  await screen(page, 'Food')
  await expect(page.getByRole('region', { name: 'lunch' })).toContainText('Not eaten')
  await page.getByRole('button', { name: 'Undo not eaten: lunch' }).click()
  await screen(page, 'Home')
  await expect(row(page, 'Lunch')).toContainText('Planned')
})

test('a day without expenses is reviewed, and no expense is made up', async ({ page }) => {
  await start(page)
  await write(page, 'transactions', (rows) => rows.filter((t) => t.date !== DAY))
  await again(page)
  const before = await read(page, 'transactions')
  await answer(page, 'No expenses', 'Review spending').click()
  await expect(row(page, 'Review spending')).toHaveCount(0)
  await again(page)
  await expect(row(page, 'Review spending')).toHaveCount(0)
  expect(await read(page, 'transactions')).toEqual(before)
  await showSettled(page)
  await expect(settled(page, 'Spending reviewed')).toContainText('No expenses')
  await settled(page, 'Spending reviewed').getByRole('button', { name: 'Undo Spending reviewed' }).click()
  await expect(row(page, 'Review spending')).toContainText('No expense written down')
  // An expense says that there was one, not that there were no more.
  await other(page, 'Review spending', 'Add an expense')
  await dialog(page).getByLabel('Amount').fill('4,20')
  await dialog(page).getByRole('radio', { name: 'groceries', exact: true }).check({ force: true })
  await dialog(page).getByRole('button', { name: 'Add expense' }).click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect(row(page, 'Review spending')).toContainText('1 expense, €4.20')
})

test('a payment is confirmed once, updates Money, and Undo leaves nothing behind', async ({ page }) => {
  await start(page)
  const money = page.getByRole('region', { name: 'Money this month' })
  const toPay = money.locator('dl > div', { hasText: 'Still to pay' })
  const [open, before] = [(await toPay.textContent())!, await read(page, 'transactions')]
  await answer(page, 'Paid', 'Phone plan').click()
  await dialog(page).getByRole('button', { name: 'Mark as paid' }).click()
  await expect(row(page, 'Phone plan')).toHaveCount(0)
  await expect(toPay).not.toHaveText(open)
  await undo(page)
  await expect(row(page, 'Phone plan')).toContainText('Due today')
  await expect(toPay).toHaveText(open)
  expect(await read(page, 'transactions')).toEqual(before)
  // Already written down in Money: it starts from that one, so it is not counted twice.
  await write(page, 'transactions', (rows) => [...rows, { ...rows.find((t) => t.kind === 'expense')!, id: crypto.randomUUID(), amount: 1299, currency: 'EUR', description: 'Phone', date: DAY, scheduledId: null, scheduledFor: null }])
  await again(page)
  await answer(page, 'Paid', 'Phone plan').click()
  await expect(dialog(page).getByRole('radio', { name: 'Already recorded' })).toBeChecked()
  await dialog(page).getByRole('button', { name: 'Mark as paid' }).click()
  await expect(row(page, 'Phone plan')).toHaveCount(0)
  expect(await read(page, 'transactions')).toHaveLength(before.length + 1)
  await again(page)
  await expect(row(page, 'Phone plan')).toHaveCount(0)
})

test('a payment that waits moves to another day, and is not paid because its day came', async ({ page }) => {
  await start(page)
  const before = await read(page, 'transactions')
  await other(page, 'Phone plan', 'Not yet')
  await dialog(page).getByLabel('Ask me again on').fill('2027-01-15')
  await dialog(page).getByRole('button', { name: 'Move it' }).click()
  await expect(row(page, 'Phone plan')).toHaveCount(0)
  await page.clock.setFixedTime(new Date('2027-01-16T21:10:00+01:00'))
  await again(page)
  await expect(row(page, 'Phone plan')).toContainText('Overdue since yesterday')
  expect(await read(page, 'transactions')).toEqual(before)
})

test('expected income is received only when you say so, with the amount that really came', async ({ page }) => {
  await start(page)
  await write(page, 'scheduledPayments', (rows) => rows.map((p) => (p.name === 'Bakery website, upkeep' ? { ...p, firstDue: DAY } : p)))
  await again(page)
  const before = (await read(page, 'transactions')).length
  await expect(row(page, 'Bakery website, upkeep')).toContainText('Expected today, +€350.00')
  await answer(page, 'Received', 'Bakery website, upkeep').click()
  await dialog(page).getByRole('radio', { name: 'New income' }).check({ force: true })
  await dialog(page).getByLabel(/^Amount/).fill('360,00')
  await dialog(page).getByRole('button', { name: 'Mark as received' }).click()
  await expect(row(page, 'Bakery website, upkeep')).toHaveCount(0)
  const all = await read(page, 'transactions')
  expect(all).toHaveLength(before + 1)
  expect(all.filter((t) => t.scheduledFor === DAY && t.kind === 'income')).toMatchObject([{ amount: 36000 }])
})

test('an activity leaves the list at once, keeps when it was done, and comes back with Undo, on every screen', async ({ page }) => {
  await start(page)
  const before = (await read(page, 'activities')).length
  await answer(page, 'Done', 'Climbing with Sam').click()
  await expect(row(page, 'Climbing with Sam')).toHaveCount(0)
  await again(page)
  await expect(row(page, 'Climbing with Sam')).toHaveCount(0)
  expect((await read(page, 'activities')).find((a) => a.title === 'Climbing with Sam' && a.plannedDate === DAY)).toMatchObject({ status: 'completed', completedAt: `${DAY}T20:10:00Z` })
  await showSettled(page)
  await settled(page, 'Climbing with Sam').getByRole('button', { name: /^Undo/ }).click()
  await expect(row(page, 'Climbing with Sam')).toBeVisible()
  await other(page, 'Climbing with Sam', 'Skip')
  await expect(row(page, 'Climbing with Sam')).toHaveCount(0)
  await undo(page)
  await expect(row(page, 'Climbing with Sam')).toBeVisible()
  expect(await read(page, 'activities')).toHaveLength(before)
})

test('a task of the week is done from Home on any day, leaves the calendar too, and comes back from there', async ({ page }) => {
  await start(page)
  const task = 'Look for a shared studio'
  const ofTheWeek = async () => (await read(page, 'activities')).filter((a) => a.title === task && String(a.plannedDate) >= '2027-01-11' && String(a.plannedDate) <= '2027-01-17')
  const pending = await list(page).locator('.to-check').innerText()
  await answer(page, 'Done', task).click()
  await expect(row(page, task)).toHaveCount(0)
  await expect(list(page).locator('.to-check')).toHaveText(pending) // any day was fine, so it was never counted as missing
  await screen(page, 'Calendar')
  const tasks = page.getByRole('region', { name: 'Tasks of the week' })
  await expect(tasks.getByRole('button', { name: `Done: ${task}` })).toHaveCount(0)
  await tasks.getByText('Show completed (1)').click()
  await tasks.getByRole('button', { name: `Undo ${task}` }).click()
  await expect(tasks.getByRole('button', { name: `Done: ${task}` })).toHaveCount(1)
  await screen(page, 'Home')
  await expect(row(page, task)).toBeVisible()
  expect(await ofTheWeek()).toHaveLength(1)
})

test('a dated milestone is on its own day, and done from Home it is reached in Goals and in the calendar', async ({ page }) => {
  await start(page)
  await write(page, 'annualGoals', (rows) => rows.map((g) => ({ ...g, milestones: (g.milestones as Row[]).map((m) => (m.title === 'Book it' ? { ...m, targetOn: DAY } : m)) })))
  await again(page)
  await expect(row(page, 'Book it')).toContainText('Milestone of A trip to Lisbon')
  await screen(page, 'Calendar')
  const chip = page.getByRole('group', { name: 'All day on Wednesday' }).getByRole('button', { name: /^Milestone: Book it/ })
  await expect(chip).toHaveCount(1)
  await expect(page.locator('.day-column').getByText('Book it')).toHaveCount(0) // it has no hour, so it is at none
  await screen(page, 'Home')
  await answer(page, 'Done', 'Book it').click()
  await expect(row(page, 'Book it')).toHaveCount(0)
  await screen(page, 'Calendar')
  await expect(page.getByRole('button', { name: 'Done: Book it' })).toHaveCount(0)
  await expect(chip).toHaveClass(/reached/)
  await screen(page, 'Goals')
  await page.getByRole('button', { name: /A trip to Lisbon/ }).first().click()
  await expect(page.locator('.goal-panel').getByRole('listitem', { name: 'Book it' })).toContainText('13 Jan')
  await page.locator('.goal-panel').getByRole('button', { name: 'Close' }).click()
  await screen(page, 'Home')
  await showSettled(page)
  await settled(page, 'Book it').getByRole('button', { name: /^Undo/ }).click()
  await expect(row(page, 'Book it')).toBeVisible()
})

test('what could not be saved comes back and says why', async ({ page }) => {
  await start(page)
  await page.evaluate(() => { const real = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('Full.') }; (window as never as { mend: () => void }).mend = () => { Storage.prototype.setItem = real } })
  await answer(page, 'Done', 'Climbing with Sam').click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(row(page, 'Climbing with Sam')).toBeVisible()
  await page.evaluate(() => (window as never as { mend: () => void }).mend())
  await secondTap(page)
  await answer(page, 'Done', 'Climbing with Sam').click()
  await expect(row(page, 'Climbing with Sam')).toHaveCount(0)
})

test('another day has its own list, what comes later today waits, and everything fits a finger', async ({ page }) => {
  await start(page, '08:30')
  await expect(row(page, 'Climbing with Sam')).toHaveCount(0)
  await list(page).getByText(/^Later today/).click()
  await expect(list(page).locator('.check-folds').getByRole('listitem', { name: 'Climbing with Sam' })).toBeVisible()
  await list(page).getByRole('button', { name: /^Yesterday has \d+ left$/ }).click()
  await expect(list(page).locator('.to-check')).toContainText('to check')
  await expect(list(page).getByRole('heading', { name: 'Any day this week' })).toHaveCount(0)
  await expect(row(page, 'Review spending')).toHaveCount(0) // reviewed yesterday
  await expect(row(page, 'Phone plan')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  if (page.viewportSize()!.width < 900) for (const button of await list(page).locator('.answer, .row-title').all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)
})
