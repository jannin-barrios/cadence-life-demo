import { complete, logMinutes, reopen, type Activity } from './activity'
import { addDays, datesBetween, weekdayOf, type IsoDate } from './dates'
import { shapeOf, type Days } from './days'
import type { Stamped } from './stamp'

/**
 * Your books, what you read of them, and when you may finish.
 *  - Progress is read from the sessions, so there is one place where it is written.
 *  - Speed comes from sessions with a time, or from you. Without either it is unknown, and then there is no forecast.
 *  - Reading time comes from the journeys your days already have. It is a suggestion: no event is ever made for it.
 */
export const LANGUAGES = { es: 'Spanish', fr: 'French', en: 'English', pt: 'Portuguese', it: 'Italian', de: 'German' } as const
export type Language = keyof typeof LANGUAGES
export const BOOK_STATUSES = { want: 'Want to read', reading: 'Reading', finished: 'Completed', paused: 'Paused', dnf: 'Did not finish' } as const
export type Status = keyof typeof BOOK_STATUSES
export const LEVELS = { easy: 'Easy', fair: 'Comfortable', hard: 'Demanding' } as const
export type Level = keyof typeof LEVELS
export const USUAL_GENRES = ['Romance', 'Contemporary romance', 'Sports romance', 'YA romance', 'Romantasy', 'Fantasy', 'Mystery', 'Classic', 'Essay']

export type Book = Stamped & {
  id: string
  title: string
  author: string // '' = not written down
  language: Language
  genre: string // '' = not written down
  unit: 'pages' | 'percent' // how its progress is counted
  total: number | null // pages of your own edition. null = you have not said. With percent it is only used for your speed
  startAt: number // where you already were when you added it
  status: Status
  startedOn: IsoDate | null
  halfOn: IsoDate | null // the day you think you will be halfway. An estimate, only with the next one
  targetOn: IsoDate | null // the day you think you will finish. An estimate, never a deadline
  finishedOn: IsoDate | null // null on a finished book = you do not remember
  rating: number | null // 1 to 5
  level: Level | null // how demanding it looks to you
  review: string // what you thought of it
  note: string
  photoId: string | null // its cover
  position: number // its place in the queue
}
/** What you read in one go. `minutes` null = progress without a time: it moves the bookmark and says nothing about your speed. */
export type ReadingSession = Stamped & { id: string; bookId: string; date: IsoDate; fromAt: number; toAt: number; minutes: number | null; activityId: string | null; recordedAt: string }

/** How much of a journey you can really read. A journey that is not here was never decided, so it counts for nothing. */
export type Window = { minutes: number; isDriving: boolean }
export type ReadingSettings = Stamped & {
  speeds: Partial<Record<Language, number>> // pages in an hour, only when you set them yourself
  windows: Record<string, Window> // by 'work', 'school' or the id of a place, each way
  homeMinutes: number[] // Monday first: other time you want to read
  genres: string[] // what you like, the most liked first
  languages: Language[] // the same for languages
  routineId: string | null // the routine that means reading
}
export const NO_READING_SETTINGS: ReadingSettings = { speeds: {}, windows: {}, homeMinutes: [0, 0, 0, 0, 0, 0, 0], genres: [], languages: [], routineId: null }
export type Library = { books: Book[]; sessions: ReadingSession[] }
export type Reading = Library & { settings: ReadingSettings }

export const MOST_PAGES = 20_000
export const LONGEST_SESSION = 720
export const FASTEST = 500 // pages in an hour
const isWhole = (n: number, from: number, to: number) => Number.isInteger(n) && n >= from && n <= to

export type BookInput = Omit<Book, 'id' | 'stamp' | 'position'>
export const createBook = (input: BookInput, books: Book[]): Book => ({ ...cleanBook(input, 0), id: crypto.randomUUID(), position: Math.max(-1, ...books.map((b) => b.position)) + 1 })
export function editBook(book: Book, input: BookInput, sessions: ReadingSession[]): Book {
  const own = sessionsOf(book, sessions)
  if (own.length > 0 && input.unit !== book.unit) throw new Error('It already has sessions, so it keeps counting in the same way.')
  return { ...book, ...cleanBook({ ...input, startAt: own.length > 0 ? book.startAt : input.startAt }, Math.max(0, ...own.map((s) => s.toAt))) }
}
function cleanBook(input: BookInput, reached: number): BookInput {
  const title = input.title.trim()
  if (title === '') throw new Error('Give the book a title.')
  if (input.total !== null && !isWhole(input.total, 1, MOST_PAGES)) throw new Error('Write how many pages your edition has.')
  const end = input.unit === 'percent' ? 100 : input.total ?? MOST_PAGES
  if (!isWhole(input.startAt, 0, end)) throw new Error(input.unit === 'percent' ? 'Progress goes from 0 to 100%.' : 'That page is after the last one.')
  if (reached > end) throw new Error(`You already read up to page ${reached}, so it has at least that many.`)
  if (input.rating !== null && !isWhole(input.rating, 1, 5)) throw new Error('A rating goes from 1 to 5.')
  const finishedOn = input.status === 'finished' ? input.finishedOn : null
  if (input.halfOn && !input.targetOn) throw new Error('Give it an estimated finish too.')
  if (input.halfOn && input.halfOn > input.targetOn!) throw new Error('Halfway comes before the end.')
  if (finishedOn && input.startedOn && finishedOn < input.startedOn) throw new Error('It cannot be finished before you started it.')
  return { ...input, title, author: input.author.trim(), genre: input.genre.trim(), note: input.note.trim(), review: input.review.trim(), finishedOn }
}

const plainly = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** A book with this title that you already have. Two authors that you wrote down and that differ are two books. */
export function twinOf({ title, author }: Pick<Book, 'title' | 'author'>, books: Book[]): Book | null {
  const [name, by] = [plainly(title), plainly(author)]
  return books.find((b) => name !== '' && plainly(b.title) === name && (by === '' || b.author === '' || plainly(b.author) === by)) ?? null
}

const inOrder = (a: ReadingSession, b: ReadingSession) => a.date.localeCompare(b.date) || a.recordedAt.localeCompare(b.recordedAt)
export const sessionsOf = (book: Pick<Book, 'id'>, sessions: ReadingSession[]) => sessions.filter((s) => s.bookId === book.id).sort(inOrder)
/** Where the bookmark is. */
export const placeIn = (book: Book, sessions: ReadingSession[]): number => sessionsOf(book, sessions).at(-1)?.toAt ?? book.startAt
export const endOf = (book: Pick<Book, 'unit' | 'total'>): number | null => (book.unit === 'percent' ? 100 : book.total)
export const shareOf = (book: Book, sessions: ReadingSession[]): number | null => {
  const end = endOf(book)
  return book.status === 'finished' ? 1 : end === null ? null : Math.min(1, placeIn(book, sessions) / end)
}
/** "Page 120 of 340", "45%". */
export function placeText(book: Book, sessions: ReadingSession[]): string {
  const at = placeIn(book, sessions)
  return book.unit === 'percent' ? `${at}%` : book.total === null ? `Page ${at}` : `Page ${at} of ${book.total}`
}

export type SessionInput = Pick<ReadingSession, 'date' | 'fromAt' | 'toAt' | 'minutes'>
function cleanSession(book: Book, input: SessionInput, today: IsoDate): SessionInput {
  const end = endOf(book) ?? MOST_PAGES
  if (input.date > today) throw new Error('That day has not come yet.')
  if (!isWhole(input.fromAt, 0, end) || !isWhole(input.toAt, 0, end)) throw new Error(book.unit === 'percent' ? 'Progress goes from 0 to 100%.' : book.total === null ? 'Write the page as a whole number.' : `This edition has ${book.total} pages.`)
  if (input.toAt <= input.fromAt) throw new Error('Where you stopped comes after where you began.')
  if (input.minutes !== null && !isWhole(input.minutes, 1, LONGEST_SESSION)) throw new Error('Write the time in minutes, up to 12 hours.')
  return input
}
/** Writes a session down. The book starts, or goes on after a pause. */
export function logReading(book: Book, input: SessionInput, isFinished: boolean, now: string, today: IsoDate): { book: Book; session: ReadingSession } {
  const session = { ...cleanSession(book, input, today), id: crypto.randomUUID(), bookId: book.id, activityId: null, recordedAt: now }
  const startedOn = book.startedOn === null ? (book.startAt === 0 ? input.date : null) : book.startedOn < input.date ? book.startedOn : input.date // begun before you wrote it down = the day is unknown
  return { book: isFinished ? { ...book, startedOn, status: 'finished', finishedOn: input.date } : { ...book, startedOn, status: book.status === 'finished' ? 'finished' : 'reading' }, session }
}
export const editReading = (session: ReadingSession, book: Book, input: SessionInput, today: IsoDate): ReadingSession => ({ ...session, ...cleanSession(book, input, today) })

/**
 * A finished book, after one of its sessions was corrected or deleted. `before` and `after` are all the sessions.
 * Without the session that ended it, it is open again. If that session was on another day, so was the end.
 */
export function afterCorrection(book: Book, before: ReadingSession[], after: ReadingSession[]): Book {
  const last = sessionsOf(book, before).at(-1)
  if (book.status !== 'finished' || !last) return book
  const end = endOf(book)
  const [wasEnd, isItsDay] = [end !== null && last.toAt >= end, book.finishedOn === last.date]
  const now = after.find((s) => s.id === last.id)
  const isOpen = now ? wasEnd && now.toAt < end! : (wasEnd || isItsDay) && placeIn(book, after) < last.toAt
  if (isOpen) return { ...book, status: 'reading', finishedOn: null }
  return now && isItsDay && now.date !== last.date ? { ...book, finishedOn: now.date, startedOn: book.startedOn && book.startedOn > now.date ? now.date : book.startedOn } : book
}

/** Reading that a routine had planned is that same session: it is marked as done, and its time is the sum of what you logged for it. */
export function countForRoutine(activity: Activity, linked: ReadingSession[], before: ReadingSession[], now: string): Activity {
  const sum = (list: ReadingSession[]) => list.reduce((total, s) => total + (s.minutes ?? 0), 0)
  const done = activity.status === 'completed' ? activity : complete(activity, now)
  const isOurs = done.actualMinutes === null || (before.length > 0 && done.actualMinutes === sum(before))
  const minutes = isOurs ? sum(linked) : Math.max(done.actualMinutes!, sum(linked)) // a time that you wrote yourself is not replaced by a shorter one
  return minutes > 0 && minutes !== done.actualMinutes ? logMinutes(done, minutes) : done
}

/** The other way round, when reading that counted for a routine is deleted. What you said yourself about that session stays. */
export function uncountForRoutine(activity: Activity, left: ReadingSession[], before: ReadingSession[]): Activity {
  const sum = (list: ReadingSession[]) => list.reduce((total, s) => total + (s.minutes ?? 0), 0) || null
  if (activity.status !== 'completed' || activity.actualMinutes !== sum(before)) return activity
  const isMark = (s: ReadingSession) => Date.parse(s.recordedAt) === Date.parse(activity.completedAt ?? '') // writing it down is what marked it as done
  const wasMarked = before.some(isMark)
  if (left.length === 0 && wasMarked && !activity.partial && Object.keys(activity.log).length === 0) return reopen(activity)
  const completedAt = wasMarked && left.length > 0 && !left.some(isMark) ? [...left].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))[0]!.recordedAt : activity.completedAt
  return { ...activity, actualMinutes: sum(left), completedAt }
}

export type Speed = { perHour: number; by: 'you' | 'records'; sessions: number; minutes: number }
const RECENT = 10
export const ENOUGH_SESSIONS = 3 // with fewer, it is a first guess
/** What a session adds in pages. null = an ebook whose pages you do not know. */
export const pagesOf = (book: Book, s: Pick<ReadingSession, 'fromAt' | 'toAt'>): number | null =>
  book.unit === 'pages' ? s.toAt - s.fromAt : book.total === null ? null : ((s.toAt - s.fromAt) * book.total) / 100

function measured(timed: { amount: number; minutes: number }[]): Speed | null {
  const recent = timed.slice(-RECENT)
  const [amount, minutes] = [recent.reduce((n, s) => n + s.amount, 0), recent.reduce((n, s) => n + s.minutes, 0)]
  return minutes === 0 ? null : { perHour: (amount / minutes) * 60, by: 'records', sessions: recent.length, minutes }
}
/** Pages in an hour, in one language: what you set, or your last ten sessions with a time. */
export function speedIn(language: Language, { books, sessions, settings }: Reading): Speed | null {
  const own = settings.speeds[language]
  if (own !== undefined) return { perHour: own, by: 'you', sessions: 0, minutes: 0 }
  const known = new Map(books.filter((b) => b.language === language).map((b) => [b.id, b]))
  return measured([...sessions].sort(inOrder).flatMap((s) => {
    const book = known.get(s.bookId)
    const amount = book && pagesOf(book, s)
    return amount && s.minutes !== null ? [{ amount, minutes: s.minutes }] : []
  }))
}
/** How fast this book goes, in its own unit. Its own sessions say it best, then its language. */
export function speedFor(book: Book, reading: Reading): Speed | null {
  const own = measured(sessionsOf(book, reading.sessions).flatMap((s) => (s.minutes === null ? [] : [{ amount: s.toAt - s.fromAt, minutes: s.minutes }])))
  const general = speedIn(book.language, reading)
  const inUnit = general && (book.unit === 'pages' ? general : book.total === null ? null : { ...general, perHour: (general.perHour / book.total) * 100 })
  if (inUnit?.by === 'you') return inUnit
  return own && own.sessions >= ENOUGH_SESSIONS ? own : inUnit ?? own
}

/** A stretch of the day in which you could read. */
export type Chance = { from: number; to: number; title: string; minutes: number; undecided: boolean }
/** The journeys of a day, and what you can read in them. Two that touch are one, and never longer than the journey itself. */
export function chancesOn(date: IsoDate, days: Days, activities: Activity[], { windows }: ReadingSettings): Chance[] {
  const mode = days.modeOn(date)
  const { trips: all, isKnown } = shapeOf(date, days, activities)
  const trips = all.filter((t) => t.route !== 'work' || (mode === 'work' && isKnown)) // on a day without a kind, work is only a guess
  const chances: Chance[] = []
  for (const trip of trips) {
    const window = windows[trip.route!]
    const minutes = !window || window.isDriving ? 0 : Math.min(window.minutes, trip.to - trip.from)
    const last = chances.at(-1)
    if (last && trip.from < last.to) {
      last.to = Math.max(last.to, trip.to)
      last.minutes = Math.min(last.minutes + minutes, last.to - last.from)
      last.undecided ||= !window
    } else chances.push({ from: trip.from, to: trip.to, title: trip.title, minutes, undecided: !window })
  }
  return chances
}
export const homeMinutesOn = (date: IsoDate, { homeMinutes }: ReadingSettings) => homeMinutes[weekdayOf(date) - 1] ?? 0
/** The time you could read on each day. */
export const supplyOf = (from: IsoDate, to: IsoDate, days: Days, activities: Activity[], settings: ReadingSettings): Map<IsoDate, number> => {
  const byDay = new Map<IsoDate, Activity[]>()
  for (const a of activities) byDay.set(a.plannedDate, [...(byDay.get(a.plannedDate) ?? []), a])
  return new Map(datesBetween(from, to).map((date) => [date, chancesOn(date, days, byDay.get(date) ?? [], settings).reduce((n, c) => n + c.minutes, 0) + homeMinutesOn(date, settings)]))
}

export const HABIT_DAYS = 28
/**
 * How much of that time you really read, from the last four weeks: 0.5 = half of it, and never more than 1: a forecast does not count on time that you did not set aside.
 * null = too little is known: fewer than two weeks since your first session, or fewer than three sessions with a time.
 */
export function habitOf(sessions: ReadingSession[], supply: Map<IsoDate, number>, today: IsoDate): number | null {
  const timed = sessions.filter((s) => s.minutes !== null && s.date < today).sort(inOrder)
  const first = timed[0]?.date
  if (!first || first > addDays(today, -14)) return null
  const since = first > addDays(today, -HABIT_DAYS) ? first : addDays(today, -HABIT_DAYS)
  const recent = timed.filter((s) => s.date >= since)
  const possible = [...supply].reduce((n, [date, minutes]) => (date >= since && date < today ? n + minutes : n), 0)
  return recent.length < ENOUGH_SESSIONS || possible === 0 ? null : Math.min(1, recent.reduce((n, s) => n + s.minutes!, 0) / possible)
}

export type Forecast = {
  left: number | null // in the unit of the book
  minutes: number | null // to read what is left
  missing: 'length' | 'speed' | 'unsaid' | 'time' | null // why there is no day. 'unsaid' = you never said when you can read
  halfOn: IsoDate | null // null too when you are already past it
  finishOn: IsoDate | null
  isEarly: boolean // from fewer than three sessions
  perDay: number | null // to be in time for the date you want
  perWeek: number | null
  /** in time · only if you read this one first · not with this time · that day has passed */
  verdict: 'fits' | 'first' | 'no' | 'passed' | null
}
/** The books you still want to read, in their order: the open ones first. */
export const inQueue = (books: Book[]) => books.filter((b) => b.status === 'reading' || b.status === 'want').sort((a, b) => Number(a.status === 'want') - Number(b.status === 'want') || a.position - b.position)
/** An open book counts from today, with what is left of today. */
export function forecasts(reading: Reading, supply: Map<IsoDate, number>, share: number, today: IsoDate): Map<string, Forecast> {
  const { sessions } = reading
  const readToday = sessions.filter((s) => s.date === today).reduce((n, s) => n + (s.minutes ?? 0), 0)
  const time = [...supply].filter(([date]) => date >= today).sort(([a], [b]) => a.localeCompare(b)).map(([date, m]): [IsoDate, number] => [date, date === today ? Math.max(0, m * share - readToday) : m * share])
  const queue = inQueue(reading.books)
  const isUnsaid = time.length > 0 && [...supply].every(([date, m]) => date < today || m === 0)
  const needs = new Map(queue.map((book) => {
    const [end, speed] = [endOf(book), speedFor(book, reading)]
    const left = end === null ? null : Math.max(0, end - placeIn(book, sessions))
    const minutesOf = (amount: number) => Math.ceil((amount / speed!.perHour) * 60)
    return [book.id, { left, speed, minutes: left === null || !speed ? null : minutesOf(left), afterHalf: end === null || !speed ? 0 : minutesOf(end / 2) }]
  }))
  const known = queue.filter((b) => needs.get(b.id)!.minutes !== null).map((b) => ({ id: b.id, isOpen: b.status === 'reading', minutes: needs.get(b.id)!.minutes!, afterHalf: needs.get(b.id)!.afterHalf }))
  const together = finishDays(known, time)
  return new Map(queue.map((book) => {
    const { left, speed, minutes } = needs.get(book.id)!
    const { half: halfOn = null, end: finishOn = null } = together.get(book.id) ?? {}
    const days = book.targetOn && book.targetOn >= today ? datesBetween(today, book.targetOn).length : 0
    const alone = minutes === null ? null : finishDays([{ id: book.id, isOpen: true, minutes, afterHalf: 0 }], time).get(book.id)?.end ?? null
    const isInTime = (day: IsoDate | null) => day !== null && day <= book.targetOn!
    return [book.id, {
      left, minutes, halfOn, finishOn, isEarly: speed?.by === 'records' && speed.sessions < ENOUGH_SESSIONS,
      missing: left === null ? 'length' : minutes === null ? 'speed' : finishOn === null ? (isUnsaid ? 'unsaid' : 'time') : null,
      perDay: minutes !== null && days > 0 ? Math.ceil(minutes / days) : null,
      perWeek: minutes !== null && days > 0 ? Math.ceil((minutes / days) * Math.min(7, days)) : null,
      verdict: book.targetOn === null || minutes === null ? null : days === 0 ? 'passed' : isUnsaid && minutes > 0 ? null : isInTime(finishOn) ? 'fits' : isInTime(alone) ? 'first' : 'no',
    }]
  }))
}
/** Open books share each day equally. When one ends, the next of the queue takes its place. `afterHalf` = the minutes that are left in the middle of a book. */
function finishDays(books: { id: string; isOpen: boolean; minutes: number; afterHalf: number }[], time: [IsoDate, number][]): Map<string, { half?: IsoDate; end?: IsoDate }> {
  const days = new Map<string, { half?: IsoDate; end?: IsoDate }>(books.map((b) => [b.id, {}]))
  const isAhead = new Set(books.filter((b) => b.minutes > b.afterHalf).map((b) => b.id)) // the middle is still to come
  const open = books.filter((b) => b.isOpen).map((b) => ({ ...b }))
  const waiting = books.filter((b) => !b.isOpen).map((b) => ({ ...b }))
  const places = Math.max(1, open.length)
  for (const [date, minutes] of time) {
    let left = minutes
    for (;;) {
      while (open.length < places && waiting.length > 0) open.push(waiting.shift()!)
      for (const b of open.filter((b) => isAhead.has(b.id) && b.minutes <= b.afterHalf + 1e-9)) { days.get(b.id)!.half = date; isAhead.delete(b.id) }
      for (const b of open.filter((b) => b.minutes <= 1e-9)) days.get(b.id)!.end = date
      open.splice(0, open.length, ...open.filter((b) => b.minutes > 1e-9))
      if (open.length === 0 ? waiting.length === 0 : left <= 1e-9) break
      if (open.length === 0) continue
      const step = Math.min(left / open.length, ...open.map((b) => b.minutes))
      for (const b of open) b.minutes -= step
      left -= step * open.length
    }
    if (open.length + waiting.length === 0) break
  }
  return days
}

/** The queue with one book a place earlier or later. Only the books that changed are returned. */
export function moveInQueue(books: Book[], id: string, by: 1 | -1): Book[] {
  const queue = books.filter((b) => b.status === 'want').sort((a, b) => a.position - b.position)
  const at = queue.findIndex((b) => b.id === id)
  if (at < 0 || at + by < 0 || at + by >= queue.length) return []
  let last = -1
  const places = queue.map((b) => (last = Math.max(last + 1, b.position)))
  const next = [...queue]
  ;[next[at], next[at + by]] = [next[at + by]!, next[at]!]
  return next.flatMap((b, i) => (b.position === places[i] ? [] : [{ ...b, position: places[i]! }]))
}

export type Idea = { book: Book; reasons: string[] }
const NEW_LANGUAGE = 2 // finished books, before a demanding one is a good idea
/** One of the books you already want, by what you like and how demanding it is. Never by what others read. null = nothing speaks for one of them. */
export function suggestNext({ books, settings }: Reading): Idea | null {
  const liked = (genre: string) => books.some((b) => b.genre.toLowerCase() === genre.toLowerCase() && genre !== '' && (b.rating ?? 0) >= 4)
  const ideas = books.filter((b) => b.status === 'want').sort((a, b) => a.position - b.position).map((book) => {
    const reasons: string[] = []
    let points = 0
    const taste = settings.genres.findIndex((g) => g.toLowerCase() === book.genre.toLowerCase())
    if (taste >= 0) { points += 3 - Math.min(2, taste * 0.5); reasons.push(`${book.genre} is on your list of favourites`) }
    else if (liked(book.genre)) { points += 2; reasons.push(`you gave another ${book.genre.toLowerCase()} book 4 stars or more`) }
    const place = settings.languages.indexOf(book.language)
    if (place >= 0) points += 1.5 - Math.min(1, place * 0.5)
    const isNew = place !== 0 && settings.languages.length > 0 && books.filter((b) => b.language === book.language && b.status === 'finished').length < NEW_LANGUAGE
    if (isNew && book.level === 'easy') { points += 2; reasons.push(`it looks easy, which is a good way into ${LANGUAGES[book.language]}`) }
    if (isNew && book.level === 'hard') points -= 4
    return { book, reasons, points }
  })
  const best = ideas.reduce<(typeof ideas)[number] | null>((top, idea) => (top === null || idea.points > top.points ? idea : top), null)
  return best && ideas.length > 1 && best.reasons.length > 0 ? { book: best.book, reasons: best.reasons } : null
}

/** What you read between two days. */
export function readBetween({ books, sessions }: Library, from: IsoDate, to: IsoDate) {
  const inside = sessions.filter((s) => s.date >= from && s.date <= to)
  const byId = new Map(books.map((b) => [b.id, b]))
  const pages = inside.map((s) => pagesOf(byId.get(s.bookId)!, s))
  return {
    days: new Set(inside.map((s) => s.date)).size, sessions: inside.length,
    minutes: inside.reduce((n, s) => n + (s.minutes ?? 0), 0), untimed: inside.filter((s) => s.minutes === null).length,
    pages: Math.round(pages.reduce<number>((n, p) => n + (p ?? 0), 0)), unknownPages: pages.filter((p) => p === null).length,
    finished: books.filter((b) => b.finishedOn !== null && b.finishedOn >= from && b.finishedOn <= to),
  }
}

export function cleanReadingSettings(s: ReadingSettings): ReadingSettings {
  if (Object.values(s.speeds).some((n) => !isWhole(n!, 1, FASTEST))) throw new Error(`A speed goes from 1 to ${FASTEST} pages in an hour.`)
  if (Object.values(s.windows).some((w) => !isWhole(w.minutes, 0, 240))) throw new Error('Reading time on a journey goes from 0 to 240 minutes.')
  if (s.homeMinutes.length !== 7 || s.homeMinutes.some((n) => !isWhole(n, 0, 600))) throw new Error('Other reading time goes from 0 to 600 minutes a day.')
  return { ...s, genres: [...new Set(s.genres.map((g) => g.trim()).filter(Boolean))].slice(0, 20) }
}
export type Route = { id: string; name: string; minutes: number }
/** Every way you go, each way, from your usual week. */
export const routesOf = ({ settings: s }: Pick<Days, 'settings'>): Route[] =>
  [{ id: 'work', name: 'Work', minutes: s.workCommute }, { id: 'school', name: 'School', minutes: s.schoolCommute }, ...s.places].filter((r) => r.minutes > 0)
