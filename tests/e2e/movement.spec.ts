import { expect, test, type Page } from '@playwright/test'
import { screen } from './screen'

/** A Tuesday at six in the morning, with invented routines of exercise and an empty history. */
const routine = (n: number, title: string, weekdays: number[], start: string, minutes: number, more: object) => ({
  id: `${n}0000000-0000-4000-8000-000000000000`, title, category: 'movement', note: '', weekdays, everyWeeks: 1, everyDays: null, monthWeek: null, start, latest: null, minutes, startsOn: '2027-01-01', endsOn: null,
  modes: ['work', 'school', 'vacation'], annualGoalIds: [], goalId: null, priority: 'normal', remindMinutes: null, placeId: null, tracking: 'simple', variants: {}, commitment: 'flexible', exercise: null, workout: null, proposed: false, pauses: [], archivedOn: null, ...more,
})
const ROUTINES = [
  routine(1, 'Lines and core', [2], '07:00', 20, { exercise: 'strength', workout: { template: 'core-lines', pacesFrom: null } }),
  routine(2, 'Park run', [2], '06:00', 30, { exercise: 'running', tracking: 'run', workout: { template: 'easy-run', pacesFrom: '2027-02-01' } }),
  routine(3, 'Tap lesson', [2], '20:00', 60, { exercise: 'dance', tracking: 'class' }),
  routine(4, 'Gentle stretching', [2], '21:30', 15, { exercise: 'recovery' }),
]
async function open(page: Page, now = '2027-01-12T05:00:00Z', activities: object[] = []) {
  await page.clock.install({ time: new Date(now) })
  await page.addInitScript(([routines, activities]) => {
    if (sessionStorage.getItem('ready')) return
    sessionStorage.setItem('ready', 'yes')
    for (const [name, value] of Object.entries({ routines, activities, goals: [], annualGoals: [] })) localStorage.setItem(`life-os-demo:${name}:v1`, JSON.stringify(value))
  }, [ROUTINES, activities])
  await page.goto('/')
}
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('life-os-demo:activities:v1')!) as { title: string; status: string; workout: { items: { done: boolean }[] } | null; log: object }[])
const next = (page: Page) => page.getByRole('region', { name: 'Next workout' })
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

test('the same workout opens from Home, Calendar and Movement, and only one record is made', async ({ page }) => {
  await open(page)
  const run = page.getByRole('dialog')
  const isWhole = async () => {
    await expect(run).toContainText('7 times: run 1 min, walk 1:30 min')
    for (const part of ['Warm-up', 'Main part', 'Cool-down', '3 to 4 of 10', 'Target paces begin on 1 February']) await expect(run).toContainText(part)
    await run.getByRole('button', { name: 'Close' }).click()
  }
  await page.getByRole('button', { name: 'See the workout' }).first().click()
  await isWhole()
  await screen(page, 'Movement')
  await next(page).getByRole('button', { name: 'See the workout' }).click()
  await isWhole()
  await screen(page, 'Calendar')
  await page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name: 'Week' }).click()
  await page.getByRole('button', { name: /Park run/ }).first().click()
  await isWhole()
  expect((await stored(page)).filter((a) => a.title === 'Park run')).toHaveLength(0) // looking at it writes nothing
})

test('tick exercises quickly, choose an easier form and write down how it went', async ({ page }) => {
  await open(page, '2027-01-12T05:50:00Z')
  await screen(page, 'Movement')
  await page.getByRole('button', { name: 'Lines and core' }).click()
  const sheet = page.getByRole('dialog')
  for (const name of ['Pelvic tilt and deep breath', 'Reverse crunch', 'Dead bug']) await sheet.getByRole('button', { name: `${name} done` }).click()
  await expect(sheet).toContainText('3 of 8')
  await expect(sheet).toContainText('Step 1 of 6')
  await sheet.getByRole('listitem', { name: 'Side plank with rotation' }).getByRole('button').first().click()
  await sheet.getByLabel('Easier').check()
  await expect(sheet.getByRole('listitem', { name: 'Side plank with rotation' })).toContainText('Easier')
  await expect.poll(async () => (await stored(page))[0]?.workout?.items.filter((i) => i.done).length).toBe(3)
  expect(await fits(page)).toBe(true)

  await sheet.getByRole('button', { name: 'Finish and write it down' }).click()
  await expect(page.getByLabel('Part of it')).toBeChecked()
  await page.getByLabel('Minutes it took').fill('12')
  await page.getByLabel('How hard it felt').fill('5')
  await page.getByLabel('Pain or discomfort').selectOption('A little')
  await page.getByLabel('Where, and what it felt like').fill('Left wrist')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.reload()
  await screen(page, 'Movement')
  await page.getByRole('button', { name: 'Lines and core' }).click()
  await expect(sheet).toContainText('3 ticked')
  await expect(sheet).toContainText('A little: Left wrist')
  const all = await stored(page)
  expect(all).toHaveLength(1)
  expect(all[0]).toMatchObject({ status: 'completed', partial: true, actualMinutes: 12, log: { effort: 5, pain: 'mild' } })
  await sheet.getByRole('button', { name: 'Close' }).click()
  await page.clock.setFixedTime(new Date('2027-01-19T05:50:00Z'))
  await page.reload()
  await screen(page, 'Movement')
  await page.getByRole('button', { name: 'Lines and core' }).first().click()
  await expect(sheet).toContainText('You felt some discomfort.')
})

test('change a session by hand, and only that one', async ({ page }) => {
  await open(page)
  await screen(page, 'Movement')
  await next(page).getByRole('button', { name: 'See the workout' }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByText('Change this session').click()
  await sheet.getByRole('button', { name: 'A step more' }).click()
  await expect(sheet).toContainText('5 times: run 2 min, walk 2 min')
  await sheet.getByRole('button', { name: 'As Cadence suggests' }).click()
  await expect(sheet).toContainText('7 times: run 1 min')
  await sheet.getByRole('button', { name: 'Make it lighter' }).click()
  await expect(sheet).toContainText('5 times: run 1 min')
})

test('a tired day has an easier version, and the criteria to go on are written', async ({ page }) => {
  await open(page, '2027-01-12T05:50:00Z')
  await screen(page, 'Movement')
  await page.getByRole('button', { name: 'Lines and core' }).click()
  const sheet = page.getByRole('dialog')
  const crunch = sheet.getByRole('listitem', { name: 'Reverse crunch' })
  await expect(crunch).toContainText('3 sets of 10 times')
  await expect(crunch).toContainText('Rest 45 s')
  await sheet.getByText('When it gets harder').click()
  await expect(sheet).toContainText('Two sessions in a row')
  await sheet.getByRole('button', { name: 'Easier, for a tired day' }).click()
  await expect(sheet).toContainText('Easier today')
  await expect(crunch).toContainText('2 sets of 10 times')
  await expect(crunch).toContainText('Easier')
  await sheet.getByText('Change this session').click()
  await sheet.getByRole('button', { name: 'As Cadence suggests' }).click()
  await expect(sheet).toContainText('Step 1 of 6')
  expect(await fits(page)).toBe(true)
})

test('a lesson belongs to its teacher, and recovery is never one of your sessions', async ({ page }) => {
  await open(page, '2027-01-12T21:50:00Z')
  await screen(page, 'Movement')
  await page.getByRole('button', { name: 'Tap lesson' }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toContainText('Your teacher leads this one')
  await expect(sheet.getByRole('button', { name: 'Finish and write it down' })).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Done', exact: true }).click()
  await sheet.getByRole('button', { name: 'Took 1 h' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByText('1 session done, 1 h')).toBeVisible()
  await page.getByRole('button', { name: 'Gentle stretching' }).click()
  await sheet.getByRole('button', { name: 'Done', exact: true }).click()
  await sheet.getByRole('button', { name: 'Took 15 min' }).click()
  await expect(page.getByText('Physical recovery is good for you')).toBeVisible()
  await expect(page.getByText('1 session done, 1 h')).toBeVisible()
})

test('paces begin on their day, say what is missing, and come from a race once you add it', async ({ page }) => {
  await open(page, '2027-02-02T05:00:00Z')
  await screen(page, 'Movement')
  const easy = page.locator('details.pace').first()
  await expect(easy).toContainText('Not yet')
  await easy.locator('summary').click()
  await expect(easy).toContainText('It needs 3 more runs')
  await page.getByRole('button', { name: 'Add a result' }).click()
  await page.getByRole('textbox', { name: 'Race' }).fill('Invented 10K')
  await page.getByLabel('Date').fill('2026-11-08')
  await page.getByLabel('Finish time').fill('banana')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('alert')).toContainText('52:30')
  await page.getByLabel('Finish time').fill('1:05:00')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('button', { name: /Invented 10K/ })).toContainText('10 km in 1:05:00')
  await expect(easy).toContainText('min per km')
  await expect(easy).toContainText('much slower than your race pace')
  await next(page).getByRole('button', { name: 'See the workout' }).click()
  await expect(page.getByRole('dialog')).toContainText('while you run')
  await expect(page.getByRole('dialog')).toContainText('Effort comes first')
  expect(await fits(page)).toBe(true)
})

test('choose the workout of a routine, and read the library', async ({ page }) => {
  await open(page)
  await screen(page, 'Routines')
  await page.getByRole('button', { name: 'Edit Gentle stretching' }).click()
  await page.getByLabel('Workout').selectOption('Balance, turns and preparation')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await screen(page, 'Movement')
  await page.getByRole('button', { name: 'Gentle stretching' }).click()
  await expect(page.getByRole('dialog')).toContainText('Passé hold')
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: /Bird dog/ }).click()
  for (const word of ['Trains', 'Easier', 'Harder', 'Watch']) await expect(page.getByRole('dialog')).toContainText(word)
})
