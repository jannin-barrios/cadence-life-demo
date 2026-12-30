import { expect, test, type Page } from '@playwright/test'
import { screen, startAgain } from './screen'

const beats = (page: Page) => page.getByRole('group', { name: 'Your day, by area' })
const next = (page: Page) => page.getByRole('region', { name: 'Today', exact: true })

const isPhone = (page: Page) => page.viewportSize()!.width < 900

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test.describe('on a computer', () => {
  test.beforeEach(({ page }) => test.skip(isPhone(page)))

test('choose an activity in the day, complete it and say how long it took', async ({ page }) => {
  // Earlier days of the week may have a swim in them.
  const logged = async () => { const [, h, min] = /(?:(\d+) h ?)?(?:(\d+)(?: min)?)? logged/.exec((await page.locator('.tile.movement').innerText()).replace(/\s+/g, ' ')) ?? []; return Number(h ?? 0) * 60 + Number(min ?? 0) }
  await expect(page.locator('.tile.movement')).toContainText('sessions')
  const before = await logged()
  await beats(page).getByRole('button', { name: /^Climbing with Sam/ }).press('Enter')
  await expect(next(page)).toContainText('Climbing with Sam')
  await next(page).getByRole('button', { name: 'Done', exact: true }).click()
  await page.getByRole('status').getByRole('button', { name: 'Took 45 min' }).click()
  await expect(page.getByRole('status')).toHaveCount(0)
  await expect(beats(page).getByRole('button', { name: /^Climbing with Sam.*completed/ })).toBeVisible()
  await expect.poll(logged).toBe(before + 45)

  await page.reload()
  await screen(page, 'Today')
  await expect(page.getByRole('listitem', { name: 'Climbing with Sam' })).toContainText('took 45 min')
})

test('a tap near a small block chooses it, and it can be undone', async ({ page }) => {
  const block = beats(page).getByRole('button', { name: /^Climbing with Sam/ })
  const box = (await block.boundingBox())!
  await page.mouse.click(box.x + box.width + 8, box.y + 4)
  await expect(next(page)).toContainText('Climbing with Sam')
  await next(page).getByRole('button', { name: 'Skip' }).click()
  await block.press('Enter')
  await expect(next(page)).toContainText('Skipped')
  await next(page).getByRole('button', { name: 'Undo' }).click()
  await expect(beats(page).getByRole('button', { name: /^Climbing with Sam.*planned/ })).toBeVisible()
})

test('every card opens its own screen, and only the useful ones are here', async ({ page }) => {
  await expect(page.getByRole('main')).toContainText('Banana and oat pancakes')
  for (const [card, link, title] of [
    ['Money this month', 'Open Money', 'Money'], ['The next 7 days', 'Open Calendar', /^[A-Z]/],
    ['Food today', 'Open Food', 'Food'], ['Today’s meals', 'Open Food', 'Food'],
  ] as const) {
    await page.getByRole('region', { name: card }).getByRole('button', { name: link }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
    await screen(page, 'Home')
  }
  const titles = await page.getByRole('main').getByRole('heading', { level: 2 }).allInnerTexts()
  expect(titles.map((t) => t.split(/\n|Open/)[0]!.trim()).filter((t) => /^(Your day|The next|Money|Food|Today’s|Movement|Learning|Freelance|Goals|Routines)/.test(t)))
    .toEqual(['Your day', 'Today’s Water', 'The next 7 days', expect.stringMatching(/^Money in /), 'Food', 'Today’s meals', 'Movement this week'])
  // They left Home, not Cadence.
  await screen(page, 'Routines')
  for (const goal of ['Italian', 'Bakery website']) await expect(page.locator('.goal', { hasText: goal }).first()).toBeVisible()
  await screen(page, 'Goals')
  await expect(page.getByRole('main')).toContainText('A trip to Lisbon')
})

test('an empty Home says what is missing and invents nothing', async ({ page }) => {
  await empty(page)
  const main = page.getByRole('main')
  for (const words of ['Nothing planned today', '0 of 0 sessions', 'Nothing recorded this month', 'Nothing planned for the next 7 days', 'Nothing written down yet']) {
    await expect(main).toContainText(words)
  }
})
})

test.describe('on a phone', () => {
  test.beforeEach(({ page }) => test.skip(!isPhone(page)))
  const plan = (page: Page) => page.getByRole('region', { name: 'Plan of the day' })

  test('shows what is next and what to check first, and the same cards below it', async ({ page }) => {
    await expect(page.getByRole('region', { name: 'Money this month' })).toContainText('you can still spend')
    const tops = await Promise.all([plan(page), ...['Daily Checklist', 'The next 7 days', 'Money this month', 'Food today', 'Today’s meals'].map((name) => page.getByRole('region', { name })), page.locator('.tile.movement')].map(async (card) => (await card.boundingBox())!.y))
    expect(tops).toEqual([...tops].sort((a, b) => a - b))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })

  test('what is next is answered without leaving Home, and a day ahead shows its plan in order', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-01-13T08:30:00+01:00'))
    await startAgain(page) // the demo starts again on that day
    const row = (title: string) => plan(page).getByRole('listitem', { name: title })
    await row('Draft the bakery website brief').getByRole('button', { name: 'Reschedule' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Reschedule' }).click()
    await expect(row('Draft the bakery website brief')).toHaveCount(0)
    await page.getByRole('button', { name: 'Next week' }).click()
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Today')
    const times = await plan(page).locator('.card > time').allInnerTexts()
    expect(times).toEqual([...times].sort())
    await page.getByRole('button', { name: 'Back to today' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Today')
  })

  test('an empty day says so', async ({ page }) => {
    await empty(page)
    await expect(page.getByRole('main')).toContainText('Nothing planned today')
    await expect(page.getByRole('main')).toContainText('Nothing recorded this month')
  })
})

const cents = (text: string) => Math.round(Number(/([\d,]+\.\d\d)/.exec(text)![1]!.replace(',', '')) * 100)
const money = (page: Page) => page.getByRole('region', { name: 'Money this month' })
const row = (page: Page, name: string) => money(page).getByRole('row', { name: new RegExp(`^${name}`) })
const amount = async (page: Page, title: string) => cents(await money(page).locator('dl > div', { hasText: title }).innerText())
const spent = async (page: Page, name: string) => cents((await row(page, name).getByRole('cell').allInnerTexts())[1]!)

test('the money on Home is the one of the Money page, and it adds up', async ({ page }) => {
  await expect(row(page, 'Groceries')).toBeVisible()
  const rows = await money(page).getByRole('rowheader').evaluateAll((all) => all.map((th) => th.firstChild!.textContent!))
  expect(rows).toEqual(['Groceries', 'Leisure', 'Pottery', 'Phone and water', 'Lisbon', 'Uncategorized spending'])
  let sum = 0
  for (const name of rows) if (name !== 'Lisbon') sum += await spent(page, name) // savings are not spent
  expect(sum).toBe(await amount(page, 'Spent'))
  const left = Object.fromEntries(await Promise.all(rows.slice(0, 5).map(async (name) => [name, (await row(page, name).getByRole('cell').allInnerTexts())[2]!] as const)))
  const [figure, free] = [cents(await money(page).locator('.figure').innerText()), await amount(page, 'Unallocated money')]

  await screen(page, 'Money')
  await page.getByRole('button', { name: 'Budget', exact: true }).click()
  const budget = page.getByRole('region', { name: 'Budget in euros' })
  expect(cents(await budget.locator('.spendable .figure').innerText())).toBe(figure)
  expect(cents(await budget.locator('.purpose strong').innerText())).toBe(free)
  for (const [name, remaining] of Object.entries(left)) expect(cents(await budget.getByRole('button', { name: `Open ${name}` }).locator('.left').innerText())).toBe(cents(remaining))
})

test('spending without a category shows on Home, and is not the unallocated money', async ({ page }) => {
  await expect(row(page, 'Uncategorized')).toContainText('€0.00')
  const free = await amount(page, 'Unallocated money')
  await page.getByRole('button', { name: 'Quick Add' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Expense' }).click()
  await page.getByLabel('Amount').fill('1.50')
  await page.getByRole('radio', { name: 'other', exact: true }).check({ force: true })
  await page.getByRole('button', { name: 'Add expense' }).click()
  await expect(row(page, 'Uncategorized')).toContainText('€1.50')
  await expect(row(page, 'Uncategorized')).toContainText('Not allocated')
  expect(await amount(page, 'Unallocated money')).toBe(free - 150)
})

test('a category without a budget is not at zero, and money that nobody recorded is not known', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('life-os-demo:budgetMoves:v1', '[]')
    const key = 'life-os-demo:transactions:v1'
    localStorage.setItem(key, JSON.stringify((JSON.parse(localStorage.getItem(key)!) as { kind: string }[]).filter((t) => t.kind !== 'income')))
  })
  await page.reload()
  const [budgeted, , remaining] = await row(page, 'Groceries').getByRole('cell').allInnerTexts()
  expect(budgeted).toBe('Not allocated')
  expect(remaining).not.toContain('€')
  for (const name of ['Available', 'Unallocated money']) await expect(money(page).locator('dl > div', { hasText: name })).toContainText('Not known yet')
})

test('food on Home follows the Food page: snacks count, and planned is not eaten', async ({ page }) => {
  const [food, meals] = [page.getByRole('region', { name: 'Food today' }), page.getByRole('region', { name: 'Today’s meals' })]
  const numbers = async () => (await food.locator('.figure').allInnerTexts()).map((t) => Number(/^[\d,]+/.exec(t)![0].replace(',', '')))
  const [today, week] = await numbers()
  const lunch = meals.getByRole('listitem').filter({ hasText: 'Lunch' })
  await expect(lunch).toContainText('Planned, 571 kcal')
  await screen(page, 'Food')
  await page.getByRole('button', { name: 'Packaged food or snack' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('What', { exact: false }).first().fill('Test oat bar')
  await dialog.getByLabel(/calories|kcal/i).first().fill('190')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: /^Ate Chickpea/ }).click()
  await expect(page.getByRole('button', { name: /^Undo Chickpea/ })).toBeVisible()
  const onFood = await page.getByRole('region', { name: 'Calories eaten' }).locator('.figure').innerText()
  await screen(page, 'Home')
  await expect(meals).toContainText('Test oat bar')
  await expect(lunch).toContainText('Eaten, 571 kcal')
  expect(await numbers()).toEqual([today! + 761, week! + 761])
  expect(onFood).toContain((today! + 761).toLocaleString('en-GB'))
  await expect(food).toContainText(`${(2000 - today! - 761).toLocaleString('en-GB')} kcal below your reference`)
})

test('Quick Add writes down an expense, a meal and something unplanned', async ({ page }) => {
  const add = async (kind: string) => {
    await page.getByRole('button', { name: 'Quick Add' }).click()
    await page.getByRole('dialog').getByRole('button', { name: kind }).click()
  }
  await add('Expense')
  await page.getByLabel('Amount').fill('3')
  await page.getByRole('radio', { name: 'fun', exact: true }).check({ force: true })
  await page.getByLabel('What').fill('Test museum')
  await page.getByRole('button', { name: 'Add expense' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await add('Meal')
  await page.getByLabel('What', { exact: true }).fill('Test soup')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('status')).toContainText('Saved in Food')

  await add('Something unplanned')
  await expect(page.getByRole('radio', { name: 'It happened' })).toBeChecked()
  await page.getByLabel('What', { exact: true }).fill('Test visit')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await screen(page, 'Today')
  await expect(page.getByRole('listitem', { name: 'Test visit' })).toContainText('unplanned')
  await screen(page, 'Money')
  await expect(page.getByRole('button', { name: /Test museum/ })).toBeVisible()
})

async function empty(page: Page) {
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage).filter((k) => k.endsWith(':v1'))) {
      if (Array.isArray(JSON.parse(localStorage.getItem(key)!))) localStorage.setItem(key, '[]')
    }
  })
  await page.reload()
}
