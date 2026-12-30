import { expect, test, type Page } from '@playwright/test'
import { screen } from './screen'

/** Invented: a week of work with a journey of half an hour, one routine of reading, and an empty shelf. */
const routine = { id: '7b1f5a52-1111-4000-8000-000000000001', title: 'Evening pages', category: 'learning', note: '', weekdays: [1, 2, 3, 4, 5, 6, 7], start: '21:00', minutes: 20, startsOn: '2027-01-01', endsOn: null, modes: ['work', 'school', 'vacation'] }
async function open(page: Page, more: Record<string, unknown> = {}) {
  await page.clock.setFixedTime('2027-01-13T10:00:00+01:00') // a Wednesday
  await page.addInitScript((data) => {
    if (sessionStorage.getItem('ready')) return
    sessionStorage.setItem('ready', 'yes')
    for (const [name, value] of Object.entries(data)) localStorage.setItem(`life-os-demo:${name}:v1`, JSON.stringify(value))
  }, {
    activities: [], routines: [routine], goals: [], annualGoals: [], modes: {}, books: [], readingSessions: [], readingSettings: null,
    daySettings: { weeks: [{ from: '2027-01-01', days: ['work', 'work', 'work', 'work', 'work', null, null] }], workStart: '09:00', workEnd: '17:00', workCommute: 30, schoolCommute: 0, classBreak: 15, mealStart: null, mealEnd: null, places: [] }, ...more,
  })
  await page.goto('/')
  await screen(page, 'Reading')
}
const stored = (page: Page, name: string) => page.evaluate((n) => JSON.parse(localStorage.getItem(`life-os-demo:${n}:v1`)!) as Record<string, unknown>[], name)
const openBook = (page: Page, name: string) => page.getByRole('listitem', { name, exact: true })
async function add(page: Page, title: string, pages: string, shelf = 'Reading', more: () => Promise<unknown> = async () => {}) {
  await page.getByRole('button', { name: 'Add book' }).click()
  await page.getByLabel('Title').fill(title)
  if (pages) await page.getByLabel('Pages in your edition').fill(pages)
  await page.getByLabel('Shelf').selectOption(shelf)
  await more()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
async function log(page: Page, title: string, to: string, minutes: string) {
  await openBook(page, title).getByRole('button', { name: 'Log reading' }).click()
  await page.getByLabel('To page').fill(to)
  if (minutes) await page.getByLabel('Minutes (optional)').fill(minutes)
}
const send = async (page: Page) => { await page.getByRole('button', { name: 'Log it' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0) }

test('from an empty shelf to a forecast, and to the finished shelf', async ({ page }) => {
  await open(page)
  await expect(page.getByText('Your shelf is empty')).toBeVisible()
  await add(page, 'The lighthouse letters', '')
  const book = openBook(page, 'The lighthouse letters')
  await expect(book).toContainText('Add how many pages your edition has')
  await page.getByRole('button', { name: 'Open The lighthouse letters' }).click()
  await page.getByRole('button', { name: 'Edit book' }).click()
  await page.getByLabel('Pages in your edition').fill('200')
  await page.getByLabel('Estimated finish').fill('2027-01-20')
  await expect(page.getByLabel('Halfway')).toHaveValue('2027-01-17') // the middle, which you can change
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(book).toContainText('Log one session with its time')

  await log(page, 'The lighthouse letters', '20', '30')
  await send(page)
  await expect(book).toContainText('Page 20 of 200')
  await expect(book).toContainText('Say how much time you have to read') // nobody said how much of the journeys can be read

  await page.getByRole('button', { name: 'Correct speed and time' }).click()
  await page.getByLabel(/^Work: minutes/).fill('30')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Travel to work')).toBeVisible()
  // 180 pages are 270 minutes. Today has 30 left of its hour, then an hour each day of work.
  await expect(book).toContainText('Around 19 January, a first guess')
  await page.getByRole('button', { name: 'Open The lighthouse letters' }).click()
  await expect(page.getByRole('dialog')).toContainText('In time for 20 January')
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await stored(page, 'activities')).toEqual([]) // no event was made for it

  await log(page, 'The lighthouse letters', '200', '200')
  await expect(page.getByLabel('I finished the book')).toBeChecked()
  await send(page)
  await expect(page.getByRole('heading', { name: 'Completed' })).toBeVisible()
  await expect(book).toHaveCount(0)
  expect(await stored(page, 'books')).toMatchObject([{ status: 'finished', finishedOn: '2027-01-13' }])
  await page.reload()
  await screen(page, 'Reading')
  await page.getByRole('button', { name: /^The lighthouse letters/ }).click()
  await expect(page.getByRole('dialog')).toContainText('20 to 200')
})

test('driving gives no reading time, and a speed can be corrected by hand', async ({ page }) => {
  await open(page)
  await add(page, 'Snow and salt', '100')
  await page.getByRole('button', { name: 'Correct speed and time' }).click()
  await page.getByLabel('I drive or ride').check()
  await page.getByLabel('Spanish').first().fill('50')
  await page.getByLabel('Wed').fill('40')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Travel to work')).toHaveCount(0)
  await expect(page.getByText('50 pages an hour')).toBeVisible()
  await expect(openBook(page, 'Snow and salt')).toContainText('Around 27 January') // 120 minutes, on three Wednesdays
})

test('a reading routine is done once, with the time of everything logged for it', async ({ page }) => {
  await open(page)
  await add(page, 'Snow and salt', '100')
  await page.getByRole('button', { name: 'Correct speed and time' }).click()
  await page.getByLabel('Your reading routine').selectOption('Evening pages')
  await page.getByRole('button', { name: 'Save' }).click()
  for (const [to, minutes] of [['10', '15'], ['25', '20']] as const) {
    await log(page, 'Snow and salt', to, minutes)
    await expect(page.getByLabel('Count it for “Evening pages” that day')).toBeChecked()
    await send(page)
  }
  expect(await stored(page, 'activities')).toMatchObject([{ status: 'completed', actualMinutes: 35, plannedDate: '2027-01-13' }])
  // Without a time the bookmark moves, and the speed stays.
  await log(page, 'Snow and salt', '60', '')
  await page.getByLabel('Count it for').uncheck()
  await send(page)
  await expect(openBook(page, 'Snow and salt')).toContainText('Page 60 of 100')
  await expect(page.getByText('43 pages an hour')).toBeVisible()
})

test('the queue changes order, and a paused book keeps its place', async ({ page }) => {
  await open(page)
  for (const title of ['First', 'Second']) await add(page, title, '100', 'Want to read')
  const shelf = page.locator('section', { has: page.getByRole('heading', { name: 'Up next' }) }).getByRole('listitem')
  await expect(shelf).toContainText(['First', 'Second'])
  await shelf.filter({ hasText: 'Second' }).getByRole('button').click()
  await page.getByRole('button', { name: 'Earlier' }).click()
  await expect(page.getByRole('dialog')).toContainText('Number 1 in your queue')
  await page.getByRole('button', { name: 'Start reading' }).click()
  await expect(page.getByRole('dialog')).toContainText('Page 0 of 100')
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await log(page, 'Second', '30', '30')
  await send(page)
  await page.getByRole('button', { name: 'Open Second' }).click()
  await page.getByRole('button', { name: 'Pause' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible()
  await expect(page.getByText('Page 30 of 100')).toBeVisible()
})

test('a finished book reaches a milestone of the year, with its reason', async ({ page }) => {
  await open(page, {
    annualGoals: [{ id: '7b1f5a52-2222-4000-8000-000000000001', title: 'Read more', category: 'learning', note: '', year: 2027, measure: 'milestones', target: null, achievedOn: null, images: [], position: 0, milestones: [{ id: '7b1f5a52-3333-4000-8000-000000000001', title: 'One in French', doneOn: null, group: '', rule: { kind: 'books', count: 1, languages: ['fr'] }, byItself: true, history: [] }] }],
  })
  await add(page, 'Snow and salt', '100', 'Completed', () => page.getByLabel('Finished (optional)').fill('2027-01-08'))
  await screen(page, 'Goals')
  await page.getByRole('button', { name: /Read more/ }).first().click()
  await expect(page.getByText('0 of 1 book')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await screen(page, 'Reading')
  await add(page, 'Deux tasses', '100', 'Completed', async () => { await page.getByLabel('Language').selectOption('French'); await page.getByLabel('Finished (optional)').fill('2027-01-09') })
  await page.getByText('Milestone reached: One in French').waitFor() // from Reading, without opening Goals first
  await page.getByRole('button', { name: 'See it' }).click()
  await expect(page.locator('.goal-panel')).toContainText('1 of 1 milestones')
  await page.locator('.goal-panel').getByRole('listitem', { name: 'One in French' }).getByRole('button').click()
  await expect(page.getByText(/1 finished book\. The last one was Deux tasses on 9 January 2027/).first()).toBeVisible()
})

test('a plan of books shows once in the calendar, opens the book, and follows its order', async ({ page }) => {
  await open(page)
  const dates = (half: string, end: string) => async () => { await page.getByLabel('Estimated finish').fill(end); await page.getByLabel('Halfway').fill(half) }
  await add(page, 'Snow and salt', '100', 'Want to read', dates('2027-01-15', '2027-01-29'))
  await add(page, 'Deux tasses', '200', 'Want to read', dates('2027-02-12', '2027-02-26'))
  await add(page, 'Someday', '', 'Want to read')
  const halves = async () => (await stored(page, 'books')).map((b) => [b.title, b.halfOn, b.targetOn])
  expect(await halves()).toEqual([['Snow and salt', '2027-01-15', '2027-01-29'], ['Deux tasses', '2027-02-12', '2027-02-26'], ['Someday', null, null]])

  await screen(page, 'Calendar')
  await page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name: 'Week' }).click()
  const checkpoint = page.getByRole('button', { name: /^50% checkpoint: Snow and salt, an estimate/ })
  await expect(checkpoint).toHaveCount(1)
  await page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name: 'Month' }).click()
  await expect(page.locator('.month .deadline')).toHaveCount(2) // only the first book has days in January
  await page.getByRole('button', { name: /29 January/ }).click()
  await page.getByRole('button', { name: /Finish: Snow and salt/ }).last().click()
  await expect(page.getByRole('dialog')).toContainText('Number 1 in your queue')
  await expect(page.getByRole('heading', { name: 'Reading', exact: true })).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Later' }).click()
  await expect(page.getByRole('dialog')).toContainText('Number 2 in your queue')
  expect(await halves()).toEqual([['Snow and salt', '2027-02-12', '2027-02-26'], ['Deux tasses', '2027-01-15', '2027-01-29'], ['Someday', null, null]])
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await screen(page, 'Calendar')
  await expect(page.locator('.month .deadline')).toHaveCount(2)
  await expect(page.locator('.month .deadline').first()).toContainText('Deux tasses')
  expect(await stored(page, 'activities')).toEqual([]) // no event, no hours and no reading
  expect(await stored(page, 'readingSessions')).toEqual([])
})

test('a rating and a review stay and can change, and a book you leave lets its days go', async ({ page }) => {
  await open(page)
  await add(page, 'Snow and salt', '100', 'Completed', async () => { await page.getByRole('button', { name: '4 of 5 stars' }).click(); await page.getByLabel('Review').fill('Cold and kind.') })
  await add(page, 'Deux tasses', '200', 'Reading', async () => { await page.getByLabel('Estimated finish').fill('2027-01-29') })
  await page.reload()
  await screen(page, 'Reading')
  await page.getByRole('button', { name: /^Snow and salt/ }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toContainText('Cold and kind.')
  await expect(sheet.getByRole('button', { name: '4 of 5 stars' })).toHaveAttribute('aria-pressed', 'true')
  await sheet.getByRole('button', { name: '5 of 5 stars' }).click()
  await expect(sheet.getByText('5 of 5')).toBeVisible()
  await sheet.getByRole('button', { name: 'Edit your review' }).click()
  await page.getByRole('textbox', { name: 'Review' }).fill('Cold, kind and short.')
  await page.getByLabel('Notes').fill('Lend it.')
  await page.getByRole('button', { name: 'Save review' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  expect(await stored(page, 'books')).toMatchObject([{ rating: 5, review: 'Cold, kind and short.', note: 'Lend it.', status: 'finished', finishedOn: null }, { rating: null }])

  await page.getByRole('button', { name: 'Open Deux tasses' }).click()
  await page.getByRole('button', { name: 'I will not finish it' }).click()
  await expect(page.getByRole('dialog')).toContainText('Did not finish')
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Did not finish' })).toBeVisible()
  await screen(page, 'Calendar')
  await page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name: 'Month' }).click()
  await expect(page.locator('.month .cell').first()).toBeVisible()
  await expect(page.locator('.month .deadline')).toHaveCount(0)
})

const close = async (page: Page) => { await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0) }
const GOAL = (rule: object, title: string) => ({ annualGoals: [{ id: '7b1f5a52-2222-4000-8000-000000000001', title: 'Read more', category: 'learning', note: '', year: 2027, measure: 'milestones', target: null, achievedOn: null, images: [], position: 0, milestones: [{ id: '7b1f5a52-3333-4000-8000-000000000001', title, doneOn: null, targetOn: null, isOfficial: false, note: '', group: '', rule, byItself: true, history: [], via: [], course: null }] }] })

test('a finished book opens again when what ended it was a mistake', async ({ page }) => {
  await open(page, GOAL({ kind: 'books', count: 1, languages: [] }, 'One book'))
  await add(page, 'Snow and salt', '100')
  await log(page, 'Snow and salt', '100', '60')
  await send(page)
  await expect(page.getByText('Milestone reached: One book')).toBeVisible()
  const finished = page.getByRole('button', { name: /^Snow and salt/ })
  // Corrected: it was page 10.
  await finished.click()
  await page.getByRole('button', { name: /0 to 100/ }).click()
  await page.getByLabel('To page').fill('10')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(openBook(page, 'Snow and salt')).toContainText('Page 10 of 100')
  expect(await stored(page, 'books')).toMatchObject([{ status: 'reading', finishedOn: null }])
  await screen(page, 'Goals')
  await page.getByRole('button', { name: /Read more/ }).first().click()
  await expect(page.locator('.goal-panel').getByRole('listitem', { name: 'One book' })).toContainText('What proved it has changed')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // Finished by hand takes two taps, and can be taken back.
  await screen(page, 'Reading')
  await page.getByRole('button', { name: 'Open Snow and salt' }).click()
  await page.getByRole('button', { name: 'I finished it' }).click()
  expect(await stored(page, 'books')).toMatchObject([{ status: 'reading' }])
  await page.getByRole('button', { name: 'Finished today?' }).click()
  await expect(page.getByRole('dialog')).toContainText('Completed on 13 January')
  await page.getByRole('button', { name: 'Go on reading' }).click()
  await expect(page.getByRole('dialog')).toContainText('Page 10 of 100')
  expect(await stored(page, 'books')).toMatchObject([{ status: 'reading', finishedOn: null }])
  await close(page)
  // Deleted: the session that ends it goes, and the one before it stays.
  await log(page, 'Snow and salt', '100', '')
  await send(page)
  await finished.click()
  await page.getByRole('button', { name: /10 to 100/ }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Delete for good?' }).click()
  await expect(openBook(page, 'Snow and salt')).toContainText('Page 10 of 100')
  expect(await stored(page, 'readingSessions')).toHaveLength(1)
})

test('deleting what you read opens its routine again', async ({ page }) => {
  await open(page, { readingSettings: { speeds: {}, windows: {}, homeMinutes: [0, 0, 0, 0, 0, 0, 0], genres: [], languages: [], routineId: routine.id } })
  await add(page, 'Snow and salt', '100')
  for (const [to, minutes] of [['10', '15'], ['25', '20']] as const) { await log(page, 'Snow and salt', to, minutes); await send(page) }
  const erase = async (name: RegExp) => {
    await page.getByRole('button', { name: 'Open Snow and salt' }).click()
    await page.getByRole('button', { name }).click()
    await page.getByRole('button', { name: 'Delete' }).click()
    await page.getByRole('button', { name: 'Delete for good?' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await erase(/0 to 10/)
  expect(await stored(page, 'activities')).toMatchObject([{ status: 'completed', actualMinutes: 20 }])
  await erase(/10 to 25/)
  expect(await stored(page, 'activities')).toMatchObject([{ status: 'open', actualMinutes: null }])
  // The same when the whole book goes.
  await log(page, 'Snow and salt', '30', '40')
  await send(page)
  expect(await stored(page, 'activities')).toMatchObject([{ status: 'completed', actualMinutes: 40 }])
  await page.getByRole('button', { name: 'Open Snow and salt' }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Delete it and its sessions?' }).click()
  await expect(page.getByText('Your shelf is empty')).toBeVisible()
  expect(await stored(page, 'activities')).toMatchObject([{ status: 'open', actualMinutes: null }])
})

test('the same book is asked about once, and can still be there twice', async ({ page }) => {
  await open(page)
  await add(page, 'Snow and salt', '100', 'Completed')
  await page.getByRole('button', { name: 'Add book' }).click()
  await page.getByLabel('Title').fill('snow and salt ')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('alert')).toContainText('You already have Snow and salt, in Completed')
  expect(await stored(page, 'books')).toHaveLength(1)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await stored(page, 'books')).toHaveLength(2)
  // Another change to one of them asks nothing.
  await page.getByRole('button', { name: /^snow and salt/ }).first().click()
  await page.getByRole('button', { name: 'Edit book' }).click()
  await page.getByLabel('Notes').fill('Second time.')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('the days follow what you read, without a time to read and without minutes', async ({ page }) => {
  const own = (n: number, title: string, more: object) => ({ id: `7b1f5a52-4444-4000-8000-00000000000${n}`, title, author: '', language: 'en', genre: '', unit: 'pages', total: 300, startAt: 0, status: 'reading', startedOn: '2027-01-02', halfOn: '2027-01-08', targetOn: '2027-02-20', finishedOn: null, rating: null, level: null, review: '', note: '', photoId: null, position: n, ...more })
  const session = (n: number, book: number, date: string, fromAt: number, toAt: number) => ({ id: `7b1f5a52-5555-4000-8000-00000000000${n}`, bookId: `7b1f5a52-4444-4000-8000-00000000000${book}`, date, fromAt, toAt, minutes: null, activityId: null, recordedAt: `${date}T20:00:00Z` })
  await open(page, {
    books: [own(1, 'Snow and salt', {}), own(2, 'Deux tasses', { total: null })],
    readingSessions: [session(1, 1, '2027-01-02', 0, 90), session(2, 1, '2027-01-06', 90, 180), session(3, 1, '2027-01-12', 180, 270), session(4, 2, '2027-01-05', 0, 180)],
  })
  await expect(openBook(page, 'Snow and salt')).toContainText('30 pages left.')
  await expect(openBook(page, 'Snow and salt')).toContainText('The end around 15 January. This follows your sessions.')
  await expect(openBook(page, 'Deux tasses')).not.toContainText('Halfway') // its middle is unknown, and that day has passed
  await expect(openBook(page, 'Deux tasses')).toContainText('The end around 20 February') // the other one is not its business
  await expect(page.getByText('six months')).toHaveCount(0)
  await screen(page, 'Calendar')
  await page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name: 'Week' }).click()
  await expect(page.getByRole('button', { name: /^Estimated finish: Snow and salt, forecast from your sessions/ })).toHaveCount(1)
})
