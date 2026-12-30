import { Temporal } from 'temporal-polyfill'

/**
 * Two kinds of time exist in Cadence, and they are never mixed:
 *  - Plans are wall-clock values: a date "2027-01-05" and a time "07:30".
 *    They mean 07:30 in Paris, in winter and in summer.
 *  - Facts are instants: "2027-01-05T06:42:10Z", one exact moment.
 */
export const TIME_ZONE = 'Europe/Paris'

export type IsoDate = string // "2027-01-05"
export type IsoTime = string // "07:30"

export const nowInstant = (): string => Temporal.Now.instant().toString({ smallestUnit: 'second' })

/** To the thousandth of a second, for food: counting what is at home and buying more can happen moments apart. */
export const nowExact = (): string => Temporal.Now.instant().toString({ smallestUnit: 'millisecond' })

/** The date in Paris at a given moment, whatever the device's own time zone is. */
export function dateInParis(instant: string = nowInstant()): IsoDate {
  return Temporal.Instant.from(instant).toZonedDateTimeISO(TIME_ZONE).toPlainDate().toString()
}

export function timeInParis(instant: string = nowInstant()): IsoTime {
  return Temporal.Instant.from(instant).toZonedDateTimeISO(TIME_ZONE).toPlainTime().toString({ smallestUnit: 'minute' })
}

/** The moment of a time in Paris. A time that the clocks skip in March becomes the one an hour later. */
export const instantOf = (date: IsoDate, time: IsoTime): string => Temporal.PlainDateTime.from(`${date}T${time}`).toZonedDateTime(TIME_ZONE).toInstant().toString({ smallestUnit: 'second' })
export const minutesLater = (instant: string, minutes: number): string => Temporal.Instant.from(instant).add({ minutes }).toString({ smallestUnit: 'second' })

export function addDays(date: IsoDate, days: number): IsoDate {
  return Temporal.PlainDate.from(date).add({ days }).toString()
}

/** The seven dates of the week that contains `date`, starting on Monday. */
export function weekOf(date: IsoDate): IsoDate[] {
  const day = Temporal.PlainDate.from(date)
  const monday = day.subtract({ days: day.dayOfWeek - 1 })
  return Array.from({ length: 7 }, (_, i) => monday.add({ days: i }).toString())
}

/** How many days later `to` is. Negative if it is earlier. */
export const daysUntil = (to: IsoDate, from: IsoDate): number => Temporal.PlainDate.from(from).until(to, { largestUnit: 'days' }).days

export function datesBetween(from: IsoDate, to: IsoDate): IsoDate[] {
  const dates: IsoDate[] = []
  for (let date = from; date <= to; date = addDays(date, 1)) dates.push(date)
  return dates
}

/** 1 = Monday … 7 = Sunday */
export const weekdayOf = (date: IsoDate): number => Temporal.PlainDate.from(date).dayOfWeek

/** The first and last day of the month that contains `date`. */
export function monthRange(date: IsoDate): { from: IsoDate; to: IsoDate } {
  const day = Temporal.PlainDate.from(date)
  return { from: day.with({ day: 1 }).toString(), to: day.with({ day: day.daysInMonth }).toString() }
}

/** The full weeks, Monday to Sunday, that a month touches. */
export function monthGrid(date: IsoDate): IsoDate[] {
  const { from, to } = monthRange(date)
  return datesBetween(weekOf(from)[0]!, weekOf(to)[6]!)
}

/** The same day in another month, or that month's last day if it is shorter. */
export function addMonths(date: IsoDate, months: number): IsoDate {
  return Temporal.PlainDate.from(date).add({ months }).toString()
}

export function formatDate(date: IsoDate, options: Intl.DateTimeFormatOptions): string {
  // Noon UTC is the same calendar day everywhere we format, so nothing shifts.
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
}

export function formatMinutes(total: number): string {
  const hours = Math.floor(total / 60)
  const minutes = total % 60
  if (hours === 0) return `${minutes} min`
  return minutes === 0 ? `${hours} h` : `${hours} h ${String(minutes).padStart(2, '0')}`
}
