import { describe, expect, it } from 'vitest'
import { createAnnualGoal } from '../../src/domain/annualGoal'
import { addDays, datesBetween } from '../../src/domain/dates'
import { createMilestone, evidenceOf } from '../../src/domain/milestone'
import { createBook, editBook, forecasts, logReading, moveInQueue, NO_READING_SETTINGS, type Book, type BookInput, type ReadingSession } from '../../src/domain/reading'
import { estimatesOf, halfReachedOn, middleTo, paceOf, planOf, readingDates, replan } from '../../src/domain/readingPlan'

const NEW_YEAR = '2027-01-01'
const add = (books: Book[], title: string, halfOn: string | null, targetOn: string | null, more: Partial<BookInput> = {}) => {
  books.push(createBook({ title, author: '', language: 'en', genre: '', unit: 'pages', total: 300, startAt: 0, status: 'want', startedOn: null, halfOn, targetOn, finishedOn: null, rating: null, level: null, review: '', note: '', photoId: null, ...more }, books))
}
/** Four invented books: two weeks for each half, then three. The last one has no day. */
function shelf() {
  const books: Book[] = []
  add(books, 'A', '2027-01-15', '2027-01-29')
  add(books, 'B', '2027-02-12', '2027-02-26')
  add(books, 'C', '2027-03-19', '2027-04-09')
  add(books, 'Someday', null, null)
  return books
}
const named = (books: Book[], title: string) => books.find((b) => b.title === title)!
const read = (b: Book, date: string, fromAt: number, toAt: number, minutes: number | null = null, isFinished = false) => logReading(b, { date, fromAt, toAt, minutes }, isFinished, `${date}T20:00:00Z`, date)
const put = (books: Book[], changed: Book[]) => books.map((b) => changed.find((c) => c.id === b.id) ?? b)
const daysOf = (books: Book[], sessions: ReadingSession[], today: string) => planOf({ books, sessions }, today).map((e) => `${e.book.title} ${e.half?.slice(5)} ${e.finish.slice(5)}`)

describe('the plan', () => {
  it('has two days for each planned book, and none for the others', () => {
    const books = shelf()
    const dates = readingDates({ books, sessions: [] }, planOf({ books, sessions: [] }, NEW_YEAR))
    expect(dates.map((d) => `${d.book.title} ${d.kind} ${d.date}`)).toEqual(['A half 2027-01-15', 'A finish 2027-01-29', 'B half 2027-02-12', 'B finish 2027-02-26', 'C half 2027-03-19', 'C finish 2027-04-09'])
    expect(new Set(dates.map((d) => d.id)).size).toBe(6)
    expect(dates.every((d) => !d.isReached && d.by === 'plan')).toBe(true)
  })
  it('refuses days that make no sense', () => {
    const [a] = shelf()
    expect(() => editBook(a!, { ...a!, targetOn: null }, [])).toThrow('estimated finish')
    expect(() => editBook(a!, { ...a!, halfOn: '2027-02-01' }, [])).toThrow('before the end')
  })
  it('takes another order, with the time of each book, and stays the same when it goes back', () => {
    const books = shelf()
    const swapped = put(books, replan({ books, sessions: [] }, moveInQueue(books, named(books, 'C').id, -1), NEW_YEAR))
    // C needs three weeks for each half, B two. The three together end on the same day as before.
    expect(daysOf(swapped, [], NEW_YEAR)).toEqual(['A 01-15 01-29', 'C 02-19 03-12', 'B 03-26 04-09'])
    const again = put(swapped, replan({ books: swapped, sessions: [] }, moveInQueue(swapped, named(swapped, 'C').id, 1), NEW_YEAR))
    expect(daysOf(again, [], NEW_YEAR)).toEqual(daysOf(books, [], NEW_YEAR))
  })
  it('leaves the plan alone when a book without a day moves', () => {
    const books = shelf()
    expect(daysOf(put(books, replan({ books, sessions: [] }, moveInQueue(books, named(books, 'Someday').id, -1), NEW_YEAR)), [], NEW_YEAR)).toEqual(daysOf(books, [], NEW_YEAR))
  })
  it('closes a book that ends early, and brings the next ones forward', () => {
    const books = shelf()
    const { book, session } = read(named(books, 'A'), '2027-01-22', 0, 300, null, true)
    const after = put(books, replan({ books, sessions: [] }, [book], '2027-01-22'))
    expect(daysOf(after, [session], '2027-01-22')).toEqual(['B 02-05 02-19', 'C 03-12 04-02'])
    const own = readingDates({ books: after, sessions: [session] }, planOf({ books: after, sessions: [session] }, '2027-01-22')).filter((d) => d.book.title === 'A')
    expect(own.map((d) => [d.kind, d.date, d.isReached])).toEqual([['half', '2027-01-22', true], ['finish', '2027-01-22', true]])
  })
  it('moves on when a day passes, never says late, and keeps the rest in order', () => {
    const books = shelf()
    expect(daysOf(books, [], '2027-01-15')).toEqual(daysOf(books, [], NEW_YEAR)) // that same day is still in time
    expect(daysOf(books, [], '2027-01-20')).toEqual(['A 02-03 02-17', 'B 03-03 03-17', 'C 04-07 04-28'])
    const { book, session } = read(named(books, 'A'), '2027-01-19', 0, 75)
    expect(daysOf(put(books, [book]), [session], '2027-01-20')[0]).toBe('A 01-27 02-10') // half of the way to the middle
    for (const day of datesBetween(NEW_YEAR, '2027-06-30')) for (const e of planOf({ books, sessions: [] }, day)) expect(e.half! >= day && e.finish > e.half!).toBe(true)
  })
  it('writes the days that you see, so a delay is never counted twice', () => {
    const books = shelf()
    const seen = daysOf(books, [], '2027-01-20')
    const after = put(books, replan({ books, sessions: [] }, [{ ...named(books, 'B'), note: 'x' }], '2027-01-20'))
    expect(daysOf(after, [], '2027-01-20')).toEqual(seen)
    expect(replan({ books: after, sessions: [] }, [named(after, 'B')], '2027-01-20')).toHaveLength(1) // and a second time there is nothing left to move
  })
  it('moves the later books with one, unless you move only that one', () => {
    const books = shelf()
    const later = { ...named(books, 'A'), halfOn: '2027-01-22', targetOn: '2027-02-05' }
    expect(daysOf(put(books, replan({ books, sessions: [] }, [later], NEW_YEAR)), [], NEW_YEAR)).toEqual(['A 01-22 02-05', 'B 02-19 03-05', 'C 03-26 04-16'])
    expect(daysOf(put(books, replan({ books, sessions: [] }, [later], NEW_YEAR, true)), [], NEW_YEAR)).toEqual(['A 01-22 02-05', 'B 02-12 02-26', 'C 03-19 04-09'])
    expect(daysOf(put(books, replan({ books, sessions: [] }, [{ ...named(books, 'B'), halfOn: null, targetOn: null }], NEW_YEAR)), [], NEW_YEAR)).toEqual(['A 01-15 01-29', 'C 03-19 04-09'])
  })
})

describe('a book you leave', () => {
  it('has no days, is not finished, and gives its time to the next ones', () => {
    const books = shelf()
    const { book, session } = read(named(books, 'A'), '2027-01-08', 0, 40, 30)
    const after = put(books, replan({ books: put(books, [book]), sessions: [session] }, [{ ...book, status: 'dnf' }], '2027-01-08'))
    const library = { books: after, sessions: [session] }
    expect(daysOf(after, [session], '2027-01-08')).toEqual(['B 01-22 02-05', 'C 02-26 03-19'])
    expect(readingDates(library, planOf(library, '2027-01-08')).some((d) => d.book.title === 'A')).toBe(false)
    // What you read of it stays, so nothing that you reached goes back.
    const goal = createAnnualGoal({ title: 'Read', category: 'learning', note: '', year: 2027, measure: 'milestones', target: null, achievedOn: null, milestones: [createMilestone({ title: 'One' })] })
    const proof = { activities: [], routines: [], goals: [], savings: null, library }
    expect(evidenceOf(goal, { kind: 'books', count: 1, languages: [] }, proof)).toMatchObject({ metOn: null, done: 0 })
    expect(evidenceOf(goal, { kind: 'readings', count: 1 }, proof)).toMatchObject({ metOn: '2027-01-08', done: 1 })
  })
  it('one in the middle only moves the ones after it', () => {
    const books = shelf()
    expect(daysOf(put(books, replan({ books, sessions: [] }, [{ ...named(books, 'B'), status: 'dnf' }], NEW_YEAR)), [], NEW_YEAR)).toEqual(['A 01-15 01-29', 'C 02-19 03-12'])
  })
  it('a pause hides its days and moves nobody, and coming back makes room for it', () => {
    const books = shelf()
    const paused = put(books, replan({ books, sessions: [] }, [{ ...named(books, 'A'), status: 'paused' }], '2027-01-08'))
    expect(daysOf(paused, [], '2027-01-08')).toEqual(['B 02-12 02-26', 'C 03-19 04-09'])
    const back = put(paused, replan({ books: paused, sessions: [] }, [{ ...named(paused, 'A'), status: 'reading' }], '2027-02-01'))
    expect(daysOf(back, [], '2027-02-01')).toEqual(['A 02-15 03-01', 'B 03-15 03-29', 'C 04-19 05-10'])
  })
})

describe('your sessions', () => {
  const today = '2027-01-20'
  const supply = (minutes: number) => new Map(datesBetween(NEW_YEAR, addDays(today, 182)).map((d) => [d, minutes]))
  const withSessions = (books: Book[]) => {
    let book = named(books, 'A')
    const sessions = ['2027-01-04', '2027-01-08', '2027-01-12', '2027-01-16'].map((date, i) => { const s = read(book, date, i * 15, i * 15 + 15, 15); book = s.book; return s.session })
    return { library: { books: put(books, [book]), sessions }, sessions }
  }
  it('take the place of the first estimates, and move every later book', () => {
    const { library } = withSessions(shelf())
    const reading = { ...library, settings: NO_READING_SETTINGS } // a page a minute: 90 to the middle, 240 to the end
    const forecast = forecasts(reading, supply(30), 1, today)
    const estimates = estimatesOf(library, forecast, true, today)
    expect(estimates.map((e) => [e.book.title, e.half, e.finish, e.by])).toEqual([
      ['A', '2027-01-22', '2027-01-27', 'records'], ['B', '2027-02-01', '2027-02-06', 'records'], ['C', '2027-02-11', '2027-02-16', 'records'],
    ])
    expect(estimatesOf(library, forecast, false, today).map((e) => e.by)).toEqual(['records', 'plan', 'plan']) // not enough weeks yet: only the open book has a pace
    // Nothing is stored for it: the days you wrote stay on the books.
    expect(named(library.books, 'B').targetOn).toBe('2027-02-26')
  })
  it('say nothing about a language you have not read in, nor about what comes after it', () => {
    const books = shelf()
    Object.assign(named(books, 'B'), { language: 'fr' })
    const { library } = withSessions(books)
    const estimates = estimatesOf(library, forecasts({ ...library, settings: NO_READING_SETTINGS }, supply(30), 1, today), true, today)
    expect(estimates.map((e) => e.by)).toEqual(['records', 'plan', 'plan'])
    expect(estimates[1]!.finish > estimates[0]!.finish && estimates[2]!.half! > estimates[1]!.finish).toBe(true)
  })
  it('do not count time that you never said you could read', () => {
    const { library } = withSessions(shelf())
    expect(estimatesOf(library, forecasts({ ...library, settings: NO_READING_SETTINGS }, supply(0), 1, today), true, today).map((e) => e.by)).toEqual(['records', 'plan', 'plan']) // the open one goes by its own days
  })
  it('say when you were halfway, only if it was written down', () => {
    const [a] = shelf()
    const one = read(a!, '2027-01-10', 0, 140)
    const two = read(one.book, '2027-01-12', 140, 160)
    expect(halfReachedOn(two.book, [one.session, two.session])).toBe('2027-01-12')
    expect(halfReachedOn(one.book, [one.session])).toBeNull()
    expect(halfReachedOn({ ...a!, status: 'finished', finishedOn: NEW_YEAR }, [])).toBeNull()
  })
})
it('starts from the middle when you only write the end', () => {
  const books = shelf()
  expect(middleTo('2027-04-23', books, null, NEW_YEAR)).toBe('2027-04-16')
  expect(middleTo('2027-01-11', [], null, NEW_YEAR)).toBe('2027-01-06')
})

describe('without a time to read', () => {
  const log = (book: Book, pages: [string, number][]) => {
    let [own, at] = [book, 0]
    const sessions = pages.map(([date, to]) => { const s = read(own, date, at, to); own = s.book; at = to; return s.session })
    return { own, sessions }
  }
  const shown = (books: Book[], sessions: ReadingSession[], today: string) => estimatesOf({ books, sessions }, new Map(), false, today).map((e) => [e.book.title, e.half, e.finish, e.by])
  it('the open book follows the pages of its days, and the others move with it', () => {
    const books = shelf()
    const { own, sessions } = log(books[0]!, [['2027-01-02', 90], ['2027-01-06', 180], ['2027-01-10', 270]]) // 270 pages in 10 days, so 30 more take two
    const now = put(books, [own])
    expect(shown(now, sessions, '2027-01-11')).toEqual([['A', '2027-01-11', '2027-01-13', 'records'], ['B', '2027-01-27', '2027-02-10', 'plan'], ['C', '2027-03-03', '2027-03-24', 'plan']])
    expect(readingDates({ books: now, sessions }, estimatesOf({ books: now, sessions }, new Map(), false, '2027-01-11')).filter((d) => d.book.title === 'A').map((d) => [d.kind, d.date, d.isReached])).toEqual([['half', '2027-01-06', true], ['finish', '2027-01-13', false]])
    expect(named(now, 'A').targetOn).toBe('2027-01-29') // what you wrote stays
  })
  it('also when you go slower, and in percent', () => {
    const [a] = shelf()
    const { own, sessions } = log({ ...a!, unit: 'percent', total: null }, [['2027-01-01', 2], ['2027-01-05', 6], ['2027-01-10', 10]])
    expect(shown([own], sessions, '2027-01-10')).toEqual([['A', '2027-02-19', '2027-04-10', 'records']])
  })
  it('needs three days of reading over a week, a known length and an open book', () => {
    const [a] = shelf()
    const { own, sessions } = log(a!, [['2027-01-02', 30], ['2027-01-04', 60], ['2027-01-06', 90]])
    expect(paceOf(own, sessions, '2027-01-08')).toBeNull()
    expect(paceOf(own, sessions, '2027-01-09')).toBeCloseTo(90 / 300 / 8)
    expect(paceOf(own, sessions.slice(1), '2027-01-20')).toBeNull()
    expect(paceOf({ ...own, total: null }, sessions, '2027-01-09')).toBeNull()
    expect(paceOf({ ...own, status: 'paused' }, sessions, '2027-01-09')).toBeNull()
    expect(paceOf(own, sessions, '2027-03-20')).toBeNull() // long ago says nothing about now
  })
  it('says nothing about another open book, and never brings one to a day that passed', () => {
    const books = shelf()
    const { own, sessions } = log({ ...books[0]!, targetOn: '2027-03-01', halfOn: null }, [['2027-01-02', 90], ['2027-01-06', 180], ['2027-01-10', 270]])
    const now = put(books, [own, { ...named(books, 'B'), status: 'reading' }])
    expect(shown(now, sessions, '2027-01-11')).toEqual([['A', null, '2027-01-13', 'records'], ['B', '2027-02-12', '2027-02-26', 'plan'], ['C', '2027-03-19', '2027-04-09', 'plan']])
    expect(shown(put(books, [own]), sessions, '2027-01-11')[1]).toEqual(['B', '2027-01-11', '2027-01-25', 'plan']) // 47 days earlier would be last year
  })
  it('never leaves the middle of a book of unknown length on a day that passed', () => {
    const book = { ...shelf()[0]!, total: null }
    const { own, sessions } = log(book, [['2027-01-05', 180]])
    expect(shown([own], sessions, '2027-01-14')[0]![1]).toBe('2027-01-15')
    expect(shown([own], sessions, '2027-01-20')).toEqual([['A', null, '2027-01-29', 'plan']])
    expect(readingDates({ books: [own], sessions }, estimatesOf({ books: [own], sessions }, new Map(), false, '2027-01-20')).map((d) => d.kind)).toEqual(['finish'])
    expect(replan({ books: [own], sessions }, [{ ...own, note: 'x' }], '2027-01-20')).toMatchObject([{ halfOn: '2027-01-15' }]) // the day you wrote is still on the book
  })
})
