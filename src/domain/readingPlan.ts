import { addDays, daysUntil, type IsoDate } from './dates'
import { endOf, inQueue, placeIn, sessionsOf, shareOf, type Book, type Forecast, type Library, type ReadingSession } from './reading'

/**
 * The order in which you want to read, and the two days that each planned book has: halfway and the end.
 *  - They are estimates that you wrote, never a deadline. A day that passes moves on, and the books after it move with it.
 *  - Once your own sessions say enough, they take the place of what you wrote: a forecast from the time you have, or else the pace of the open book.
 *  - The calendar reads these days from the books. Nothing is stored for it, so there is never a second one.
 */
export type Estimate = { book: Book; half: IsoDate | null; finish: IsoDate; by: 'plan' | 'records' }

const USUAL_HALF = 14 // days, for a book whose halfway you did not write
const halfTime = (e: Pick<Estimate, 'half' | 'finish'>) => (e.half === null ? USUAL_HALF : Math.max(1, daysUntil(e.finish, e.half)))
/** The books with a day, in the order in which they are read. A paused book waits without one. */
const planned = (books: Book[]) => inQueue(books).filter((b) => b.targetOn !== null)

/** What you read of it. null = it has no known length, so the bookmark says nothing. */
const readShare = (book: Book, sessions: ReadingSession[]) => (placeIn(book, sessions) === 0 ? 0 : shareOf(book, sessions))
const isPastHalf = (book: Book, sessions: ReadingSession[]) => (readShare(book, sessions) ?? 0) >= 0.5

/** The day on which your bookmark passed the middle. null = not yet, or on a day that nobody wrote down. */
export function halfReachedOn(book: Book, sessions: ReadingSession[]): IsoDate | null {
  const end = book.unit === 'percent' ? 100 : book.total
  if (end === null || book.startAt >= end / 2 || (book.status !== 'finished' && !isPastHalf(book, sessions))) return null
  return sessionsOf(book, sessions).find((s) => s.toAt >= end / 2)?.date ?? null
}

/** What you wrote, moved on where a day has passed. */
export function planOf({ books, sessions }: Library, today: IsoDate): Estimate[] {
  let late = 0
  return planned(books).map((book) => {
    const share = readShare(book, sessions)
    const pace = halfTime({ half: book.halfOn, finish: book.targetOn! })
    let half = book.halfOn && addDays(book.halfOn, late)
    let finish = addDays(book.targetOn!, late)
    const isBeforeHalf = share !== null && share < 0.5
    if (half && half < today && isBeforeHalf) {
      const next = addDays(today, Math.max(1, Math.ceil((1 - share / 0.5) * pace)))
      finish = addDays(finish, daysUntil(next, half))
      half = next
    }
    if (finish < today) {
      const next = addDays(today, Math.max(1, Math.ceil((1 - (share ?? 0.5)) * 2 * pace)))
      if (half && isBeforeHalf) half = addDays(half, daysUntil(next, finish))
      finish = next
    }
    late = daysUntil(finish, book.targetOn!)
    return { book, half, finish, by: 'plan' }
  })
}

const PACE_DAYS = 28
/** How much of an open book you read in a day, days without reading included. It needs no minutes. null = fewer than three days of reading, or less than a week since the first. */
export function paceOf(book: Book, sessions: ReadingSession[], today: IsoDate): number | null {
  const [end, own] = [endOf(book), sessionsOf(book, sessions)]
  if (book.status !== 'reading' || end === null || own.length === 0 || daysUntil(today, own[0]!.date) < 7) return null
  const since = own[0]!.date > addDays(today, -PACE_DAYS) ? own[0]!.date : addDays(today, -PACE_DAYS)
  const recent = own.filter((s) => s.date >= since)
  if (new Set(recent.map((s) => s.date)).size < 3) return null
  const read = own.at(-1)!.toAt - (own.filter((s) => s.date < since).at(-1)?.toAt ?? recent[0]!.fromAt)
  return read > 0 ? read / end / (daysUntil(today, since) + 1) : null
}

/** The days as Cadence shows them. `isKnown` = your last weeks say how much you really read, so your sessions decide. */
export function estimatesOf(library: Library, forecast: Map<string, Forecast>, isKnown: boolean, today: IsoDate): Estimate[] {
  let moved = 0 // how far the last book with a forecast went from what was written
  let isCertain = isKnown // a forecast is worth nothing behind a book that has none
  return planOf(library, today).map((e) => {
    const f = forecast.get(e.book.id)
    isCertain &&= f !== undefined && f.finishOn !== null && !f.isEarly
    if (!isCertain) {
      const [pace, share] = [paceOf(e.book, library.sessions, today), readShare(e.book, library.sessions)]
      if (pace !== null && share !== null) {
        const at = (part: number) => addDays(today, Math.ceil(Math.max(0, part - share) / pace - 1e-9))
        const finish = at(1)
        moved = daysUntil(finish, e.finish)
        return { book: e.book, half: e.half && at(0.5), finish, by: 'records' }
      }
      // Two open books go side by side, so one says nothing about the other. What waits moves with the book before it, and never to a day that passed.
      moved = e.book.status === 'reading' ? 0 : Math.max(moved, Math.min(0, daysUntil(today, e.half ?? e.finish)))
      const half = e.half && addDays(e.half, moved)
      // In a book of unknown length nobody knows where the middle is, so a day that passed says nothing.
      return { ...e, half: share === null && half && half < today ? null : half, finish: addDays(e.finish, moved) }
    }
    moved = daysUntil(f!.finishOn!, e.finish)
    return { book: e.book, half: e.half === null ? null : f!.halfOn ?? addDays(e.half, moved), finish: f!.finishOn!, by: 'records' }
  })
}

/**
 * Everything that changes when a book does, ready to be saved together: the book, and the days of the ones after it.
 *  - Another order: each book keeps the time it had, and takes its new turn.
 *  - Finished, or left unfinished: the next ones move by the days it gave back or needed.
 *  - Another day for one book: the ones after it move by the same days, unless you want to move only this one.
 */
export function replan(library: Library, changed: Book[], today: IsoDate, isAlone = false): Book[] {
  const before = planOf(library, today)
  const known = new Map(library.books.map((b) => [b.id, b]))
  const own = new Map(changed.map((b) => [b.id, b]))
  const after = [...library.books.map((b) => own.get(b.id) ?? b), ...changed.filter((b) => !known.has(b.id))]
  const days = new Map(before.map((e) => [e.book.id, { half: e.half, finish: e.finish }]))
  const move = (from: number, by: number) => { for (const e of before.slice(from)) { const d = days.get(e.book.id)!; days.set(e.book.id, { half: d.half && addDays(d.half, by), finish: addDays(d.finish, by) }) } }

  for (const book of changed) {
    const old = known.get(book.id)
    const at = before.findIndex((e) => e.book.id === book.id)
    if (at < 0) {
      // It comes back after a pause. It takes the time that it still needs from today, and the next ones make room only if they have to.
      const isBack = old !== undefined && book.status === 'reading' && book.targetOn !== null && (old.status === 'paused' || old.status === 'dnf' || old.status === 'finished') && old.targetOn === book.targetOn
      const back = isBack ? planOf({ books: [book], sessions: library.sessions }, today)[0]! : null
      if (!back) continue
      days.set(book.id, { half: back.half, finish: back.finish })
      const next = before[0]
      const starts = next && addDays(next.half ?? next.finish, -halfTime(next))
      if (starts && back.finish > starts) move(0, daysUntil(back.finish, starts))
      continue
    }
    const { half, finish } = before[at]!
    if (book.status === 'finished' || book.status === 'dnf') {
      const closedOn = book.status === 'finished' ? book.finishedOn ?? today : today
      move(at + 1, at === 0 ? daysUntil(closedOn, finish) : -daysUntil(finish, before[at - 1]!.finish))
      days.delete(book.id)
    } else if (book.targetOn === null) days.delete(book.id)
    else if ((book.targetOn !== old!.targetOn || book.halfOn !== old!.halfOn) && (book.targetOn !== finish || book.halfOn !== half)) {
      if (!isAlone) move(at + 1, daysUntil(book.targetOn, finish))
      days.set(book.id, { half: book.halfOn, finish: book.targetOn })
    }
  }

  // Another order: everyone keeps their own time, one after the other, from the same first day.
  const order = planned(after).map((b) => b.id).filter((id) => before.some((e) => e.book.id === id) && days.has(id))
  const old = before.map((e) => e.book.id).filter((id) => order.includes(id))
  if (order.some((id, i) => id !== old[i])) {
    let from = addDays(days.get(old[0]!)!.half ?? days.get(old[0]!)!.finish, -halfTime(days.get(old[0]!)!))
    const start = from
    const times = new Map(old.map((id) => {
      const d = days.get(id)!
      const time = { first: daysUntil(d.half ?? d.finish, from), rest: d.half ? daysUntil(d.finish, d.half) : 0, hasHalf: d.half !== null }
      from = d.finish
      return [id, time]
    }))
    from = start
    for (const id of order) {
      const { first, rest, hasHalf } = times.get(id)!
      const middle = addDays(from, first)
      from = addDays(middle, rest)
      days.set(id, { half: hasHalf ? middle : null, finish: from })
    }
  }
  return after.flatMap((book) => {
    const d = days.get(book.id)
    const next = d && (d.half !== book.halfOn || d.finish !== book.targetOn) && book.targetOn !== null && book.status !== 'finished' && book.status !== 'dnf' ? { ...book, halfOn: d.half, targetOn: d.finish } : book
    return own.has(book.id) || next !== book ? [next] : []
  })
}

/** One of the two days of a book, as the calendar shows it. It is not an activity: it has no hours, and nothing counts it as reading. */
export type ReadingDate = { id: string; book: Book; kind: 'half' | 'finish'; date: IsoDate; isReached: boolean; by: Estimate['by'] }

/** Open estimates, and the days you really got there. A book you left unfinished, or that waits, has none. */
export function readingDates({ books, sessions }: Library, estimates: Estimate[]): ReadingDate[] {
  const date = (book: Book, kind: ReadingDate['kind'], day: IsoDate | null, isReached: boolean, by: Estimate['by']): ReadingDate[] => (day === null ? [] : [{ id: `${book.id} ${kind}`, book, kind, date: day, isReached, by }])
  return [
    ...estimates.flatMap(({ book, half, finish, by }) => [
      ...(half === null ? [] : isPastHalf(book, sessions) ? date(book, 'half', halfReachedOn(book, sessions), true, 'records') : date(book, 'half', half, false, by)),
      ...date(book, 'finish', finish, false, by),
    ]),
    ...books.filter((b) => b.status === 'finished' && b.targetOn !== null).flatMap((b) => [
      ...(b.halfOn === null ? [] : date(b, 'half', halfReachedOn(b, sessions), true, 'records')), ...date(b, 'finish', b.finishedOn, true, 'records'),
    ]),
  ].sort((a, b) => a.date.localeCompare(b.date))
}

/** A halfway to start from, when you only write the end: the middle between the book before it and that day. */
export function middleTo(finish: IsoDate, books: Book[], own: string | null, today: IsoDate): IsoDate {
  const before = planned(books).filter((b) => b.id !== own && b.targetOn! < finish).map((b) => b.targetOn!).sort().at(-1)
  const from = before && before > today ? before : today
  return from >= finish ? finish : addDays(from, Math.ceil(daysUntil(finish, from) / 2))
}
