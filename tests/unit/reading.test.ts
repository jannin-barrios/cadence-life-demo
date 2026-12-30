import { describe, expect, it } from 'vitest'
import { complete, planActivity, recordFacts } from '../../src/domain/activity'
import { createAnnualGoal } from '../../src/domain/annualGoal'
import { addDays, datesBetween } from '../../src/domain/dates'
import { NO_DAY_SETTINGS, readDays, shapeOf, type DayMark } from '../../src/domain/days'
import { createMilestone, evidenceOf, type Proof } from '../../src/domain/milestone'
import { afterCorrection, chancesOn, countForRoutine, createBook, editBook, forecasts, habitOf, logReading, moveInQueue, NO_READING_SETTINGS, placeIn, readBetween, speedFor, speedIn, suggestNext, supplyOf, twinOf, uncountForRoutine, type Book, type BookInput, type Reading, type ReadingSession } from '../../src/domain/reading'

const [NOW, TODAY] = ['2027-01-11T09:00:00Z', '2027-01-11'] // a Monday
const book = (more: Partial<BookInput> = {}, books: Book[] = []) =>
  createBook({ title: 'A novel', author: '', language: 'es', genre: '', unit: 'pages', total: 300, startAt: 0, status: 'reading', startedOn: null, halfOn: null, targetOn: null, finishedOn: null, rating: null, level: null, review: '', note: '', photoId: null, ...more }, books)
const read = (b: Book, date: string, fromAt: number, toAt: number, minutes: number | null): ReadingSession => logReading(b, { date, fromAt, toAt, minutes }, false, `${date}T20:00:00Z`, TODAY).session
const reading = (books: Book[], sessions: ReadingSession[] = [], settings: Partial<Reading['settings']> = {}): Reading => ({ books, sessions, settings: { ...NO_READING_SETTINGS, ...settings } })
const every = (minutes: number, days = 180) => new Map(datesBetween(TODAY, addDays(TODAY, days)).map((d) => [d, minutes]))
const mark = (mode: DayMark['mode']): DayMark => ({ mode, countsAs: null, relaxed: true })

describe('a book and its bookmark', () => {
  it('moves with each session, and says nothing it does not know', () => {
    const b = book({ total: null, startAt: 40 })
    expect(placeIn(b, [])).toBe(40)
    const { book: open, session } = logReading({ ...b, status: 'paused' }, { date: TODAY, fromAt: 40, toAt: 62, minutes: null }, false, NOW, TODAY)
    expect(open).toMatchObject({ status: 'reading', startedOn: null, finishedOn: null }) // it was begun before, on a day nobody wrote down
    expect(placeIn(open, [session])).toBe(62)
    expect(forecasts(reading([open], [session]), every(30), 1, TODAY).get(open.id)).toMatchObject({ left: null, finishOn: null, missing: 'length' })
  })
  it('refuses what cannot be', () => {
    const b = book()
    const log = (fromAt: number, toAt: number, minutes: number | null = 30, date = TODAY) => () => logReading(b, { date, fromAt, toAt, minutes }, false, NOW, TODAY)
    expect(log(0, 301)).toThrow('has 300 pages')
    expect(log(20, 20)).toThrow('comes after')
    expect(log(0, 10, 0)).toThrow('in minutes')
    expect(log(0, 10, 30, '2027-01-12')).toThrow('not come yet')
    expect(() => editBook(b, { ...b, total: 100 }, [read(b, TODAY, 0, 120, null)])).toThrow('up to page 120')
    expect(() => editBook(b, { ...b, unit: 'percent' }, [read(b, TODAY, 0, 12, null)])).toThrow('same way')
    expect(() => book({ status: 'finished', startedOn: '2027-01-05', finishedOn: '2027-01-01' })).toThrow('before you started')
  })
  it('keeps the sessions when another edition has other pages', () => {
    const b = book()
    expect(editBook(b, { ...b, total: 412 }, [read(b, TODAY, 0, 120, null)]).total).toBe(412)
  })
})

describe('speed', () => {
  const [es, fr] = [book(), book({ language: 'fr' })]
  const sessions = [read(es, '2027-01-04', 0, 30, 30), read(es, '2027-01-05', 30, 60, 60), read(es, '2027-01-06', 60, 200, null), read(fr, '2027-01-07', 0, 10, 30)]
  it('is measured in each language, only from sessions with a time', () => {
    const r = reading([es, fr], sessions)
    expect(speedIn('es', r)).toMatchObject({ perHour: 40, sessions: 2, by: 'records' })
    expect(speedIn('fr', r)!.perHour).toBe(20)
    expect(speedIn('en', r)).toBeNull()
  })
  it('is yours to correct', () => expect(speedFor(es, reading([es], sessions, { speeds: { es: 55 } }))).toMatchObject({ perHour: 55, by: 'you' }))
  it('turns percent into pages only when the pages are known', () => {
    const [known, unknown] = [book({ unit: 'percent', total: 200 }), book({ unit: 'percent', total: null, language: 'en' })]
    const r = reading([es, known, unknown], [...sessions, read(unknown, '2027-01-08', 0, 10, 60)])
    expect(speedFor(known, r)!.perHour).toBe(20) // 40 pages of 200
    expect(speedIn('en', r)).toBeNull()
    expect(speedFor(unknown, r)!.perHour).toBe(10)
  })
})

describe('time to read', () => {
  const settings = { ...NO_DAY_SETTINGS, weeks: [{ from: '2027-01-01', days: ['work', 'school', 'work', null, null, null, null] as never }], workCommute: 30, schoolCommute: 40, places: [{ id: 'studio', name: 'Studio', minutes: 30 }] }
  const own = { ...NO_READING_SETTINGS, windows: { work: { minutes: 20, isDriving: false }, school: { minutes: 30, isDriving: false }, studio: { minutes: 25, isDriving: true } } }
  const lesson = (date: string) => planActivity({ title: 'Class', category: 'learning', note: '', plannedDate: date, plannedStart: '09:00', plannedMinutes: 120, goalId: null, commitment: 'class' })
  const [mon, tue, thu] = [TODAY, '2027-01-12', '2027-01-14']
  it('comes from the journeys of that very day', () => {
    const days = readDays({}, settings)
    expect(chancesOn(mon, days, [], own).map((c) => [c.title, c.minutes])).toEqual([['Travel to work', 20], ['Travel from work', 20]])
    expect(chancesOn(tue, days, [], own)).toEqual([]) // a school day without classes: unknown, so nothing is promised
    expect(chancesOn(tue, days, [lesson(tue)], own).map((c) => c.minutes)).toEqual([30, 30])
    expect(chancesOn(thu, days, [], own)).toEqual([]) // nobody said that it is a day of work
    expect(chancesOn(mon, readDays({ [mon]: mark('vacation') }, settings), [], own)).toEqual([])
  })
  it('never counts driving, a journey you did not decide, or more than the journey', () => {
    const days = readDays({}, settings)
    expect(chancesOn(mon, days, [], NO_READING_SETTINGS)).toMatchObject([{ minutes: 0, undecided: true }, { minutes: 0, undecided: true }])
    expect(chancesOn(mon, days, [], { ...own, windows: { work: { minutes: 90, isDriving: false } } })[0]!.minutes).toBe(30)
    expect(chancesOn(mon, days, [], { ...own, windows: { work: { minutes: 20, isDriving: true } } })[0]).toMatchObject({ minutes: 0, undecided: false })
  })
  it('leaves the day as it was, and adds the time you chose at home', () => {
    const days = readDays({}, settings)
    const before = JSON.stringify(shapeOf(mon, days, []))
    expect(supplyOf(mon, tue, days, [], { ...own, homeMinutes: [15, 10, 0, 0, 0, 0, 0] })).toEqual(new Map([[mon, 55], [tue, 10]]))
    expect(JSON.stringify(shapeOf(mon, days, []))).toBe(before)
  })
})

describe('forecast', () => {
  const at = (r: Reading, minutes: number, share = 1) => forecasts(r, every(minutes), share, TODAY)
  it('needs a speed', () => expect(at(reading([book()]), 30).get('x')).toBeUndefined())
  it('says the day, and changes when you read', () => {
    const b = book()
    const r = reading([b], [], { speeds: { es: 60 } }) // 300 minutes
    expect(at(r, 30).get(b.id)).toMatchObject({ left: 300, minutes: 300, finishOn: '2027-01-20', missing: null })
    expect(at({ ...r, sessions: [read(b, '2027-01-10', 0, 150, 120)] }, 30).get(b.id)!.finishOn).toBe('2027-01-15')
    expect(at(r, 30, 0.5).get(b.id)!.finishOn).toBe('2027-01-30') // you use half of that time
    expect(at(r, 0).get(b.id)).toMatchObject({ finishOn: null, missing: 'unsaid' })
    expect(at(reading([b]), 30).get(b.id)).toMatchObject({ minutes: null, missing: 'speed', finishOn: null })
  })
  it('shares the time between open books, and then the queue goes on', () => {
    const [a, b] = [book({ total: 60 }), book({ total: 120 })]
    const c = book({ total: 60, status: 'want' }, [a, b])
    const days = at(reading([a, b, c], [], { speeds: { es: 60 } }), 60)
    expect([a, b, c].map((x) => days.get(x.id)!.finishOn)).toEqual(['2027-01-12', '2027-01-14', '2027-01-14'])
  })
  it('says whether a date is realistic', () => {
    const verdict = (targetOn: string, others = 0) => {
      const b = book({ total: 300, targetOn })
      const r = reading([b, ...Array.from({ length: others }, () => book({ total: 300 }))], [], { speeds: { es: 60 } })
      return at(r, 30).get(b.id)!
    }
    expect(verdict('2027-01-20')).toMatchObject({ verdict: 'fits', perDay: 30, perWeek: 210 })
    expect(verdict('2027-01-20', 1).verdict).toBe('first')
    expect(verdict('2027-01-15')).toMatchObject({ verdict: 'no', perDay: 60 })
    expect(verdict('2027-01-02')).toMatchObject({ verdict: 'passed', perDay: null })
  })
  it('learns how much of the time you use, once there is enough to learn from', () => {
    const b = book()
    const supply = new Map(datesBetween('2026-12-01', TODAY).map((d) => [d, 30]))
    const some = ['2026-12-28', '2027-01-04', '2027-01-08'].map((d, i) => read(b, d, i * 20, i * 20 + 20, 70))
    expect(habitOf(some, supply, TODAY)).toBe(0.5) // 210 of 14 days with 30
    expect(habitOf(some, new Map([...supply].map(([d]) => [d, 5])), TODAY)).toBe(1) // you read more than you planned: that is not promised
    expect(habitOf(some.slice(1), supply, TODAY)).toBeNull()
  })
  it('always gives every minute once', () => {
    for (let n = 0; n < 300; n++) {
      const books = Array.from({ length: 1 + (n % 6) }, (_, i) => book({ total: 1 + ((n * 37 + i * 91) % 400), status: i % 2 ? 'want' : 'reading', targetOn: null }))
      const total = books.reduce((sum, b) => sum + b.total!, 0)
      const last = [...at(reading(books, [], { speeds: { es: 60 } }), 60).values()].map((f) => f.finishOn!).sort().at(-1)!
      expect(datesBetween(TODAY, last).length).toBe(Math.ceil(total / 60 - 1e-9))
    }
  })
})

it('counts a reading routine once, however often you log', () => {
  const b = book()
  const activity = planActivity({ title: 'Read', category: 'learning', note: '', plannedDate: TODAY, plannedStart: null, plannedMinutes: 30, goalId: null })
  const [one, two] = [read(b, TODAY, 0, 10, 15), read(b, TODAY, 10, 20, 20)]
  const once = countForRoutine(activity, [one], [], NOW)
  expect(once).toMatchObject({ id: activity.id, status: 'completed', actualMinutes: 15 })
  expect(countForRoutine(once, [one, two], [one], NOW)).toMatchObject({ actualMinutes: 35 })
  expect(countForRoutine({ ...once, actualMinutes: 50 }, [one], [], NOW).actualMinutes).toBe(50) // the time you wrote yourself
})
it('changes the order of the queue, and nothing else', () => {
  const books: Book[] = []
  for (const title of ['A', 'B', 'C']) books.push(book({ title, status: 'want' }, books))
  books.push(book({ title: 'Open' }, books))
  const changed = moveInQueue(books, books[2]!.id, -1)
  const after = books.map((b) => changed.find((c) => c.id === b.id) ?? b).filter((b) => b.status === 'want').sort((a, b) => a.position - b.position)
  expect([after.map((b) => b.title).join(''), changed.length, moveInQueue(books, books[0]!.id, -1)]).toEqual(['ACB', 2, []])
})
it('suggests by what you like and how demanding it is', () => {
  const wanted = (title: string, more: Partial<BookInput>) => book({ title, status: 'want', ...more })
  const taste = { genres: ['Sports romance'], languages: ['es', 'fr'] as ('es' | 'fr')[] }
  const books = [wanted('Hard', { language: 'fr', genre: 'Sports romance', level: 'hard' }), wanted('Easy', { language: 'fr', genre: 'Romance', level: 'easy' }), wanted('Plain', {})]
  expect(suggestNext(reading(books, [], taste))).toMatchObject({ book: { title: 'Easy' }, reasons: [expect.stringContaining('French')] })
  expect(suggestNext(reading([wanted('A', {}), wanted('B', {})]))).toBeNull()
})
it('proves milestones with finished books and days of reading only', () => {
  const goal = createAnnualGoal({ title: 'Read', category: 'learning', note: '', year: 2027, measure: 'milestones', target: null, achievedOn: null, milestones: [createMilestone({ title: 'Two' })] })
  const done = (finishedOn: string | null, language: 'es' | 'fr' = 'es') => book({ status: 'finished', finishedOn, language })
  const open = book()
  const library = { books: [done('2027-02-01'), done('2027-03-01', 'fr'), done('2026-12-30'), done(null), open], sessions: [read(open, '2027-01-04', 0, 5, null), read(open, '2027-01-04', 5, 9, 10), read(open, '2027-01-06', 9, 12, 10)] }
  const proof: Proof = { activities: [], routines: [], goals: [], savings: null, library }
  expect(evidenceOf(goal, { kind: 'books', count: 2, languages: [] }, proof)).toMatchObject({ metOn: '2027-03-01', done: 2, notes: [expect.stringContaining('no date')] })
  expect(evidenceOf(goal, { kind: 'books', count: 1, languages: ['fr'] }, proof)).toMatchObject({ metOn: '2027-03-01', done: 1 })
  expect(evidenceOf(goal, { kind: 'reading', days: 2, weeks: 1, from: '2027-01-01', to: '2027-01-31' }, proof)).toMatchObject({ metOn: '2027-01-06', done: 1 })
  expect(evidenceOf(goal, { kind: 'reading', days: 3, weeks: 1, from: '2027-01-01', to: '2027-01-31' }, proof).metOn).toBeNull()
  expect(evidenceOf(goal, { kind: 'books', count: 1, languages: [] }, { ...proof, library: null }).blocked).not.toBe('')
  expect(readBetween(library, '2027-01-04', '2027-01-10')).toMatchObject({ days: 2, sessions: 3, minutes: 20, untimed: 1, pages: 12 })
})

describe('taking back the end of a book', () => {
  const b = book({ total: 300, status: 'finished', startedOn: '2027-01-05', finishedOn: '2027-01-09' })
  const [one, two] = [read(b, '2027-01-05', 0, 200, null), read(b, '2027-01-09', 200, 300, null)]
  const after = (b: Book, sessions: ReadingSession[], before = [one, two]) => { const next = afterCorrection(b, before, sessions); return [next.status, next.finishedOn] }
  it('opens it again when the session that ended it goes, or stops before the end', () => {
    expect(after(b, [one])).toEqual(['reading', null])
    expect(after(b, [one, { ...two, toAt: 230 }])).toEqual(['reading', null])
    expect(after({ ...b, total: null }, [one])).toEqual(['reading', null])
    expect(after({ ...b, finishedOn: null }, [one])).toEqual(['reading', null])
  })
  it('leaves it finished for anything else', () => {
    expect(after(b, [two])).toEqual(['finished', '2027-01-09'])
    expect(after(b, [one, { ...two, minutes: 60 }])).toEqual(['finished', '2027-01-09'])
    expect(after({ ...b, total: null }, [one, { ...two, toAt: 290 }])).toEqual(['finished', '2027-01-09'])
    expect(after({ ...b, finishedOn: '2027-01-10' }, [], [one])).toEqual(['finished', '2027-01-10']) // you said so on another day
    expect(after({ ...b, status: 'dnf', finishedOn: null }, [one])).toEqual(['dnf', null])
  })
  it('moves the end with its session', () => expect(after(b, [one, { ...two, date: '2027-01-08' }])).toEqual(['finished', '2027-01-08']))
})

it('takes the reading back from its routine, and never what you said yourself', () => {
  const b = book()
  const plan = planActivity({ title: 'Read', category: 'learning', note: '', plannedDate: TODAY, plannedStart: null, plannedMinutes: 30, goalId: null })
  const [one, two] = [read(b, TODAY, 0, 10, 15), read(b, TODAY, 10, 20, 20)]
  const later = { ...two, recordedAt: '2027-01-11T21:00:00Z' }
  const first = countForRoutine(plan, [one], [], one.recordedAt)
  const both = countForRoutine(first, [one, later], [one], later.recordedAt)
  expect(uncountForRoutine(both, [one], [one, later])).toMatchObject({ status: 'completed', actualMinutes: 15 })
  expect(uncountForRoutine(first, [], [one])).toMatchObject({ status: 'open', actualMinutes: null, completedAt: null })
  // Whichever goes first, without any of them it is open again.
  expect(uncountForRoutine(uncountForRoutine(both, [later], [one, later]), [], [later]).status).toBe('open')
  const ticked = countForRoutine(complete(plan, NOW), [one], [], one.recordedAt)
  expect(uncountForRoutine(ticked, [], [one])).toMatchObject({ status: 'completed', actualMinutes: null })
  const own = recordFacts(first, { minutes: 50, partial: false, completedOn: TODAY, log: {} }, one.recordedAt)
  expect(uncountForRoutine(own, [], [one])).toBe(own)
})

it('knows a book that you already have', () => {
  const books = [book({ title: 'Les Étés, enfin', author: 'Ana Invented' })]
  expect(twinOf({ title: ' les etes enfin ', author: '' }, books)).toBe(books[0])
  expect(twinOf({ title: 'Les Étés, enfin', author: 'ANA INVENTED' }, books)).toBe(books[0])
  expect(twinOf({ title: 'Les Étés, enfin', author: 'Someone else' }, books)).toBeNull()
  expect(twinOf({ title: 'Les Étés', author: '' }, books)).toBeNull()
  expect(twinOf({ title: '?!', author: '' }, [book({ title: '...' })])).toBeNull()
})
