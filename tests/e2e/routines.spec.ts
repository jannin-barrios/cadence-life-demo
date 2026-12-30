import { expect, test, type Page } from '@playwright/test'
import { screen } from './screen'

const item = (page: Page, title: string) => page.getByRole('listitem', { name: title, exact: true })

test('link a routine to an annual goal: done moves the goal, skipping and planning do not', async ({ page }) => {
  await page.goto('/')
  await screen(page, 'Goals')
  await page.getByRole('button', { name: 'Add goal' }).click()
  await page.getByLabel('What', { exact: true }).fill('Test read more')
  await page.getByLabel('Sessions this year').fill('12')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await item(page, 'Test read more').getByRole('button').click()
  await expect(page.locator('.goal-panel')).toContainText('No routine is linked')
  await page.locator('.goal-panel').getByRole('button', { name: 'Close' }).click()

  await screen(page, 'Routines')
  await page.getByRole('button', { name: 'Add routine' }).click()
  await page.getByLabel('What', { exact: true }).fill('Test reading')
  for (const day of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) await page.getByRole('checkbox', { name: day }).check({ force: true })
  await page.getByRole('radio', { name: 'Any time' }).check({ force: true })
  await page.getByLabel('Minutes it takes').fill('25')
  await page.getByRole('checkbox', { name: 'Test read more' }).check({ force: true })
  await page.getByRole('button', { name: 'Save' }).click()

  const routine = page.locator('.routine', { hasText: 'Test reading' })
  const goal = item(page, 'Test read more')
  await expect(routine).toContainText('Test read more')
  await routine.getByRole('button', { name: 'Done' }).click()
  await expect(routine).toContainText('1 of 1 done')
  await routine.getByRole('button', { name: 'Took 25 min' }).click()
  await expect(routine).toContainText('Tomorrow')
  await routine.getByRole('button', { name: 'More for Test reading' }).click()
  await routine.getByRole('button', { name: 'Skip the next one' }).click()
  await expect(routine).not.toContainText('Tomorrow')
  await screen(page, 'Goals')
  await expect(goal).toContainText('1 of 12 sessions')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  await screen(page, 'Today')
  await expect(item(page, 'Test reading')).toContainText('took 25 min')
})

test('move the next session from its routine', async ({ page }) => {
  await page.goto('/')
  await screen(page, 'Routines')
  const swim = page.locator('.routine', { hasText: 'Morning swim' })
  const next = swim.locator('.next-session strong')
  const before = await next.innerText()
  await swim.getByRole('button', { name: 'Reschedule' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Reschedule' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(next).not.toHaveText(before)
})

/** A Thursday, so the demo has a swim today, a pottery class yesterday and Italian tomorrow. */
const THURSDAY = '2027-01-07T10:00:00+01:00'
async function start(page: Page) {
  await page.clock.setFixedTime(new Date(THURSDAY))
  await page.goto('/')
  await screen(page, 'Routines')
}
const saved = (page: Page) => expect(page.getByRole('dialog')).toHaveCount(0)
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

test('one record is enough: a session done in part shows in Routines, Home and Calendar', async ({ page }) => {
  await start(page)
  const today = region(page, 'Routines of today')
  await item(page, 'Morning swim').first().getByRole('button', { name: 'Morning swim', exact: true }).click()
  await today.getByRole('button', { name: 'Done in part' }).click()
  await page.getByLabel('Minutes it took').fill('20')
  await page.getByLabel('Distance, km').fill('0.8')
  await page.getByLabel(/^How hard it felt/).fill('6')
  await page.getByLabel('Notes').fill('Crowded lanes')
  await page.getByRole('button', { name: 'Save' }).click()
  await saved(page)
  await expect(today).toContainText('Done in part')
  await expect(today).toContainText('0.8 km, effort 6 of 10, Crowded lanes')
  await expect(region(page, 'This week').getByRole('button', { name: /^Morning swim, Thursday, .*done in part/ })).toHaveCount(1)

  await page.reload()
  await screen(page, 'Today')
  await expect(item(page, 'Morning swim')).toHaveCount(1)
  await expect(item(page, 'Morning swim')).toContainText('took 20 min')
  await screen(page, 'Calendar')
  await expect(page.getByRole('button', { name: /^Morning swim, 07:15, done in part/ })).toHaveCount(1)
})

test('change one day, or this one and the following, from the calendar and without repeating any', async ({ page }) => {
  await start(page)
  await screen(page, 'Calendar')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('button', { name: /^Morning swim, 07:15/ }).first().click() // Monday 11
  await page.getByRole('dialog').getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByLabel('Start (optional)').fill('08:00')
  await page.getByRole('button', { name: 'Save' }).click()
  await saved(page)
  await expect(page.getByRole('button', { name: /^Morning swim, 08:00/ })).toHaveCount(1)
  await expect(page.getByRole('button', { name: /^Morning swim, 07:15/ })).toHaveCount(1)

  await page.getByRole('button', { name: /^Morning swim, 07:15/ }).click() // Thursday 14
  await page.getByRole('dialog').getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('radio', { name: 'This and all future occurrences' }).check({ force: true })
  await page.getByLabel('Start (optional)').fill('06:45')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('region', { name: 'Sessions that change' })).toContainText('Thu, 14 Jan 2027, 07:15 becomes 06:45') // before anything is saved
  await page.getByRole('button', { name: 'Confirm' }).click()
  await saved(page)
  await expect(page.getByRole('button', { name: /^Morning swim, 08:00/ })).toHaveCount(1) // changed by hand, so it stays
  await expect(page.getByRole('button', { name: /^Morning swim, 06:45/ })).toHaveCount(1)
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Morning swim, 06:45/ })).toHaveCount(2)
  await expect(page.getByRole('button', { name: /^Morning swim/ })).toHaveCount(2)

  await screen(page, 'Routines')
  await expect(page.locator('.routine', { hasText: 'Morning swim' })).toHaveCount(1)
  await expect(page.locator('.routine', { hasText: 'Morning swim' })).toContainText('From 14 Jan 2027: Mon, Thu at 06:45')
})

test('a day without a record: it was done, it moves to a free moment, or it is skipped', async ({ page }) => {
  await page.clock.setFixedTime(new Date(THURSDAY))
  await page.goto('/')
  await screen(page, 'Routines')
  await page.getByRole('button', { name: 'Add routine' }).click()
  await page.getByLabel('What', { exact: true }).fill('Test stretch')
  await page.getByRole('button', { name: 'Every day', exact: true }).click()
  await page.getByRole('radio', { name: 'Any time' }).check({ force: true })
  await page.getByLabel('Minutes it takes').fill('30')
  await page.getByText('More about it').click()
  await page.getByLabel('First day', { exact: true }).fill('2027-01-04')
  await page.getByRole('button', { name: 'Save' }).click()
  await saved(page)

  const waiting = region(page, 'Without a record')
  const day = (name: string) => waiting.getByRole('listitem', { name: `Test stretch, ${name}` })
  await day('Monday').getByRole('button', { name: 'I did it' }).click()
  await expect(day('Monday')).toHaveCount(0)
  await day('Tuesday').getByRole('button', { name: 'Skip' }).click()
  await expect(day('Tuesday')).toHaveCount(0)
  await day('Wednesday').getByRole('button', { name: 'Another time' }).click()
  await page.getByRole('button', { name: 'Make it shorter: 15 min' }).click()
  await page.getByLabel('New date').fill('2027-01-09')
  await page.getByLabel('Start (optional)').fill('11:00')
  await page.getByRole('dialog').getByRole('button', { name: 'Reschedule' }).click()
  await saved(page)
  await expect(day('Wednesday')).toHaveCount(0)
  const week = region(page, 'This week')
  await expect(week.getByRole('button', { name: 'Test stretch, Monday, any time, completed' })).toHaveCount(1)
  await expect(week.getByRole('button', { name: /^Test stretch, Saturday, 11:00/ })).toHaveCount(1)
  await expect(week.getByRole('button', { name: /^Test stretch, Wednesday, any time, rescheduled/ })).toHaveCount(1)
})

test('free moments are offered, and choosing one fills in the form', async ({ page }) => {
  await start(page)
  await page.locator('.routine', { hasText: 'Pottery class' }).getByRole('button', { name: 'Reschedule' }).click()
  const moments = page.getByRole('group', { name: 'Free moments' })
  await expect(moments.getByRole('radio').first()).toBeVisible()
  await moments.getByRole('radio').first().check({ force: true })
  await expect(page.getByLabel('Start (optional)')).not.toHaveValue('')
  await page.getByRole('dialog').getByRole('button', { name: 'Reschedule' }).click()
  await saved(page)
})

test('nothing suggested is in the calendar until it is approved', async ({ page }) => {
  await start(page)
  const proposals = region(page, 'Waiting for your approval')
  const mat = proposals.getByRole('listitem', { name: 'Stretching on the mat' })
  await expect(mat).toContainText('time not decided')
  await screen(page, 'Calendar')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Morning swim/ }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: /^Stretching on the mat/ })).toHaveCount(0)

  await screen(page, 'Routines')
  await mat.getByRole('button', { name: 'Change first' }).click()
  await page.getByRole('radio', { name: 'Fixed time' }).check({ force: true })
  await page.getByLabel('Starts at').fill('20:00')
  await page.getByRole('button', { name: 'Approve', exact: true }).last().click()
  await saved(page)
  await expect(mat).toHaveCount(0)
  await expect(proposals).toHaveCount(0)
  await screen(page, 'Calendar')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Stretching on the mat, 20:00/ })).toHaveCount(1)
})

test('pause, start again, archive and bring back a routine', async ({ page }) => {
  await start(page)
  const swim = page.locator('.routine', { hasText: 'Morning swim' })
  await swim.getByRole('button', { name: 'More for Morning swim' }).click()
  await swim.getByRole('button', { name: 'Pause' }).click()
  await expect(swim).toContainText('Paused')
  await expect(region(page, 'Routines of today')).not.toContainText('Morning swim')
  await swim.getByRole('button', { name: 'Start again' }).click()
  await expect(region(page, 'Routines of today')).toContainText('Morning swim')

  await swim.getByRole('button', { name: 'Edit Morning swim' }).click()
  await page.getByRole('button', { name: 'Archive', exact: true }).click()
  await page.getByRole('button', { name: 'Archive from today?' }).click()
  await saved(page)
  await expect(swim).toHaveCount(0)
  await page.getByText('Archived routines (1)').click()
  await page.getByRole('listitem', { name: 'Morning swim' }).last().getByRole('button', { name: 'Start again' }).click()
  await expect(swim).toHaveCount(1)
})

test('milestones move only when you confirm them, and following a routine is shown apart', async ({ page }) => {
  await start(page)
  await expect(page.getByText('What they are for')).toHaveCount(0) // goals have one place, and it shows all of them
  await expect(item(page, 'Order dinner in Italian')).toHaveCount(0)
  await screen(page, 'Goals')
  const goal = item(page, 'Order dinner in Italian')
  await expect(goal).toContainText('1 of 4 milestones')
  await goal.getByRole('button').click()
  const panel = page.locator('.goal-panel')
  await expect(panel).toContainText('1 of 4 milestones')
  await expect(panel).toContainText(/Italian practice.* done in the last 4 weeks/)
  await panel.getByRole('listitem', { name: 'Order for two people' }).getByRole('button').click()
  await page.getByRole('button', { name: 'Mark as reached' }).click()
  await expect(panel).toContainText('2 of 4 milestones')
  await panel.getByRole('button', { name: 'Close' }).click()
  await expect(goal).toContainText('2 of 4 milestones')
})

test('the plan and what happened, by week and by month, on any screen', async ({ page }) => {
  await start(page)
  const reality = region(page, 'Plan and reality')
  await expect(reality).toContainText(/planned sessions?/)
  await reality.getByRole('button', { name: 'Month' }).click()
  await expect(reality).toContainText('January 2027')
  await reality.getByRole('button', { name: 'Previous' }).click()
  await expect(reality).toContainText('December 2026')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('loading suggestions twice never replaces a routine you already approved', async ({ page }) => {
  await start(page)
  const suggestion = {
    id: '7d2c4b1e-0f3a-4c55-9a61-2b8f0e6d1c33', title: 'Test juggling', category: 'movement', note: '', weekdays: [1], everyWeeks: 1, start: null, minutes: 10,
    startsOn: '2027-01-01', endsOn: null, modes: ['work'], annualGoalIds: [], proposed: true,
  }
  const file = { format: 'cadence-backup', version: 7, exportedAt: '2027-01-01T10:00:00Z', activities: [], routines: [suggestion], goals: [], annualGoals: [], transactions: [], scheduledPayments: [], modes: {} }
  const load = async () => {
    await screen(page, 'Data')
    await page.locator('input[type=file]').setInputFiles({ name: 'suggestions.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
    await page.getByRole('button', { name: 'Restore', exact: true }).click()
    await expect(page.getByText(/^Restored/)).toBeVisible()
    await screen(page, 'Routines')
  }
  await load()
  const proposal = region(page, 'Waiting for your approval').getByRole('listitem', { name: 'Test juggling' })
  await proposal.getByRole('button', { name: 'Approve' }).click()
  await expect(page.locator('.routine', { hasText: 'Test juggling' })).toHaveCount(1)
  await load()
  await expect(page.locator('.routine', { hasText: 'Test juggling' })).toHaveCount(1)
  await expect(proposal).toHaveCount(0)
})

test('how much each week shows every routine once, and fills only with what you did', async ({ page }) => {
  const at = '2027-01-13'
  await page.clock.setFixedTime(`${at}T10:00:00+01:00`) // a Wednesday
  const base = { note: '', weekdays: [3], everyWeeks: 1, everyDays: null, monthWeek: null, start: '08:00', latest: null, minutes: 45, startsOn: '2027-01-01', endsOn: null, modes: ['work', 'school', 'vacation'], variants: {}, commitment: 'flexible', placeId: null, annualGoalIds: [], goalId: null, priority: 'normal', remindMinutes: null, tracking: 'simple', exercise: null, workout: null, proposed: false, pauses: [], archivedOn: null, seriesId: null }
  const id = (n: number) => `7b1f5a52-000${n}-4000-8000-000000000001`
  await page.addInitScript((data) => { for (const [name, value] of Object.entries(data)) if (!localStorage.getItem(`life-os-demo:${name}:v1`)) localStorage.setItem(`life-os-demo:${name}:v1`, JSON.stringify(value)) }, {
    activities: [], annualGoals: [], modes: {}, books: [], readingSessions: [], daySettings: null,
    goals: [{ id: id(9), title: 'Danish', category: 'learning', weeklyMinutes: 60, sessions: null, sessionMinutes: 30, startsOn: '2027-01-01', endsOn: null, modes: ['work', 'school', 'vacation'], annualGoalIds: [] }],
    routines: [
      { ...base, id: id(1), title: 'Swim', category: 'movement' }, { ...base, id: id(2), title: 'Essay', category: 'learning', weekdays: [4] },
      { ...base, id: id(3), title: 'Danish', category: 'learning', goalId: id(9) }, { ...base, id: id(4), title: 'Second market', category: 'food', priority: 'low', weekdays: [6] },
    ],
  })
  await page.goto('/')
  await screen(page, 'Routines')
  const section = page.getByRole('region', { name: 'Goals of the week' })
  await expect(section.getByRole('listitem')).toHaveCount(4)
  await expect(section.getByRole('listitem', { name: 'Danish' })).toHaveCount(1) // its goal already counts it
  await expect(section.getByRole('button', { name: 'Open Swim, Wed, 0 / 1' })).toBeVisible()
  await expect(section.getByRole('button', { name: /Open Essay, Thu, 0 min of 45 min/ })).toBeVisible()
  await expect(section.getByRole('button', { name: /Second market.*optional/ })).toBeVisible()
  await page.locator('.routine', { hasText: 'Swim' }).getByRole('button', { name: 'Done' }).click()
  await expect(section.getByRole('button', { name: 'Open Swim, Wed, 1 / 1' })).toBeVisible()
  await section.getByRole('button', { name: /Open Essay/ }).click()
  await expect(page.getByRole('dialog').getByLabel('What', { exact: true })).toHaveValue('Essay')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
