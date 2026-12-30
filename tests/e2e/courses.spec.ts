import { expect, test, type Page } from '@playwright/test'
import { screen } from './screen'

// Everything here is invented: someone who learns ceramics in the lunch break of every Wednesday.
const id = (n: number) => `6c1f5a52-00${String(n).padStart(2, '0')}-4000-8000-000000000001`
const milestone = (n: number, title: string, more = {}) => ({ id: id(n), title, doneOn: null, targetOn: null, isOfficial: false, note: '', group: '', rule: null, byItself: false, history: [], ...more })
const course = (startOn: string) => ({ kind: 'course', units: [], helps: null, next: '', startOn, startedOn: null, pausedOn: null, sessions: 3, goalId: null })
const base = { note: '', everyWeeks: 1, everyDays: null, monthWeek: null, latest: null, startsOn: '2027-01-04', endsOn: null, modes: ['work'], variants: {}, commitment: 'flexible', placeId: null, goalId: null, priority: 'normal', remindMinutes: null, exercise: null, workout: null, proposed: false, pauses: [], archivedOn: null, seriesId: null }

async function start(page: Page, at: string) {
  await page.clock.setFixedTime(`${at}T10:00:00+01:00`)
  await page.addInitScript((data) => { for (const [name, value] of Object.entries(data)) if (!localStorage.getItem(`life-os-demo:${name}:v1`)) localStorage.setItem(`life-os-demo:${name}:v1`, JSON.stringify(value)) }, {
    activities: [], modes: {}, books: [], readingSessions: [], goals: [], daySettings: { weeks: [{ from: '2027-01-01', days: ['work', 'work', 'work', 'work', 'work', null, null] }], workStart: '08:00', workEnd: '16:00', workCommute: 0, schoolCommute: 0, classBreak: 15, mealStart: '12:00', mealEnd: '13:00', places: [] },
    annualGoals: [{ id: id(1), title: 'Open a studio', category: 'work', note: '', year: 2027, measure: 'milestones', target: null, images: [], position: 0, achievedOn: null, milestones: [
      milestone(2, 'Show the first pots'), milestone(3, 'Glazes', { targetOn: '2027-01-29', course: course('2027-01-06') }), milestone(4, 'Kilns', { targetOn: '2027-02-26', course: course('2027-02-03') }),
    ] }],
    routines: [{ ...base, id: id(5), title: 'Lunch lesson', category: 'learning', weekdays: [3], start: '12:00', minutes: 60, annualGoalIds: [id(1)], tracking: 'course' }, { ...base, id: id(6), title: 'Make pots', category: 'work', weekdays: [4], start: '18:00', minutes: 60, annualGoalIds: [id(1)], tracking: 'simple' }],
  })
  await page.goto('/')
}
const flag = (page: Page, name: RegExp) => page.locator('.week-top').getByRole('button', { name })
const sheet = (page: Page) => page.getByRole('dialog').last()

test('a course begins with its session, is chosen from the calendar, and only you complete it', async ({ page }) => {
  await start(page, '2027-01-06')
  await screen(page, 'Calendar')
  await expect(flag(page, /^Start a course: Glazes/)).toHaveCount(1)
  await expect(page.getByRole('button', { name: /Lunch lesson/ })).toHaveCount(1) // the first day adds no other hour
  await flag(page, /^Start a course: Glazes/).click()
  await expect(sheet(page)).toContainText('It begins with the session of Wednesday 6 January, and takes no other hour.')
  await sheet(page).getByLabel('Course or unit').fill('Glazes from ash')
  await sheet(page).getByLabel('Link (optional)').fill('https://example.com/ash')
  await sheet(page).getByRole('button', { name: 'Add another link' }).click()
  await sheet(page).getByLabel('Course or unit 2').fill('Kiln safety')
  await sheet(page).getByLabel('Link 2 (optional)').fill('https://example.com/safety')
  await sheet(page).getByLabel('Milestone it prepares').selectOption('Show the first pots')
  await sheet(page).getByLabel(/Skill it builds/).fill('Glazing')
  await sheet(page).getByLabel(/Next lesson/).fill('Weigh the ash')
  await sheet(page).getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.getByRole('button', { name: /Lunch lesson/ }).click()
  await expect(sheet(page).getByRole('link', { name: 'Glazes from ash' })).toHaveAttribute('href', 'https://example.com/ash')
  await expect(sheet(page).getByRole('link', { name: 'Kiln safety' })).toBeVisible()
  await expect(sheet(page)).toContainText('Next: Weigh the ash')
  await expect(sheet(page)).toContainText('It prepares: Show the first pots')
  await expect(sheet(page)).not.toContainText('During') // the lunch break is yours
  await sheet(page).getByRole('button', { name: 'Done', exact: true }).click()
  await sheet(page).getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('button', { name: /^Started a course: Glazes/ })).toHaveCount(1)

  await screen(page, 'Routines')
  const card = page.locator('.routine', { hasText: 'Lunch lesson' })
  await expect(card).toContainText('In progress, 1 of 3 sessions done')
  await expect(card.getByRole('link', { name: 'Glazes from ash' })).toBeVisible()

  await screen(page, 'Goals')
  await page.getByRole('listitem', { name: 'Open a studio' }).getByRole('button').click()
  const courses = page.locator('.goal-panel').getByRole('region', { name: 'Courses' })
  await courses.getByRole('listitem', { name: 'Kilns' }).getByRole('button').click()
  await sheet(page).getByRole('button', { name: 'Start it today' }).click()
  await expect(sheet(page).getByRole('alert')).toContainText('“Glazes” is still open')
  await sheet(page).getByRole('button', { name: 'Cancel' }).click()
  await courses.getByRole('listitem', { name: 'Glazes' }).getByRole('button').click()
  await sheet(page).getByRole('checkbox', { name: /I completed “Kiln safety”/ }).check({ force: true })
  await sheet(page).getByRole('button', { name: 'Project', exact: true }).click()
  await sheet(page).getByRole('button', { name: 'Save' }).click()
  await expect(courses.getByRole('listitem', { name: 'Glazes' })).toContainText('Glazing')
  await expect(page.locator('.goal-panel')).toContainText('0 of 3 milestones') // one course less is not the end of it
  await courses.getByRole('listitem', { name: 'Glazes' }).getByRole('button').click()
  await sheet(page).getByLabel(/What shows that you completed it/).fill('Six test tiles')
  await sheet(page).getByRole('button', { name: 'I completed it' }).click()
  await sheet(page).getByRole('button', { name: 'Completed today?' }).click()
  await expect(page.locator('.goal-panel')).toContainText('1 of 3 milestones')
  await expect(courses.getByRole('listitem').first()).toHaveAttribute('aria-label', 'Kilns') // the next one, in its own month
  await page.reload()
  await screen(page, 'Calendar')
  await expect(page.getByRole('button', { name: /^Completed a project: Glazes/ })).toHaveCount(1)
})

test('a missed lesson brings an optional one, a pause empties the plan, and nothing piles up', async ({ page }) => {
  await start(page, '2027-01-25')
  await screen(page, 'Calendar')
  await expect(page.getByRole('button', { name: /Lunch lesson/ })).toHaveCount(1)
  await page.getByRole('button', { name: /Lunch lesson/ }).click()
  await expect(sheet(page)).toContainText(/Glazes/)
  await sheet(page).getByRole('button', { name: 'Close' }).click()
  await screen(page, 'Goals')
  await page.getByRole('listitem', { name: 'Open a studio' }).getByRole('button').click()
  const glazes = page.locator('.goal-panel').getByRole('region', { name: 'Courses' }).getByRole('listitem', { name: 'Glazes' })
  await glazes.getByRole('button').click()
  await sheet(page).getByRole('button', { name: 'Start it today' }).click()
  await sheet(page).getByRole('button', { name: 'Pause' }).click()
  await expect(sheet(page)).toContainText('Nothing piles up while it waits')
  await sheet(page).getByRole('button', { name: 'Cancel' }).click()
  await page.locator('.goal-panel').getByRole('button', { name: 'Close' }).click()
  await screen(page, 'Calendar')
  await expect(page.getByRole('button', { name: /Lunch lesson/ })).toHaveCount(0)
})

test('a milestone says what it has in the calendar, and its session says what it is for', async ({ page }) => {
  await start(page, '2027-01-06')
  await screen(page, 'Goals')
  await page.getByRole('listitem', { name: 'Open a studio' }).getByRole('button').click()
  const step = page.locator('.goal-panel').getByRole('listitem', { name: 'Show the first pots' })
  await expect(step).toContainText('Not in your calendar yet')
  await step.getByRole('button').click()
  await sheet(page).getByRole('button', { name: 'Change the milestone' }).click()
  await sheet(page).getByRole('checkbox', { name: 'Make pots' }).check({ force: true })
  await sheet(page).getByLabel('Target date (optional)').fill('2027-01-08')
  await sheet(page).getByRole('button', { name: 'Save', exact: true }).click()
  await expect(step).toContainText('In your calendar: Make pots, Thu 7 Jan')
  await page.locator('.goal-panel').getByRole('button', { name: 'Close' }).click()
  await screen(page, 'Calendar')
  await page.getByRole('button', { name: /Make pots/ }).click()
  await expect(sheet(page)).toContainText('Show the first pots, by 8 January')
  await sheet(page).getByRole('button', { name: 'Done', exact: true }).click()
  await sheet(page).getByRole('button', { name: 'Close' }).click()
  await flag(page, /^Milestone: Show the first pots/).click()
  await expect(sheet(page)).toContainText('You work on it in Make pots. Doing those sessions does not reach it')
})
