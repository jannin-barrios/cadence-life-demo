import { formatDate, type IsoDate } from '../../domain/dates'
import type { Book, Forecast } from '../../domain/reading'
import type { Estimate } from '../../domain/readingPlan'

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const dayOf = (date: IsoDate, today: IsoDate) => formatDate(date, { day: 'numeric', month: 'long', ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) })
const hours = (minutes: number) => (minutes < 90 ? `${minutes} min` : `${Math.round(minutes / 30) / 2} h`)

/** When it may end, or what is missing to say it. `hasDay` = your sessions already gave it a day, which is written next to it. */
export function whenDone(book: Book, f: Forecast, today: IsoDate, hasDay: boolean): string {
  const amount = book.unit === 'percent' ? `${f.left}%` : `${f.left} ${f.left === 1 ? 'page' : 'pages'}`
  if (f.missing === 'length') return 'Add how many pages your edition has to see when you may finish.'
  if (f.missing === 'speed' && hasDay) return `${amount} left.`
  if (f.missing === 'speed') return 'Log one session with its time to see when you may finish.'
  const left = `${amount} left, about ${hours(f.minutes!)}`
  if (hasDay) return `${left}.`
  if (f.missing === 'unsaid') return `${left}. Say how much time you have to read to see when you may finish.`
  if (f.missing === 'time') return `${left}. No day yet: with the reading time you have now it takes more than six months.`
  return `${left}. Around ${dayOf(f.finishOn!, today)}${f.isEarly ? ', a first guess' : ''}.`
}
/** Its two days, and where they come from. */
export function whenPlanned({ half, finish, by }: Estimate, isPastHalf: boolean, today: IsoDate): string {
  const days = half && !isPastHalf ? `Halfway around ${dayOf(half, today)}, and the end around ${dayOf(finish, today)}` : `The end around ${dayOf(finish, today)}`
  return `${days}. ${by === 'records' ? 'This follows your sessions.' : 'An estimate that moves with you.'}`
}
/** What the day you wrote asks for. */
export function aboutTarget(book: Book, f: Forecast, today: IsoDate): string {
  const target = dayOf(book.targetOn!, today)
  if (f.verdict === 'passed') return `You first thought of ${target}. It goes on at your pace.`
  if (f.verdict === null) return ''
  const pace = `${f.perDay} min a day`
  return f.verdict === 'fits' ? `In time for ${target}. It takes ${pace}.`
    : f.verdict === 'first' ? `By ${target} only if you read this one first: ${pace}.`
    : `${target} would take ${pace}, more than the time you have now. A later day fits better.`
}
