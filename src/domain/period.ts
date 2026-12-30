import { addDays, type IsoDate } from './dates'

/** Anything that starts on a day and may end: routines and goals. endsOn is the last day included. */
export type Period = { startsOn: IsoDate; endsOn: IsoDate | null }

export function overlaps(period: Period, from: IsoDate, to: IsoDate): boolean {
  return period.startsOn <= to && (period.endsOn === null || period.endsOn >= from)
}

/** Stops it from today on. Returns null if it never started, so it can simply be deleted. */
export function endToday<T extends Period>(item: T, today: IsoDate): T | null {
  const yesterday = addDays(today, -1)
  return item.startsOn > yesterday ? null : { ...item, endsOn: yesterday }
}

export function assertPeriod({ startsOn, endsOn }: Period) {
  if (endsOn !== null && endsOn < startsOn) throw new Error('The last day is before the first day.')
}
