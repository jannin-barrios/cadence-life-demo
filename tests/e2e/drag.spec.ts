import { expect, test, type Locator, type Page } from '@playwright/test'
import { screen } from './screen'

/** A Thursday: the demo has a swim at 07:15, breakfast and other things of its own. */
const THURSDAY = '2027-01-07T10:00:00+01:00'
const HOUR = 56 // pixels
const grid = (page: Page) => page.locator('.week-grid')
const event = (page: Page, name: RegExp | string) => grid(page).getByRole('button', { name })
const note = (page: Page) => page.locator('.time-note')
const day = (page: Page, view: string) => page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name: view }).click()

async function start(page: Page) {
  await page.clock.setFixedTime(new Date(THURSDAY))
  await page.goto('/')
  await screen(page, 'Calendar')
  await day(page, 'Week')
}
/** Adds something of your own, so each test knows what is around it. */
async function add(page: Page, title: string, at: string, minutes: string, firm?: string) {
  await page.getByRole('button', { name: 'Add activity' }).click()
  await page.getByLabel('What', { exact: true }).fill(title)
  await page.getByLabel('Start (optional)').fill(at)
  await page.getByLabel('Planned minutes').fill(minutes)
  if (firm) await page.getByLabel('How firm is it').selectOption(firm)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
const middle = async (what: Locator) => { await what.evaluate((el) => el.scrollIntoView({ block: 'center' })); const box = (await what.boundingBox())!; return { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 12) } }
async function drag(page: Page, what: Locator, hours: number, drop = true) {
  const { x, y } = await middle(what)
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let i = 1; i <= 6; i++) await page.mouse.move(x, y + (hours * HOUR * i) / 6)
  if (drop) await page.mouse.up()
}
const count = (page: Page, title: string) => page.evaluate((title) => (JSON.parse(localStorage.getItem('life-os-demo:activities:v1')!) as { title: string }[]).filter((a) => a.title === title).length, title)

test('drag something to another time: it snaps, keeps its length, stays after a reload, and can be undone', async ({ page }) => {
  await start(page)
  await add(page, 'Paint the shelf', '16:30', '60')
  const shelf = event(page, /^Paint the shelf/)
  await drag(page, shelf, 1.3, false)
  await expect(note(page)).toContainText('17:45 to 18:45') // before you let go
  expect(await page.evaluate(() => localStorage.getItem('life-os-demo:activities:v1')!.includes('"17:45"'))).toBe(false)
  await page.mouse.up()
  await expect(note(page)).toContainText('Paint the shelf is now at 17:45.')
  await expect(page.getByRole('dialog')).toHaveCount(0) // letting go is not a click
  await page.reload()
  await screen(page, 'Calendar')
  await expect(event(page, /^Paint the shelf, 17:45, planned/)).toHaveCount(1)
  expect(await count(page, 'Paint the shelf')).toBe(1)
  await drag(page, shelf, -1)
  await expect(note(page)).toContainText('is now at 16:45')
  await note(page).getByRole('button', { name: 'Undo' }).click()
  await expect(event(page, /^Paint the shelf, 17:45/)).toHaveCount(1)
  await shelf.click()
  await expect(page.getByRole('dialog')).toContainText('1 h')
})

test('a time that is taken, or something firm, waits for your answer', async ({ page }) => {
  await start(page)
  await add(page, 'Paint the shelf', '16:30', '60')
  await add(page, 'Visit the notary', '17:45', '60', 'confirmed')
  await drag(page, event(page, /^Paint the shelf/), 1, false)
  await expect(note(page)).toContainText('At the same time as Visit the notary, 17:45 to 18:45')
  await page.mouse.up()
  await expect(note(page)).toContainText('Move Paint the shelf to 17:30?')
  expect(await page.evaluate(() => localStorage.getItem('life-os-demo:activities:v1')!.includes('"17:30"'))).toBe(false)
  await note(page).getByRole('button', { name: 'Keep 16:30' }).click()
  await expect(event(page, /^Paint the shelf, 16:30/)).toHaveCount(1)

  await drag(page, event(page, /^Visit the notary/), -0.25)
  await expect(note(page)).toContainText('You marked it as confirmed')
  await note(page).getByRole('button', { name: 'Move it' }).click()
  await expect(event(page, /^Visit the notary, 17:30/)).toHaveCount(1)
})

test('a session of a routine moves for its day only, or in all future ones once you saw them, and Undo gives the routine back', async ({ page }) => {
  await start(page)
  const swim = event(page, /^Morning swim, 07:15, planned/)
  const moved = event(page, /^Morning swim, 08:15, planned/)
  await drag(page, swim.last(), 1)
  if (await note(page).getByRole('button', { name: 'Move it' }).isVisible()) await note(page).getByRole('button', { name: 'Move it' }).click()
  await expect(note(page)).toContainText('Morning swim is now at 08:15, only this day')
  await expect(moved).toHaveCount(1)
  await note(page).getByRole('button', { name: 'Undo' }).click()
  await expect(moved).toHaveCount(0)
  await expect(swim.last()).toBeVisible()

  await drag(page, swim.last(), 1)
  if (await note(page).getByRole('button', { name: 'Move it' }).isVisible()) await note(page).getByRole('button', { name: 'Move it' }).click()
  await note(page).getByRole('button', { name: 'All future ones' }).click()
  await expect(page.getByRole('region', { name: 'Sessions that change' })).toContainText('07:15 becomes 08:15')
  await page.getByRole('button', { name: 'Confirm' }).click()
  await expect(note(page)).toContainText('Morning swim: this one and all future ones changed')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(event(page, /^Morning swim, 08:15/).first()).toBeAttached()
  await expect(event(page, /^Morning swim, 07:15/)).toHaveCount(0)
  await note(page).getByRole('button', { name: 'Undo' }).click()
  await expect(event(page, /^Morning swim, 07:15/).first()).toBeAttached()
  await expect(event(page, /^Morning swim, 08:15/)).toHaveCount(0)
})

test('what is done or has no time does not move, Escape cancels, and the day can show its hours too', async ({ page }) => {
  await start(page)
  await add(page, 'Paint the shelf', '16:30', '60')
  const done = grid(page).locator('.event.completed').first()
  await expect(done).not.toHaveClass(/movable/)
  await expect(page.locator('.week-top .movable')).toHaveCount(0)
  await drag(page, event(page, /^Paint the shelf/), 1, false)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(event(page, /^Paint the shelf, 16:30/)).toHaveCount(1)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await screen(page, 'Today')
  await page.getByRole('group', { name: 'Show the day as' }).getByRole('button', { name: 'Hours' }).click()
  await drag(page, event(page, /^Paint the shelf/), 0.5)
  await expect(note(page)).toContainText('is now at 17:00')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('group', { name: 'Show the day as' }).getByRole('button', { name: 'List' }).click()
  await expect(page.getByRole('listitem', { name: 'Paint the shelf' })).toContainText('17:00')
})

test('with a finger: hold and drag moves it, and a swipe only scrolls', async ({ page }, { project }) => {
  test.skip(project.name === 'computer', 'only the phone has touch')
  await start(page)
  await add(page, 'Paint the shelf', '17:30', '60')
  const touch = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  const swipe = async (hold: number) => {
    const { x, y } = await middle(event(page, /^Paint the shelf/))
    await send('touchStart', x, y)
    await new Promise((done) => setTimeout(done, hold))
    for (let i = 1; i <= 6; i++) await send('touchMove', x, y - (HOUR * i) / 6)
    await send('touchEnd')
  }
  await swipe(500)
  await expect(event(page, /^Paint the shelf, 16:30/)).toHaveCount(1)
  await expect(note(page)).toContainText('is now at 16:30')
  await swipe(0)
  await expect(event(page, /^Paint the shelf, 16:30/)).toHaveCount(1)
})
